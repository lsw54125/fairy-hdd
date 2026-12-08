import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { ENGINE, ROOT, TMP, abs, cfg, logTo, state } from "./config.mjs";

/**
 * TTS 旁路进程：GPT-SoVITS（音色克隆）→ 失败时回退 Windows SAPI
 */
export class TtsClient {
  constructor() {
    this.proc = null;
    this.ready = false;
    this.engine = null;
    this.pending = new Map();
    this.seq = 0;
    this.startP = null;
  }

  get scriptPath() {
    return path.join(ROOT, "app", "py", "tts_server.py");
  }

  async start() {
    if (this.startP) return this.startP;
    this.startP = this._start();
    return this.startP;
  }

  async _start() {
    const engine = cfg.tts.engine || "gpt-sovits";
    if (engine === "sapi") {
      this.engine = "sapi";
      this.ready = true;
      logTo("tts.log", "[tts] config 指定 sapi → 使用系统音色");
      return;
    }
    const engineDir = abs(cfg.tts.engineDir);
    // ming 引擎：可选的低配本地 TTS（实测 babble，默认不启用）
    if (engine === "ming") {
      const mingDir = abs("models/tts/ming");
      if (!fs.existsSync(path.join(mingDir, "model.safetensors"))) {
        this.engine = "sapi";
        this.ready = true;
        logTo("tts.log", "[tts] ming 权重缺失 → 回退 SAPI");
        return;
      }
      return this._spawn(path.join(ENGINE, "py", "ming_server.py"), this.mingPython(), {
        FAIRY_MING_DIR: mingDir,
        FAIRY_MING_DEVICE: "cuda:0",
        FAIRY_TTS_REF: abs(cfg.tts.refAudio),
      });
    }
    if (!fs.existsSync(path.join(engineDir, "GPT_SoVITS"))) {
      this.engine = "sapi";
      this.ready = true;
      logTo("tts.log", "[tts] GPT-SoVITS 未就绪 → 回退 SAPI");
      return;
    }
    // 参考音色的文本：优先 config.json，其次 voices/ref.txt（换音色时自动写入）
    let promptText = cfg.tts.promptText || "";
    const refTxt = abs("voices/ref.txt");
    if (!promptText && fs.existsSync(refTxt)) promptText = fs.readFileSync(refTxt, "utf8").trim();
    // 但真正的参考音/文本在每次 speak 时按当前激活音色动态解析（见 resolveVoice）
    const { PYTHON } = await import("./config.mjs");
    return this._spawn(path.join(ENGINE, "py", "tts_server.py"), PYTHON, {
      FAIRY_TTS_DIR: engineDir,
      FAIRY_TTS_PRETRAINED: abs(cfg.tts.pretrainedDir),
      FAIRY_TTS_REF: abs(cfg.tts.refAudio),
      FAIRY_TTS_PROMPT_TEXT: promptText,
      FAIRY_TTS_PROMPT_LANG: cfg.tts.promptLang || "zh",
      FAIRY_TTS_DEVICE: cfg.tts.device || "cuda",
    });
  }

  /** ming 引擎需要 transformers 4.46 的独立环境（见 docs/install-log.md） */
  mingPython() {
    const p = abs("runtime/ming-venv/Scripts/python.exe");
    return fs.existsSync(p) ? p : abs("runtime/python311/python.exe");
  }

  async _spawn(script, python, env) {
    this.proc = spawn(python, [script], {
      cwd: ROOT,
      env: { ...process.env, ...env, PYTHONIOENCODING: "utf-8" },
      windowsHide: true,
    });
    readline.createInterface({ input: this.proc.stdout }).on("line", (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.ready) {
        this.ready = true;
        this.engine = msg.engine || "gpt-sovits";
        return;
      }
      const p = this.pending.get(msg.id);
      if (p) {
        this.pending.delete(msg.id);
        msg.ok ? p.resolve(msg) : p.reject(new Error(msg.error || "tts failed"));
      }
    });
    this.proc.stderr.on("data", (d) => logTo("tts.log", String(d).trim()));
    this.proc.on("exit", () => {
      this.proc = null;
      this.ready = false;
      this.startP = null;
      if (this.engine !== "sapi") this.engine = "sapi";
    });

    try {
      await new Promise((resolve, reject) => {
        const t0 = Date.now();
        const tick = () => {
          if (this.ready) return resolve();
          if (!this.proc) return reject(new Error("TTS 进程退出"));
          if (Date.now() - t0 > 180000) return reject(new Error("TTS 启动超时"));
          setTimeout(tick, 300);
        };
        tick();
      });
    } catch (e) {
      logTo("tts.log", `[tts] GPT-SoVITS 启动失败：${e.message} → 回退 SAPI`);
      this.engine = "sapi";
      this.ready = true;
    }
  }

  /** 当前激话的音色：
   *  - 空 / 名字  → voices/<名>.wav（克隆音色）
   *  - model:<名> → models/voices/<名>/（预训练角色音色：s1+s2 权重 + ref.wav）
   */
  resolveVoice() {
    const name = state.activeVoice || "";
    if (name.startsWith("model:")) {
      const dir = abs(`models/voices/${name.slice(6)}`);
      const ref = path.join(dir, "ref.wav");
      const txt = path.join(dir, "ref.txt");
      return {
        model: name.slice(6),
        ref: fs.existsSync(ref) ? ref : null,
        promptText: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "",
        s1: path.join(dir, "s1.ckpt"),
        s2: path.join(dir, "s2.pth"),
      };
    }
    if (name) {
      const wav = abs(`voices/${name}.wav`);
      const txt = abs(`voices/${name}.txt`);
      if (fs.existsSync(wav)) {
        return { ref: wav, promptText: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "" };
      }
    }
    const ref = abs(cfg.tts.refAudio);
    const txt = abs("voices/ref.txt");
    return { ref, promptText: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : cfg.tts.promptText || "" };
  }

  /** 预加载预训练模型音色（等价于先发一次 set_model），避免首句等待 */
  async preloadModel(s1, s2) {
    await this.start();
    if (this.engine !== "gpt-sovits") return { skipped: true };
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ id, cmd: "set_model", s1, s2 }) + "\n");
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error("模型切换超时"));
        }
      }, 180000);
    });
  }

  /**
   * 把整段回复拆成句子，逐句合成并回调 —— 调用方可以边收边播，
   * 实现「文字跟着语音逐字出现」。
   */
  static splitSentences(text, maxLen = 16) {
    const src = String(text || "").replace(/\r/g, "").trim();
    if (!src) return [];
    const rough = src.split(/(?<=[。！？!?；;\n])/).map((x) => x.trim()).filter(Boolean);
    const parts = [];
    for (const p of rough) {
      if (p.length <= maxLen) {
        parts.push(p);
        continue;
      }
      for (const q of p.split(/(?<=[，,、：:])/).map((x) => x.trim()).filter(Boolean)) parts.push(q);
    }
    // 合并过短的碎片，免得一句话只蹦两三个字
    const merged = [];
    for (const s of parts) {
      const last = merged[merged.length - 1];
      if (last !== undefined && last.length < 6 && last.length + s.length <= maxLen) merged[merged.length - 1] = last + s;
      else merged.push(s);
    }
    return merged.length ? merged : [src];
  }

  /**
   * 流式朗读：逐句合成，每句合成完立即回调（含 base64 音频）。
   * @param {string} text
   * @param {(seg:{index:number,text:string,base64:string,engine:string,ms:number,dur:number}) => void} onSegment
   */
  async speakStream(text, onSegment, opts = {}) {
    const sentences = TtsClient.splitSentences(text);
    let index = 0;
    for (const seg of sentences) {
      if (opts.cancelled && opts.cancelled()) break;
      const r = await this.speak(seg, opts);
      const base64 = fs.readFileSync(r.file).toString("base64");
      onSegment?.({
        index: index++,
        text: seg,
        base64,
        engine: r.engine,
        ms: r.ms,
        bytes: fs.statSync(r.file).size,
      });
    }
    return { segments: index };
  }

  /** @returns {Promise<{file:string, engine:string, ms:number}>} */
  async speak(text, opts = {}) {
    await this.start();
    if (this.engine === "sapi" || opts.engine === "sapi") return this.sapi(text);
    const id = ++this.seq;
    const out = path.join(TMP, `tts-${id}.wav`);
    const v = this.resolveVoice();
    const payload =
      JSON.stringify({
        id,
        text,
        out,
        text_lang: opts.lang || "zh",
        speed: opts.speed ?? 1.0,
        ref_audio: opts.refAudio ? abs(opts.refAudio) : v.ref,
        prompt_text: opts.promptText ?? v.promptText,
        ...(v.s1 && v.s2 ? { s1: v.s1, s2: v.s2 } : {}),
      }) + "\n";
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: (m) => resolve({ file: m.out || out, engine: "gpt-sovits", ms: m.ms }), reject });
      this.proc.stdin.write(payload);
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error("TTS 超时"));
        }
      }, 180000);
    });
  }

  /** Windows SAPI 兜底（离线、零依赖） */
  sapi(text, voiceName = null, outFile = null) {
    const out = outFile || path.join(TMP, `sapi-${Date.now()}.wav`);
    const txtFile = out + ".txt";
    fs.writeFileSync(txtFile, text, "utf8");
    const pick = voiceName
      ? `$s.SelectVoice('${String(voiceName).replace(/'/g, "''")}')`
      : `$voices = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'zh*' }
if ($voices) { $s.SelectVoice($voices[0].VoiceInfo.Name) }`;
    const ps = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
${pick}
$s.SetOutputToWaveFile('${out.replace(/'/g, "''")}')
$s.Speak([System.IO.File]::ReadAllText('${txtFile.replace(/'/g, "''")}'))
$s.Dispose()
`;
    const t0 = Date.now();
    return new Promise((resolve, reject) => {
      const p = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true });
      p.on("error", reject);
      p.on("exit", (code) => {
        try {
          fs.unlinkSync(txtFile);
        } catch {}
        if (code === 0 && fs.existsSync(out)) resolve({ file: out, engine: "sapi", ms: Date.now() - t0 });
        else reject(new Error(`SAPI 失败 code=${code}`));
      });
    });
  }

  stop() {
    try {
      this.proc?.kill();
    } catch {}
    this.proc = null;
    this.ready = false;
    this.startP = null;
  }
}
