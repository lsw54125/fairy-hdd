#!/usr/bin/env node
// Fairy 引擎服务：把本地 LLM / ASR / TTS / 音色库对外暴露成 WebSocket + HTTP
// 供 FairyCall（信息 + 通话双模式）等前端复用同一套 17GB 推理栈，不重复占显存。
//
// 启动： node E:\Game\Fairy\engine-server.mjs [端口，默认 7801]
// 协议（WS，JSON）：
//   → {t:"hello"}
//   ← {t:"ready", status, voices}
//   → {t:"chat", text, speak?:true, sid}
//   ← {t:"token", text}               逐字流
//   ← {t:"reply", text, ms, firstTokenMs}  LLM 出完
//   ← {t:"segment", sid, index, text, audio}  朗读分段（base64 wav）
//   ← {t:"done", sid}                 全部完成
//   → {t:"asr", audio}                base64 webm → ← {t:"asr", text, ms}
//   → {t:"voices"}                    → ← {t:"voices", list}
//   → {t:"activate", name}            → ← {t:"activated", active, version, voices}
//   → {t:"persona", text}             换人设
//   → {t:"stop"}                      打断当前朗读/生成
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { WebSocketServer } = require("ws");
import { ROOT, TMP, abs, cfg, logTo, saveState, state } from "./lib/config.mjs";
import { Llm } from "./lib/llm.mjs";
import { AsrClient } from "./lib/asr.mjs";
import { TtsClient } from "./lib/tts.mjs";

const run = promisify(execFile);
const FFMPEG = process.env.FAIRY_FFMPEG || "ffmpeg";
const PORT = Number(process.argv[2] || process.env.FAIRY_ENGINE_PORT || 7801);

const llm = new Llm();
// LLM 会话不可并发调用：所有 chat 串到一条链上，新消息会先打断上一轮朗读
let chatChain = Promise.resolve();
const asr = new AsrClient();
const tts = new TtsClient();

// ---------------- 音色头像 ----------------
const AVATAR_DIR = () => path.join(abs("voices"), "avatars");
const AVATAR_EXT = [".png", ".jpg", ".jpeg", ".webp", ".gif"];

/** 找某个音色的头像文件（voices/avatars/<音色名>.<ext>） */
function avatarFile(name) {
  const raw = String(name || "").replace(/^model:/, "");
  const short = raw.replace(/^(星铁-|绝区零-|sapi-)/, ""); // 允许用短名做文件名
  for (const key of [raw, short, safeName(raw), safeName(short)]) {
    for (const ext of AVATAR_EXT) {
      const f = path.join(AVATAR_DIR(), key + ext);
      if (fs.existsSync(f)) return f;
    }
  }
  return null;
}

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

// ---------------- 音色库（无 Electron 依赖版） ----------------
const safeName = (n) =>
  String(n || "")
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .trim()
    .slice(0, 40) || "voice";

function listVoices() {
  const out = [];
  const vdir = abs("voices");
  const active = state.activeVoice || "ref";
  if (fs.existsSync(vdir)) {
    for (const f of fs.readdirSync(vdir)) {
      if (!/\.(wav|mp3|flac|m4a|ogg)$/i.test(f)) continue;
      const name = f.replace(/\.[^.]+$/, "");
      const txt = path.join(vdir, name + ".txt");
      out.push({
        name,
        label: name,
        kind: "clone",
        hasAvatar: !!avatarFile(name),
        active: name === active,
        prompt: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "",
        mb: +(fs.statSync(path.join(vdir, f)).size / 1048576).toFixed(2),
      });
    }
  }
  const mdir = abs("models/voices");
  if (fs.existsSync(mdir)) {
    for (const d of fs.readdirSync(mdir)) {
      const base = path.join(mdir, d);
      const s1 = path.join(base, "s1.ckpt");
      const s2 = path.join(base, "s2.pth");
      if (!fs.existsSync(s1) || !fs.existsSync(s2)) continue;
      const txt = path.join(base, "ref.txt");
      let meta = {};
      try {
        meta = JSON.parse(fs.readFileSync(path.join(base, "meta.json"), "utf8"));
      } catch {}
      out.push({
        name: "model:" + d,
        label: d,
        kind: "model",
        hasAvatar: !!avatarFile(d),
        active: "model:" + d === active,
        prompt: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "",
        hasRef: fs.existsSync(path.join(base, "ref.wav")),
        version: meta.version || "",
        note: meta.note || "",
        mb: +((fs.statSync(s1).size + fs.statSync(s2).size) / 1048576).toFixed(0),
      });
    }
  }
  return out.sort((a, b) =>
    a.active ? -1 : b.active ? 1 : a.kind === b.kind ? a.label.localeCompare(b.label) : a.kind === "clone" ? -1 : 1,
  );
}

async function activateVoice(name) {
  const raw = String(name || "");
  if (raw.startsWith("model:")) {
    const m = raw.slice(6);
    const base = abs(`models/voices/${m}`);
    if (!fs.existsSync(path.join(base, "s1.ckpt"))) throw new Error("模型音色不存在：" + m);
    saveState({ activeVoice: raw });
    const r = await tts.preloadModel(path.join(base, "s1.ckpt"), path.join(base, "s2.pth"));
    return { active: raw, version: r.version || "" };
  }
  const n = safeName(raw);
  if (!fs.existsSync(path.join(abs("voices"), n + ".wav"))) throw new Error("音色不存在：" + n);
  saveState({ activeVoice: n });
  try {
    await tts.preloadModel(null, null);
  } catch {}
  return { active: n, version: "" };
}

// ---------------- HTTP / WS ----------------
const server = http.createServer((req, res) => {
  // 音色头像（没有就 404，前端自动回退成渐变首字）
  if (req.url.startsWith("/avatar")) {
    const u = new URL(req.url, "http://127.0.0.1");
    const f = avatarFile(u.searchParams.get("name") || "");
    if (!f) {
      res.writeHead(404);
      return res.end();
    }
    const ext = path.extname(f).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": "public, max-age=86400",
    });
    return fs.createReadStream(f).pipe(res);
  }
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, engine: "fairy", llm: !!llm.session, tts: tts.engine || "pending", voices: listVoices().length }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server, path: "/ws" });

function statusPayload() {
  return {
    t: "status",
    llm: { ready: !!llm.session, mode: llm.mode },
    tts: { ready: tts.ready, engine: tts.engine || "pending" },
    asr: { ready: asr.ready },
    personas: true,
  };
}

function broadcastStatus() {
  const data = JSON.stringify(statusPayload());
  for (const c of wss.clients) if (c.readyState === 1) c.send(data);
}

wss.on("connection", (ws) => {
  let sid = 0; // 当前会话 id，用于打断
  const send = (o) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(o));
  };

  send({ t: "ready", status: { mode: llm.mode, engine: tts.engine || "pending" }, voices: listVoices() });

  ws.on("message", async (buf) => {
    let msg;
    try {
      msg = JSON.parse(buf.toString("utf8"));
    } catch {
      return;
    }
    try {
      switch (msg.t) {
        case "ping":
          send({ t: "pong", at: Date.now() });
          break;

        case "status":
          send(statusPayload());
          break;

        case "voices":
          send({ t: "voices", list: listVoices() });
          break;

        case "activate": {
          const r = await activateVoice(msg.name);
          send({ t: "activated", ...r, voices: listVoices() });
          break;
        }

        case "persona": {
          const changed = llm.setPersona(String(msg.text || ""));
          send({ t: "persona", ok: true, changed });
          if (changed) {
            // Ԥ�ȣ��� system prompt �� prefill ��������������û���һ�仰
            llm
              .ask("��ʼ��", { maxTokens: 1 })
              .then(() => broadcastStatus())
              .catch(() => {});
          }
          break;
        }

        case "stop":
          sid = -1;
          tts.stop();
          send({ t: "stopped" });
          break;

        case "chat": {
          const mySid = ++sid; // 新 sid 会让上一轮 speakStream 的 cancelled() 立刻为真
          const text = String(msg.text || "").trim();
          if (!text) {
            send({ t: "error", sid: mySid, error: "空消息" });
            break;
          }
          // 排队：等上一轮 LLM 结束（避免并发 prompt 挂住）
          const prev = chatChain;
          let release;
          chatChain = new Promise((res) => (release = res));
          try {
            await prev;
          } catch {}
          let r;
          try {
            r = await llm.ask(text, {
              onChunk: (chunk, all) => {
                if (mySid !== sid) return;
                send({ t: "token", sid: mySid, text: chunk, all });
              },
            });
          } finally {
            release();
          }
          if (mySid !== sid) break;
          send({ t: "reply", sid: mySid, text: r.text, ms: r.ms, firstTokenMs: r.firstTokenMs, mode: r.mode });

          if (msg.speak) {
            try {
              await tts.speakStream(
                r.text,
                (seg) => {
                  if (mySid !== sid) return;
                  send({ t: "segment", sid: mySid, index: seg.index, text: seg.text, audio: seg.base64, engine: seg.engine, ms: seg.ms });
                },
                { cancelled: () => mySid !== sid },
              );
            } catch (e) {
              send({ t: "tts_error", sid: mySid, error: String(e.message || e) });
            }
          }
          if (mySid === sid) send({ t: "done", sid: mySid });
          break;
        }

        case "asr": {
          const stamp = Date.now();
          const webm = path.join(TMP, `e-${stamp}.webm`);
          const wav = path.join(TMP, `e-${stamp}.wav`);
          fs.mkdirSync(TMP, { recursive: true });
          fs.writeFileSync(webm, Buffer.from(msg.audio || "", "base64"));
          const t0 = Date.now();
          try {
            await run(FFMPEG, ["-y", "-loglevel", "error", "-i", webm, "-ac", "1", "-ar", "16000", wav], { maxBuffer: 1 << 26 });
            const r = await asr.transcribe(wav);
            const clean = String(r.text || "").trim();
            const meaningful = /[\p{L}\p{N}]/u.test(clean);
            send({ t: "asr", text: meaningful ? clean : "", lang: r.lang, ms: Date.now() - t0, raw: clean });
          } catch (e) {
            send({ t: "asr", text: "", error: String(e.message || e) });
          } finally {
            try {
              fs.unlinkSync(webm);
              fs.unlinkSync(wav);
            } catch {}
          }
          break;
        }

        default:
          send({ t: "error", error: "未知消息：" + msg.t });
      }
    } catch (e) {
      send({ t: "error", sid: msg?.sid, error: String((e && e.message) || e) });
    }
  });
});

server.listen(PORT, "127.0.0.1", async () => {
  console.log(`[engine] ws://127.0.0.1:${PORT}/ws  (voices: ${listVoices().length})`);
  logTo("engine.log", `[engine] 启动 ${PORT}`);
  // 预热
  try {
    await llm.ensure(state.modelMode || "fast");
    console.log("[engine] LLM 就绪", llm.mode);
  } catch (e) {
    console.log("[engine] LLM 预热失败:", e.message);
  }
  tts
    .start()
    .then(() => {
      console.log("[engine] TTS 就绪", tts.engine);
      broadcastStatus();
    })
    .catch((err) => console.log("[engine] TTS 预热失败:", err.message));
});

process.on("SIGINT", () => {
  asr.stop();
  tts.stop();
  process.exit(0);
});
