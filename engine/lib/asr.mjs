import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { ENGINE, PYTHON, abs, cfg, logTo } from "./config.mjs";

/**
 * ASR 旁路进程：python asr_server.py（sherpa-onnx + SenseVoice）
 * 协议：stdin/stdout 行 JSON
 */
export class AsrClient {
  constructor() {
    this.proc = null;
    this.ready = false;
    this.pending = new Map();
    this.seq = 0;
  }

  async start() {
    if (this.proc) return;
    const script = path.join(ENGINE, "py", "asr_server.py");
    if (!fs.existsSync(PYTHON)) throw new Error(`Python 运行时缺失: ${PYTHON}`);
    this.proc = spawn(PYTHON, [script], {
      cwd: abs("."),
      env: { ...process.env, FAIRY_ASR_DIR: abs(cfg.asr.modelDir), FAIRY_ASR_THREADS: String(cfg.asr.threads ?? 4), PYTHONIOENCODING: "utf-8" },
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
        return;
      }
      const p = this.pending.get(msg.id);
      if (p) {
        this.pending.delete(msg.id);
        msg.ok ? p.resolve(msg) : p.reject(new Error(msg.error || "asr failed"));
      }
    });
    this.proc.stderr.on("data", (d) => logTo("asr.log", String(d).trim()));
    this.proc.on("exit", () => {
      this.proc = null;
      this.ready = false;
    });
    await this.waitReady(120000);
  }

  waitReady(ms) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      const tick = () => {
        if (this.ready) return resolve();
        if (Date.now() - t0 > ms) return reject(new Error("ASR 启动超时"));
        setTimeout(tick, 200);
      };
      tick();
    });
  }

  /** @param {string} wavPath 16k 单声道 wav */
  async transcribe(wavPath) {
    await this.start();
    const id = ++this.seq;
    const payload = JSON.stringify({ id, wav: wavPath }) + "\n";
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(payload);
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error("ASR 超时"));
        }
      }, 120000);
    });
  }

  stop() {
    try {
      this.proc?.stdin.write(JSON.stringify({ cmd: "quit" }) + "\n");
      this.proc?.kill();
    } catch {}
    this.proc = null;
    this.ready = false;
  }
}
