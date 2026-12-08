import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocket } = require("E:/Game/Fairy/node_modules/ws");

const ws = new WebSocket("ws://127.0.0.1:7801/ws");
let phase = 0;
const log = (...a) => console.log(...a);

ws.on("open", () => ws.send(JSON.stringify({ t: "chat", text: "我叫绳匠，记住这个名字。", speak: false, sid: 1 })));
ws.on("message", (b) => {
  const m = JSON.parse(b.toString());
  if (m.t !== "reply") return;
  log(`第${++phase}轮：${m.text}`);
  if (phase === 1) {
    // 中途换人设（模拟换音色）
    ws.send(JSON.stringify({ t: "persona", text: "你是「11号」，H.D.D 终端。称呼对方为「绳匠」。" }));
    setTimeout(() => ws.send(JSON.stringify({ t: "chat", text: "我刚才说我叫什么？", speak: false, sid: 2 })), 600);
  } else {
    log(/绳匠/.test(m.text) ? "PASS 上下文还在" : "FAIL 上下文丢了");
    process.exit(/绳匠/.test(m.text) ? 0 : 1);
  }
});
setTimeout(() => process.exit(1), 60000);
