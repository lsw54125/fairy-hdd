// 连发两轮，看 LLM 是否首轮慢（人设 prompt 预填）
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocket } = require("E:/Game/Fairy/node_modules/ws");

const ws = new WebSocket("ws://127.0.0.1:7801/ws");
let phase = 0;
let t0 = 0;

function ask(text, speak) {
  t0 = Date.now();
  console.log(`→ ${text}`);
  ws.send(JSON.stringify({ t: "chat", text, speak: !!speak, sid: phase }));
}

ws.on("open", () => ask("说一句话。", false));
ws.on("message", (buf) => {
  const m = JSON.parse(buf.toString());
  if (m.t === "reply") {
    console.log(`  ← 首字 ${m.firstTokenMs}ms / 总计 ${m.ms}ms：${m.text}`);
    if (phase === 0) {
      phase = 1;
      setTimeout(() => ask("再说一句。", false), 300);
    } else {
      ws.close();
      process.exit(0);
    }
  }
});
setTimeout(() => process.exit(1), 120000);
