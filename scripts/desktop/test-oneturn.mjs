import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocket } = require("E:/Game/Fairy/node_modules/ws");

const ws = new WebSocket("ws://127.0.0.1:7801/ws");
const t0 = Date.now();
const log = (...a) => console.log(`+${((Date.now() - t0) / 1000).toFixed(2)}s`, ...a);

ws.on("open", () => ws.send(JSON.stringify({ t: "chat", text: "绳匠，汇报一下当前状态。", speak: true, sid: 1 })));
ws.on("message", (b) => {
  const m = JSON.parse(b.toString());
  if (m.t === "token") return;
  if (m.t === "reply") log(`reply len=${(m.text || "").length} text=${JSON.stringify(m.text)}`);
  if (m.t === "segment") log(`segment #${m.index + 1} ${m.text.length}字`);
  if (m.t === "done") {
    log("done");
    process.exit(0);
  }
  if (m.t === "error" || m.t === "tts_error") log("ERR", m.error);
});
setTimeout(() => {
  log("超时（60s 未 done）");
  process.exit(1);
}, 60000);
