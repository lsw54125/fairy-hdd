import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { LOGS, ROOT, TMP, abs, cfg, state, saveState } from "./config.mjs";
import { exportVideo } from "./render.mjs";

const run = promisify(execFile);
const FFMPEG = process.env.FAIRY_FFMPEG || "ffmpeg";

/** 读 wav 的峰值/RMS，验证音量归一化是否生效 */
async function wavStats(file) {
  const py = path.join(ROOT, "runtime", "python311", "python.exe");
  const code = `import wave,numpy as np,sys,json
w=wave.open(sys.argv[1]);d=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)
rms=float(np.sqrt((d**2).mean()));pk=int(np.abs(d).max())
print(json.dumps({"dur":round(w.getnframes()/w.getframerate(),2),"rms":round(rms),"peak":pk,
"dbfs":round(20*np.log10(max(rms,1)/32768),1)}))`;
  try {
    const { stdout } = await run(py, ["-c", code, file], { maxBuffer: 1 << 20 });
    return JSON.parse(stdout.trim());
  } catch {
    return null;
  }
}

/** 准备一段 16k 中文测试音频（缺失时用 SAPI 现生成） */
async function ensureSampleWav(tts) {
  const wav16 = path.join(TMP, "selftest16k.wav");
  if (fs.existsSync(wav16) && fs.statSync(wav16).size > 10000) return wav16;
  const src = await tts.sapi("今天天气不错，我们出去走走吧，顺便把今天的待办事项记下来。");
  await run(FFMPEG, ["-y", "-i", src.file || src, "-ac", "1", "-ar", "16000", wav16], { maxBuffer: 1 << 26 });
  return wav16;
}

/**
 * 完整回归：LLM 多轮 / ASR / TTS 音量 / 音色切换与试听 / 渲染播放 / 成片 / 配对
 * @param {{llm:any, asr:any, tts:any, pair:any, win:any, app:any}} ctx
 */
export async function runSelftest({ llm, asr, tts, pair, win, app }) {
  const out = {};
  const timed = async (fn) => {
    const t0 = Date.now();
    try {
      const v = await fn();
      return { ok: true, ms: Date.now() - t0, ...(v && typeof v === "object" ? v : { value: v }) };
    } catch (e) {
      return { ok: false, ms: Date.now() - t0, error: String((e && e.message) || e) };
    }
  };

  // 1) LLM：两轮 + 上下文记忆
  out.llm = await timed(async () => {
    const r1 = await llm.ask("请记住：我最喜欢的颜色是蓝色。只回复「记住了」。", { maxTokens: 30 });
    const r2 = await llm.ask("我最喜欢什么颜色？只回答颜色。", { maxTokens: 20 });
    return { mode: r1.mode, turn1: r1.text, turn2: r2.text, firstTokenMs: r1.firstTokenMs, remember: /蓝/.test(r2.text) };
  });

  // 2) ASR
  out.asr = await timed(async () => {
    const wav = await ensureSampleWav(tts);
    const r = await asr.transcribe(wav);
    return { text: r.text, lang: r.lang, hit: /天气/.test(r.text) };
  });

  // 3) TTS（GPT-SoVITS）+ 音量归一化
  out.tts = await timed(async () => {
    const r = await tts.speak("自检完成，语音链路正常，音量已经调到合适的大小。");
    const st = await wavStats(r.file);
    return { engine: r.engine, file: r.file, bytes: fs.statSync(r.file).size, ...(st || {}), loud: !!st && st.dbfs > -26 };
  });

  // 4) 音色库：列表 → 逐个试听 → 保持原激活项
  out.voices = await timed(async () => {
    const dir = abs("voices");
    const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".wav")).map((f) => f.replace(/\.wav$/, "")) : [];
    const prev = state.activeVoice || "";
    const results = [];
    for (const name of all.slice(0, 4)) {
      saveState({ activeVoice: name });
      try {
        const r = await tts.speak("试听。");
        results.push({ name, ok: fs.existsSync(r.file), ms: r.ms });
      } catch (e) {
        results.push({ name, ok: false, error: String(e.message || e) });
      }
    }
    saveState({ activeVoice: prev });
    return { total: all.length, tested: results, active: prev };
  });

  // 5) 渲染进程真实播放（Chromium 侧）
  out.playback = await timed(async () => {
    const r = await tts.speak("播放链路测试。");
    const b64 = fs.readFileSync(r.file).toString("base64");
    const js = `
      (async () => {
        const a = new Audio("data:audio/wav;base64," + ${JSON.stringify(b64)});
        const out = {};
        try { await a.play(); out.played = true; } catch (e) { out.played = false; out.err = e.name + ": " + e.message; }
        await new Promise((res) => setTimeout(res, 900));
        out.currentTime = +(a.currentTime || 0).toFixed(2);
        out.advanced = out.currentTime > 0.1;
        a.pause();
        return JSON.stringify(out);
      })()`;
    const s = await win.webContents.executeJavaScript(js);
    return JSON.parse(s);
  });

  // 6) 成片导出
  out.render = await timed(async () => {
    fs.mkdirSync(path.join(TMP, "selftest-render"), { recursive: true });
    const r = await exportVideo(
      [
        { role: "user", text: "自检：帮我验证一下成片渲染。" },
        { role: "assistant", text: "没问题，截帧、混音、编码一条龙走一遍。" },
      ],
      { title: "Fairy 自检", speak: (t) => tts.speak(t) },
    );
    return { file: r.file, segments: r.segments, mb: +(fs.statSync(r.file).size / 1048576).toFixed(2) };
  });

  // 7) 配对 + 手机端语音输入（走 HTTP 真请求）
  out.pair = await timed(async () => {
    const info = await pair.start();
    const png = await pair.qrDataUrl();
    return { url: info.url, port: info.port, qr: png.startsWith("data:image/png") };
  });

  out.mobile = await timed(async () => {
    const wav = await ensureSampleWav(tts);
    const webm = path.join(TMP, "selftest.webm");
    await run(FFMPEG, ["-y", "-loglevel", "error", "-i", wav, "-c:a", "libopus", "-b:a", "32k", webm], { maxBuffer: 1 << 26 });
    const info = await pair.start();
    const base = "http://127.0.0.1:" + info.port;
    const page = await fetch(base + "/?t=" + info.token);
    const html = await page.text();
    const r = await fetch(base + "/api/asr?t=" + info.token, {
      method: "POST",
      headers: { "content-type": "audio/webm" },
      body: fs.readFileSync(webm),
    });
    const j = await r.json();
    return {
      page: page.status,
      hasTalk: /按住说话/.test(html),
      asrStatus: r.status,
      text: j.text,
      hit: /天气/.test(j.text || ""),
    };
  });

  // 8) 预训练模型音色（存在则验证切换）
  out.modelVoice = await timed(async () => {
    const dir = abs("models/voices");
    const names = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
    if (!names.length) return { skipped: true, reason: "未安装社区模型音色" };
    const prev = state.activeVoice;
    const results = [];
    for (const name of names.slice(0, 2)) {
      saveState({ activeVoice: "model:" + name });
      const t0 = Date.now();
      try {
        const r = await tts.speak("模型音色测试。");
        results.push({ name, ok: fs.existsSync(r.file), ms: Date.now() - t0 });
      } catch (e) {
        results.push({ name, ok: false, error: String(e.message || e) });
      }
    }
    saveState({ activeVoice: prev || "" });
    return { tested: results };
  });

  const summary = {
    when: new Date().toISOString(),
    allOk: Object.values(out).every((v) => v.ok),
    out,
  };
  fs.mkdirSync(LOGS, { recursive: true });
  fs.writeFileSync(path.join(LOGS, "selftest.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log("SELFTEST " + JSON.stringify(summary, null, 2));

  asr.stop();
  tts.stop();
  await pair.stop();
  await llm.dispose();
  app.exit(summary.allOk ? 0 : 2);
}
