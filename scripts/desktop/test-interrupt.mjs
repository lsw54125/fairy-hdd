// 复现回归：连发两条消息（第二条在上一条朗读时发出），验证串行化 + 打断
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocket } = require("E:/Game/Fairy/node_modules/ws");

const ws = new WebSocket("ws://127.0.0.1:7801/ws");
const t0 = Date.now();
const log = (...a) => console.log(`+${((Date.now() - t0) / 1000).toFixed(2)}s`, ...a);
let replies = 0;

ws.on("open", () => {
  log("连接，发送第一条（speak）");
  ws.send(JSON.stringify({ t: "chat", text: "用两句话说明你现在在本地运行。", speak: true, sid: 1 }));
  // 1.5 秒后（此时她正在合成/朗读）插第二条
  setTimeout(() => {
    log("发送第二条（打断）");
    ws.send(JSON.stringify({ t: "chat", text: "第二句：简单说个数字。", speak: true, sid: 2 }));
  }, 1500);
});

ws.on("message", (buf) => {
  const m = JSON.parse(buf.toString());
  if (m.t === "token") return;
  if (m.t === "reply") {
    replies++;
    log(`回复#${replies} sid=${m.sid} ${m.ms}ms：${m.text}`);
  }
  if (m.t === "segment") log(`  段 sid=${m.sid} #${m.index + 1} ${m.text.length}字`);
  if (m.t === "done") log(`done sid=${m.sid}`);
  if (m.t === "error" || m.t === "tts_error") log("ERR", m.error);
});

setTimeout(() => {
  console.log(replies >= 2 ? "PASS 两条都回来了" : `FAIL 只回来 ${replies} 条`);
  process.exit(replies >= 2 ? 0 : 1);
}, 60000);
