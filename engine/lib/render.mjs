import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { ROOT, TMP, abs, cfg, logTo } from "./config.mjs";

const run = promisify(execFile);

const FFMPEG = process.env.FAIRY_FFMPEG || "ffmpeg";
const FFPROBE = process.env.FAIRY_FFPROBE || "ffprobe";

/** 找一个能用的 Chromium 内核（优先本机 Edge，避免额外下载） */
export function findBrowser() {
  const cands = [
    process.env.FAIRY_BROWSER,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  ].filter(Boolean);
  return cands.find((p) => fs.existsSync(p)) || null;
}

async function audioDuration(file) {
  const { stdout } = await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Math.max(0.3, parseFloat(stdout.trim()) || 0);
}

function cardHtml(turns, title) {
  const rows = turns
    .map((t) => {
      const isUser = t.role === "user";
      return `<div class="row ${isUser ? "u" : "a"}">
        <div class="bubble">${escapeHtml(t.text)}</div>
      </div>`;
    })
    .join("");
  return `<!doctype html><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1080px;height:1920px;background:radial-gradient(circle at 30% 10%,#16233c,#080d16 60%);font-family:"Microsoft YaHei",system-ui,sans-serif;display:flex;flex-direction:column}
  header{padding:90px 72px 40px;color:#dbe6ff}
  header h1{font-size:64px;font-weight:800;letter-spacing:2px}
  header p{font-size:30px;color:#7d8fb3;margin-top:14px}
  .badge{display:inline-block;margin-top:26px;padding:10px 24px;border-radius:999px;background:#12203a;border:1px solid #29406b;color:#8fb3ff;font-size:26px}
  main{flex:1;display:flex;flex-direction:column;gap:28px;padding:20px 72px;overflow:hidden}
  .row{display:flex}
  .row.u{justify-content:flex-end}
  .bubble{max-width:78%;padding:26px 32px;border-radius:34px;font-size:36px;line-height:1.55;white-space:pre-wrap;word-break:break-word}
  .u .bubble{background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;border-bottom-right-radius:10px}
  .a .bubble{background:#111c2e;border:1px solid #24344f;color:#e7eefc;border-bottom-left-radius:10px}
  footer{padding:0 72px 90px;color:#54678a;font-size:26px;display:flex;justify-content:space-between}
  </style>
  <header><h1>${escapeHtml(title)}</h1><p>离线生成 · 本机推理 · 无云端</p><div class="badge">Fairy · local</div></header>
  <main>${rows}</main>
  <footer><span>Fairy</span><span>${new Date().toLocaleString("zh-CN")}</span></footer>`;
}

function escapeHtml(s = "") {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

/**
 * 把一段对话渲染成竖屏短视频（Puppeteer 截帧 + FFmpeg 合成混音）
 * @param {{role:string,text:string}[]} turns
 * @param {{speak?:(t:string)=>Promise<{file:string}|null>, title?:string}} opts
 */
export async function exportVideo(turns, opts = {}) {
  const outDir = abs(cfg.render?.outDir || "exports");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const work = path.join(TMP, `render-${stamp}`);
  fs.mkdirSync(work, { recursive: true });

  const browserPath = findBrowser();
  let page = null;
  let browser = null;
  const shots = [];

  if (browserPath) {
    const puppeteer = (await import("puppeteer-core")).default;
    browser = await puppeteer.launch({
      executablePath: browserPath,
      headless: true,
      args: ["--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1"],
    });
    page = await browser.newPage();
    await page.setViewport({ width: cfg.render?.width ?? 1080, height: cfg.render?.height ?? 1920 });
  } else {
    logTo("render.log", "[render] 未找到 Chromium 内核，跳过截帧，使用纯色底");
  }

  // 每轮一张卡片：逐轮累积，让观众看到对话在长出来
  for (let i = 0; i < turns.length; i++) {
    const png = path.join(work, `frame-${String(i).padStart(3, "0")}.png`);
    if (page) {
      await page.setContent(cardHtml(turns.slice(0, i + 1), opts.title || "Fairy · 对话成片"), { waitUntil: "load" });
      await page.screenshot({ path: png, type: "png" });
    }
    shots.push(png);
  }
  if (browser) await browser.close();

  // 每轮配音（可选）
  const segs = [];
  for (let i = 0; i < turns.length; i++) {
    const segMp4 = path.join(work, `seg-${String(i).padStart(3, "0")}.mp4`);
    let audio = null;
    if (opts.speak && turns[i].role === "assistant") {
      try {
        audio = await opts.speak(turns[i].text);
      } catch (e) {
        logTo("render.log", `[render] 第 ${i} 段配音失败：${e.message}`);
      }
    }
    const dur = audio?.file ? Math.max(1.8, (await audioDuration(audio.file)) + 0.45) : Math.max(1.6, Math.min(9, turns[i].text.length / 12));
    const args = ["-y", "-loop", "1", "-framerate", String(cfg.render?.fps ?? 30)];
    if (fs.existsSync(shots[i])) args.push("-i", shots[i]);
    if (audio?.file) args.push("-i", audio.file);
    if (!fs.existsSync(shots[i])) {
      args.push("-f", "lavfi", "-i", `color=c=0x0b1220:s=${cfg.render?.width ?? 1080}x${cfg.render?.height ?? 1920}`);
    }
    if (!audio?.file) args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
    args.push(
      "-t", dur.toFixed(2),
      "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", String(cfg.render?.fps ?? 30),
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
      "-af", "apad", "-shortest", segMp4,
    );
    await run(FFMPEG, args, { maxBuffer: 1 << 26 });
    segs.push(segMp4);
  }

  const listFile = path.join(work, "list.txt");
  fs.writeFileSync(listFile, segs.map((s) => `file '${s.replace(/\\/g, "/")}'`).join("\n"), "utf8");
  const outFile = path.join(outDir, `fairy-${stamp}.mp4`);
  await run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", outFile], { maxBuffer: 1 << 26 });
  logTo("render.log", `[render] 成片 -> ${outFile}`);
  return { file: outFile, segments: segs.length, work };
}
