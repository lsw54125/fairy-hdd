// 预训练模型音色：切换 + 合成 + 切回底模
import fs from "node:fs";
import { TtsClient } from "../../engine/lib/tts.mjs";
import { saveState, state, abs } from "../../engine/lib/config.mjs";

const tts = new TtsClient();
const prev = state.activeVoice;

async function trySpeak(label) {
  const t0 = Date.now();
  try {
    const r = await tts.speak("你好，这是模型音色的试听。");
    const size = fs.statSync(r.file).size;
    console.log(`[OK  ] ${label} ${Date.now() - t0}ms ${r.engine} ${Math.round(size / 1024)}KB ${r.file}`);
  } catch (e) {
    console.log(`[FAIL] ${label} ${Date.now() - t0}ms ${e.message}`);
  }
}

console.log("[base] 底模零样本克隆");
saveState({ activeVoice: "ref" });
await trySpeak("clone/ref");

console.log("[model] 预训练模型音色 ATRI");
saveState({ activeVoice: "model:atri" });
await trySpeak("model/atri");

console.log("[back] 切回克隆");
saveState({ activeVoice: "ref" });
await trySpeak("clone/ref again");

saveState({ activeVoice: prev || "" });
tts.stop();
process.exit(0);
