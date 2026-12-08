import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 打包后由主进程注入 FAIRY_ROOT（= resources 目录，模型/引擎/音色都放在那里）
export const ROOT = process.env.FAIRY_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ENGINE = path.join(ROOT, "engine");
export const LOGS = path.join(ROOT, "logs");
export const TMP = path.join(ROOT, "logs", "tmp");

for (const d of [LOGS, TMP]) fs.mkdirSync(d, { recursive: true });

export const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));

export const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));

/** 统一读写运行期状态（当前模型模式、音量等） */
const stateFile = path.join(LOGS, "state.json");
export const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : { modelMode: "fast" };
export function saveState(patch = {}) {
  Object.assign(state, patch);
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

export function logTo(name, line) {
  try {
    fs.appendFileSync(path.join(LOGS, name), line.endsWith("\n") ? line : line + "\n");
  } catch {}
}

export const PYTHON = process.env.FAIRY_PYTHON || path.join(ROOT, "runtime", "python311", "python.exe");
