// 生成一个"开箱能说话"的中文参考音色（Windows SAPI），并写好参考文本
// 用法：node scripts/make-default-voice.mjs
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../engine/lib/config.mjs";
import { TtsClient } from "../../engine/lib/tts.mjs";

const TEXT = "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。";
const out = path.join(ROOT, "voices", "ref.wav");
fs.mkdirSync(path.dirname(out), { recursive: true });

const tts = new TtsClient();
const r = await tts.sapi(TEXT);
fs.copyFileSync(r.file, out);
fs.writeFileSync(path.join(ROOT, "voices", "ref.txt"), TEXT, "utf8");
console.log("[voice] 默认参考音色已生成:", out, `${(fs.statSync(out).size / 1024).toFixed(0)}KB`);
console.log("[voice] 参考文本:", TEXT);
