// 连续两次 ASR / 连续切音色（验证旁路进程可复用）
import fs from "node:fs";
import { AsrClient } from "../../engine/lib/asr.mjs";
import { TtsClient } from "../../engine/lib/tts.mjs";
import { saveState, abs, TMP, state } from "../../engine/lib/config.mjs";

const asr = new AsrClient();
const tts = new TtsClient();
const t = async (n, f) => {
  const s = Date.now();
  try {
    console.log(`[OK  ] ${n} ${Date.now() - s}ms :: ${String(await f()).slice(0, 90)}`);
  } catch (e) {
    console.log(`[FAIL] ${n} ${Date.now() - s}ms :: ${e.message}`);
  }
};

const wav = abs("logs/tmp/asrtest16k.wav");
if (!fs.existsSync(wav)) fs.copyFileSync(abs("logs/tmp/selftest16k.wav"), wav);

await t("asr#1", async () => (await asr.transcribe(wav)).text);
await t("asr#2", async () => (await asr.transcribe(wav)).text);

const voices = fs
  .readdirSync(abs("voices"))
  .filter((f) => f.endsWith(".wav"))
  .map((f) => f.replace(/\.wav$/, ""));
console.log("[voices]", voices.join(", "));

const orig = state.activeVoice;
for (const [i, v] of voices.entries()) {
  await t(`切换音色#${i + 1} ${v}`, async () => {
    saveState({ activeVoice: v });
    const r = await tts.speak(`现在是第${i + 1}个音色。`);
    return `${r.engine} ${r.ms}ms`;
  });
}
saveState({ activeVoice: orig || "" });

asr.stop();
tts.stop();
process.exit(0);
