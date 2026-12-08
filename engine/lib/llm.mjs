import fs from "node:fs";
import { getLlama, LlamaChatSession } from "node-llama-cpp";
import { abs, cfg, state, saveState, logTo } from "./config.mjs";

/**
 * 本地 LLM：node-llama-cpp（llama.cpp 后端，CUDA 预编译）
 * 两种模式：
 *   fast    — Qwen2.5-3B  Q4_K_M（1.9GB，全量上 GPU，约 120 tok/s）
 *   quality — Qwen2.5-7B  Q4_K_M（4.6GB，需留显存给 TTS，按显存自动分层）
 */
export class Llm {
  constructor() {
    this.llama = null;
    this.model = null;
    this.context = null;
    this.session = null;
    this.mode = state.modelMode || "fast";
    this.history = [];
    this.loading = null;
    this.persona = cfg.persona;
  }

  /**
   * 运行时换人设（例如切换音色后「自称」要跟着变）。
   * 注意：重建会话会丢上下文，所以**对话进行中不立刻换**——
   * 先挂起，等下一次 reset()（清空会话）或新会话开始时生效。
   */
  setPersona(text) {
    if (!text || text === this.persona) return false;
    if (this.history.length > 0) {
      this.pendingPersona = text;
      return false; // 等清空会话再切，避免把已有对话记忆冲掉
    }
    this.persona = text;
    try {
      this.session?.setChatHistory([]);
      this.session = new LlamaChatSession({
        contextSequence: this.context.getSequence(),
        systemPrompt: this.persona,
      });
    } catch {
      this.session = null;
    }
    return true;
  }

  /** 应用挂起的人设（reset 后调用） */
  applyPendingPersona() {
    if (!this.pendingPersona) return false;
    const t = this.pendingPersona;
    this.pendingPersona = null;
    return this.setPersona(t);
  }

  modelPath(mode = this.mode) {
    const p = mode === "quality" ? cfg.llm.qualityModel : cfg.llm.model;
    const f = abs(p);
    if (!fs.existsSync(f)) throw new Error(`模型文件缺失：${p}`);
    return f;
  }

  /** 显存预算 → 允许 offload 的层数（6GB 卡：给 TTS 预留 ~2.2GB） */
  gpuLayersFor(mode) {
    if (mode === "fast") return cfg.llm.gpuLayers ?? 99;
    const reserveMB = 2300;
    const totalMB = 6144;
    const availMB = Math.max(1024, totalMB - reserveMB);
    const weightsMB = 4600;
    const frac = Math.min(1, availMB / weightsMB);
    return Math.max(4, Math.round(37 * frac)); // 7B ≈ 28-29 层上卡
  }

  async ensure(mode = this.mode) {
    if (this.session && this.mode === mode) return this.session;
    if (this.loading) await this.loading;
    if (this.session && this.mode === mode) return this.session;
    this.loading = this._load(mode);
    try {
      await this.loading;
      return this.session;
    } finally {
      this.loading = null;
    }
  }

  async _load(mode) {
    await this.unload();
    const t0 = Date.now();
    if (!this.llama) this.llama = await getLlama({ gpu: process.env.FAIRY_GPU || "auto" });
    const layers = this.gpuLayersFor(mode);
    this.model = await this.llama.loadModel({ modelPath: this.modelPath(mode), gpuLayers: layers });
    this.context = await this.model.createContext({ contextSize: cfg.llm.contextSize ?? 6144 });
    // 历史交给 LlamaChatSession 自己管（手动 setChatHistory 会跟 Qwen wrapper 打架）
    this.session = new LlamaChatSession({
      contextSequence: this.context.getSequence(),
      systemPrompt: this.persona,
    });
    this.mode = mode;
    saveState({ modelMode: mode });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    logTo("llm.log", `[llm] ${mode} 已加载 ${secs}s  gpuLayers=${layers}`);
    this.emitLoad?.(mode, secs);
    return this.session;
  }

  async switchMode(mode) {
    if (mode === this.mode && this.session) return { mode, reloaded: false };
    await this.ensure(mode);
    return { mode, reloaded: true };
  }

  async ask(question, { onChunk, onDone, temperature, maxTokens, signal } = {}) {
    const session = await this.ensure();
    const t0 = Date.now();
    let firstAt = 0;
    let streamed = "";
    const res = await session.prompt(question, {
      temperature: temperature ?? cfg.llm.temperature,
      maxTokens: maxTokens ?? cfg.llm.maxTokens,
      ...(signal ? { signal } : {}),
      onTextChunk(chunk) {
        if (!firstAt) firstAt = Date.now();
        streamed += chunk;
        onChunk?.(chunk, streamed);
      },
    });
    const text = (res ?? streamed).trim();
    // this.history 只用于界面/成片导出，不回写上下文
    this.history.push({ role: "user", text: question });
    this.history.push({ role: "assistant", text });
    if (this.history.length > 40) this.history = this.history.slice(-40);
    const ms = Date.now() - t0;
    const stats = {
      text,
      ms,
      firstTokenMs: firstAt ? firstAt - t0 : ms,
      tokPerSec: text.length && ms ? +(text.length / (ms / 1000)).toFixed(1) : 0,
      mode: this.mode,
    };
    onDone?.(stats);
    return stats;
  }

  reset() {
    this.history = [];
    setTimeout(() => this.applyPendingPersona(), 0);
    try {
      this.session?.setChatHistory([]);
    } catch {
      // 若版本不支持，重建一个干净会话
      try {
        this.session = new LlamaChatSession({
          contextSequence: this.context.getSequence(),
          systemPrompt: this.persona,
        });
      } catch {}
    }
  }

  async unload() {
    try {
      if (this.session) await this.session.dispose?.();
    } catch {}
    try {
      this.context?.dispose?.();
    } catch {}
    try {
      await this.model?.dispose?.();
    } catch {}
    this.session = null;
    this.context = null;
    this.model = null;
  }

  async dispose() {
    await this.unload();
    try {
      await this.llama?.dispose?.();
    } catch {}
    this.llama = null;
  }
}
