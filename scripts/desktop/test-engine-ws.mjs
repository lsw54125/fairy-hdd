// 引擎服务 WS 端到端测试：chat(流式) + 朗读分段 + 打断
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocket } = require("E:/Game/Fairy/node_modules/ws");

const ws = new WebSocket("ws://127.0.0.1:7801/ws");
const t0 = Date.now();
let reply = null;
let segs = 0;

ws.on("open", () => {
  console.log("已连接");
  ws.send(JSON.stringify({ t: "chat", text: "用两句话说明你现在在本地运行。", speak: true, sid: 1 }));
});

ws.on("message", (buf) => {
  const m = JSON.parse(buf.toString());
  const dt = ((Date.now() - t0) / 1000).toFixed(2);
  if (m.t === "ready") console.log(`+${dt}s ready voices=${m.voices.length}`);
  if (m.t === "token" && !reply) console.log(`+${dt}s 首字`);
  if (m.t === "reply") {
    reply = m.text;
    console.log(`+${dt}s 回复完成 ${m.ms}ms：${m.text}`);
  }
  if (m.t === "segment") {
    segs++;
    console.log(`+${dt}s 音频段#${m.index + 1} ${m.text.length}字 ${Math.round((m.audio.length * 0.75) / 1024)}KB`);
  }
  if (m.t === "done") {
    console.log(`+${dt}s done，共 ${segs} 段`);
    ws.close();
    process.exit(0);
  }
  if (m.t === "error" || m.t === "tts_error") console.log("ERR", m.error);
});

setTimeout(() => {
  console.log("超时");
  process.exit(1);
}, 180000);
