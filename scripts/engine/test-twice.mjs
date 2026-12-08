// 复现「第二次报错」：连续两轮对话 + 连续两次朗读
import { Llm } from "../../engine/lib/llm.mjs";
import { TtsClient } from "../../engine/lib/tts.mjs";

const llm = new Llm();
const tts = new TtsClient();

async function step(name, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    console.log(`[OK  ] ${name}  ${Date.now() - t0}ms  ${typeof r === "string" ? r : JSON.stringify(r).slice(0, 120)}`);
  } catch (e) {
    console.log(`[FAIL] ${name}  ${Date.now() - t0}ms  ${e && e.message ? e.message : e}`);
    if (e && e.stack) console.log(String(e.stack).split("\n").slice(0, 6).join("\n"));
  }
}

await step("llm #1", async () => (await llm.ask("你好，说一句话。")).text);
await step("llm #2", async () => (await llm.ask("再说一句。")).text);
await step("llm #3", async () => (await llm.ask("第三句。")).text);
await step("tts #1", async () => (await tts.speak("第一次朗读。")).engine);
await step("tts #2", async () => (await tts.speak("第二次朗读。")).engine);
await step("tts #3", async () => (await tts.speak("第三次朗读。")).engine);

await llm.dispose();
tts.stop();
process.exit(0);
