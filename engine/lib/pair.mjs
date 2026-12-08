import http from "node:http";
import os from "node:os";
import crypto from "node:crypto";
import QRCode from "qrcode";
import { cfg, logTo } from "./config.mjs";

/** 取局域网 IPv4（优先 192.168/10./172.16-31） */
export function lanIp() {
  const ifs = os.networkInterfaces();
  const cands = [];
  for (const list of Object.values(ifs)) {
    for (const i of list || []) {
      if (i.family === "IPv4" && !i.internal) cands.push(i.address);
    }
  }
  const rank = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : ip.startsWith("172.") ? 2 : 3);
  cands.sort((a, b) => rank(a) - rank(b));
  return cands[0] || "127.0.0.1";
}

/**
 * 手机扫码配对：本机 HTTP 服务 + 一次性 token，手机浏览器打开即可与同一个 Fairy 对话
 */
export class PairServer {
  constructor({ onChat, onSpeak, onAsr }) {
    this.onChat = onChat;
    this.onSpeak = onSpeak;
    this.onAsr = onAsr;
    this.server = null;
    this.token = null;
    this.port = cfg.pair?.port ?? 7620;
  }

  async start() {
    if (this.server) return this.info();
    this.token = crypto.randomBytes(9).toString("base64url");
    this.server = http.createServer((req, res) => this.handle(req, res));
    // 端口被占（比如另一个 Fairy 已开着）就顺延几个端口，不要直接报错
    const base = this.port;
    let lastErr = null;
    for (let i = 0; i < 6; i++) {
      const port = base + i;
      try {
        await new Promise((resolve, reject) => {
          const onErr = (e) => {
            this.server.removeListener("error", onErr);
            reject(e);
          };
          this.server.once("error", onErr);
          this.server.listen(port, "0.0.0.0", () => {
            this.server.removeListener("error", onErr);
            resolve();
          });
        });
        this.port = port;
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        if (e.code !== "EADDRINUSE") break;
      }
    }
    if (lastErr) {
      this.server = null;
      throw lastErr;
    }
    logTo("pair.log", `[pair] http://${lanIp()}:${this.port}/  token=${this.token}`);
    return this.info();
  }

  info() {
    const ip = lanIp();
    const url = `http://${ip}:${this.port}/?t=${this.token}`;
    return { url, ip, port: this.port, token: this.token, running: !!this.server };
  }

  async qrDataUrl() {
    const { url } = await this.start();
    return QRCode.toDataURL(url, { margin: 1, width: 512, color: { dark: "#0b1220", light: "#ffffff" } });
  }

  async handle(req, res) {
    const u = new URL(req.url, `http://${req.headers.host}`);
    const json = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(obj));
    };
    if (u.pathname === "/") {
      if (u.searchParams.get("t") !== this.token) {
        res.writeHead(401, { "content-type": "text/html; charset=utf-8" });
        return res.end("<meta charset=utf-8><body style='font-family:system-ui;background:#0b1220;color:#e7eefc;padding:40px'>配对失败：二维码已失效，请在桌面端重新生成。</body>");
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(MOBILE_HTML);
    }
    if (u.pathname === "/api/chat" && req.method === "POST") {
      if (u.searchParams.get("t") !== this.token) return json(401, { error: "bad token" });
      const body = await readJson(req);
      if (!body?.text) return json(400, { error: "empty" });
      try {
        const out = await this.onChat(body.text);
        const audio = body.speak ? await this.onSpeak(out.text) : null;
        return json(200, { text: out.text, audio: audio?.base64 || null });
      } catch (e) {
        return json(500, { error: String(e.message || e) });
      }
    }
    if (u.pathname === "/api/asr" && req.method === "POST") {
      if (u.searchParams.get("t") !== this.token) return json(401, { error: "bad token" });
      try {
        const buf = await readBody(req);
        if (!buf || buf.length < 1000) return json(400, { error: "音频太短" });
        const out = await this.onAsr(buf);
        return json(200, out);
      } catch (e) {
        return json(500, { error: String(e.message || e) });
      }
    }
    if (u.pathname === "/api/ping") return json(200, { ok: true, name: "Fairy" });
    json(404, { error: "not found" });
  }

  async stop() {
    if (!this.server) return;
    await new Promise((r) => this.server.close(r));
    this.server = null;
  }
}

function readBody(req, limit = 32 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (d) => {
      size += d.length;
      if (size > limit) {
        reject(new Error("音频过大"));
        req.destroy();
        return;
      }
      chunks.push(d);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function readJson(req) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (d) => (s += d));
    req.on("end", () => {
      try {
        resolve(JSON.parse(s || "{}"));
      } catch {
        resolve(null);
      }
    });
  });
}

import { MOBILE_HTML } from "./mobile-page.mjs";
