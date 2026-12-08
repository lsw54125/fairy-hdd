// 测量模型音色切换耗时：冷加载 vs 缓存命中（走真实 TtsClient 链路）
import fs from "node:fs";
import path from "node:path";
import { TtsClient } from "../../engine/lib/tts.mjs";
import { abs } from "../../engine/lib/config.mjs";

const tts = new TtsClient();
const mv = abs("models/voices");
const voices = fs
  .readdirSync(mv)
  .filter((d) => fs.existsSync(path.join(mv, d, "s1.ckpt")) && d.startsWith("星铁-"))
  .sort();
if (voices.length < 2) throw new Error("模型音色不足");
const [a, b] = voices;
console.log("测试角色:", a, "/", b);

const p = (name, f) => path.join(mv, name, f);

async function step(label, fn) {
  const t = Date.now();
  try {
    const r = await fn();
    console.log(`  ${label.padEnd(20)} ${String(Date.now() - t).padStart(6)}ms  ${r ?? ""}`);
  } catch (e) {
    console.log(`  ${label.padEnd(20)} ${String(Date.now() - t).padStart(6)}ms  FAIL ${e.message}`);
  }
}

// 预热：把底模拉起来（含首次加载）
await step("启动+底模", async () => (await tts.speak("预热。")).engine);

await step("A 冷加载", async () => (await tts.preloadModel(p(a, "s1.ckpt"), p(a, "s2.pth"))).version);
await step("A 首次合成", async () => `${(await tts.speak("你好。")).ms}ms`);
await step("B 冷加载", async () => (await tts.preloadModel(p(b, "s1.ckpt"), p(b, "s2.pth"))).version);
await step("B 首次合成", async () => `${(await tts.speak("你好。")).ms}ms`);
await step("A 再切（缓存）", async () => (await tts.preloadModel(p(a, "s1.ckpt"), p(a, "s2.pth"))).version);
await step("B 再切（缓存）", async () => (await tts.preloadModel(p(b, "s1.ckpt"), p(b, "s2.pth"))).version);
await step("回底模（缓存）", async () => (await tts.preloadModel(null, null)).version);

tts.stop();
process.exit(0);
