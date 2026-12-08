// 管线冒烟测试：SAPI 配音 + Puppeteer 截帧 + FFmpeg 合成
import fs from "node:fs";
import { TtsClient } from "../../engine/lib/tts.mjs";
import { exportVideo, findBrowser } from "../../engine/lib/render.mjs";

const tts = new TtsClient();
const turns = [
  { role: "user", text: "在吗？帮我记录下来今天要做的事。" },
  { role: "assistant", text: "在。三件事：一，把配音换成你的声音；二，试一次手机扫码；三，导出一段对话成片。" },
  { role: "user", text: "好，开始吧。" },
];

console.log("[browser]", findBrowser() || "未找到 Chromium");
const wav = await tts.sapi("这是一段离线合成的测试语音。");
console.log("[sapi]", wav.file, `${(fs.statSync(wav.file).size / 1024).toFixed(0)}KB`, `${wav.ms}ms`);

const r = await exportVideo(turns, { title: "Fairy 管线测试", speak: (t) => tts.speak(t) });
console.log("[render]", r.file, `${(fs.statSync(r.file).size / 1048576).toFixed(2)}MB`, `${r.segments} 段`);
