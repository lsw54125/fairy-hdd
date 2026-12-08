// 逐个音色试音：列出音色库 → 每个合成一句 → 报告时长/引擎
import fs from "node:fs";
import path from "node:path";
import { TtsClient } from "../../engine/lib/tts.mjs";
import { abs, saveState, state } from "../../engine/lib/config.mjs";

const tts = new TtsClient();
const prev = state.activeVoice;

const clones = fs
  .readdirSync(abs("voices"))
  .filter((f) => f.endsWith(".wav"))
  .map((f) => f.replace(/\.wav$/, ""));

const modelsDir = abs("models/voices");
const models = fs.existsSync(modelsDir)
  ? fs
      .readdirSync(modelsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(modelsDir, d.name, "s1.ckpt")))
      .map((d) => "model:" + d.name)
  : [];

const all = [...clones, ...models];
console.log(`[库] 克隆 ${clones.length} 个 / 模型 ${models.length} 个 = ${all.length}`);

let ok = 0;
for (const name of all) {
  const t0 = Date.now();
  saveState({ activeVoice: name });
  try {
    const r = await tts.speak("你好，我是这个音色。");
    const kb = Math.round(fs.statSync(r.file).size / 1024);
    console.log(`[OK] ${name.padEnd(18)} ${r.engine} ${(Date.now() - t0).toString().padStart(6)}ms ${kb}KB`);
    ok++;
  } catch (e) {
    console.log(`[FAIL] ${name.padEnd(16)} ${e.message}`);
  }
}

saveState({ activeVoice: prev || "" });
console.log(`[完成] ${ok}/${all.length} 个音色可出声`);
tts.stop();
process.exit(ok === all.length ? 0 : 1);
