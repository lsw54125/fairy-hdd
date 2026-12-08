/* Fairy Ⅲ · H.D.D 双模式前端（信息 / 通话）
 * 推理全部走本机引擎服务：E:\Game\Fairy\engine-server.mjs（ws://127.0.0.1:7801/ws） */
const $ = (s) => document.querySelector(s);
const logEl = $("#log");
const inputEl = $("#input");
const hintEl = $("#hint");
const toastEl = $("#toast");

let ws = null;
let sidCounter = 0;
let converseToken = 0; // 每轮对话一个令牌，新消息让旧的播放循环作废
let currentAudio = null;
let voicesCache = [];

/* ---------------- 通用工具 ---------------- */
let toastTimer = 0;
function toast(text, isErr) {
  toastEl.textContent = text;
  toastEl.className = "toast" + (isErr ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.className = "toast hidden"), 3200);
}
function hint(t) {
  hintEl.textContent = t || "";
}
function fmtTimer(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** 去掉纯标点/空白，返回真正有内容的文本（听写为空时不发消息） */
function meaningfulText(raw) {
  const t = String(raw ?? "").trim();
  return /[\p{L}\p{N}]/u.test(t) ? t : "";
}

/* ---------------- WebSocket ---------------- */
const listeners = new Set();
function onMessage(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function setStatus(key, text) {
  const map = { llm: "#st-llm", tts: "#st-tts", voice: "#st-voice", engine: "#st-engine" };
  const el = document.querySelector(map[key]);
  if (el) el.textContent = text;
}

function connect() {
  const url = window.__engineUrl || "ws://127.0.0.1:7801/ws";
  ws = new WebSocket(url);
  ws.onopen = async () => {
    setStatus("engine", "已连接");
    hint("引擎已连接");
    let persona = "";
    try {
      persona = (await window.fairyCall?.persona?.()) || "";
    } catch {}
    if (persona) send({ t: "persona", text: persona });
    send({ t: "status" });
    send({ t: "voices" });
  };
  ws.onclose = () => {
    setStatus("engine", "断开");
    hint("引擎断开，5 秒后重连…（先启动 E:\\Game\\Fairy\\engine-server.mjs）");
    setTimeout(connect, 5000);
  };
  ws.onerror = () => setStatus("engine", "错误");
  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.t === "ready") {
      renderVoices(msg.voices || []);
      if (msg.status) setStatus("llm", msg.status.mode === "quality" ? "7B" : "3B");
    }
    if (msg.t === "status") {
      setStatus("llm", msg.llm?.ready ? (msg.llm.mode === "quality" ? "7B" : "3B") : "待命");
      setStatus("tts", msg.tts?.engine === "gpt-sovits" ? "音色克隆" : msg.tts?.engine || "待命");
    }
    if (msg.t === "voices") renderVoices(msg.list || []);
    if (msg.t === "activated") {
      renderVoices(msg.voices || []);
      toast("音色已切换：" + String(msg.active || "").replace(/^model:/, "") + (msg.version ? `（${msg.version}）` : ""));
    }
    listeners.forEach((fn) => fn(msg));
  };
}

/* ---------------- 头像（有图用图，没图用确定性渐变） ---------------- */
function hashHue(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}

function avatarUrl(name) {
  const raw = String(name || "").replace(/^model:/, "");
  return raw && raw !== "ref" ? `http://127.0.0.1:7801/avatar?name=${encodeURIComponent(raw)}` : null;
}

/** 给一个 .avatar 元素上色 / 上字 / 上有图 */
function paintAvatar(el, name, hasAvatar, initial) {
  if (!el) return;
  const raw = String(name || "").replace(/^model:/, "");
  el.style.backgroundImage = "";
  el.style.background = "";
  el.textContent = "";
  if (hasAvatar) {
    el.style.backgroundImage = `url("${avatarUrl(name)}")`;
    el.style.backgroundSize = "cover";
    el.style.backgroundPosition = "center";
    el.classList.add("has-img");
    return;
  }
  el.classList.remove("has-img");
  const h = hashHue(raw || "fairy");
  el.style.background = `linear-gradient(135deg, hsl(${h} 85% 62%), hsl(${(h + 40) % 360} 78% 42%))`;
  el.style.color = "#04101f";
  el.textContent = initial || raw.slice(0, 1) || "F";
}

/* ---------------- 显示名（跟随音色） ---------------- */
let displayName = "Fairy Ⅲ";
let currentVoiceName = "ref";
let currentHasAvatar = false;

/** 从音色条目推导显示名：星铁-希儿 → 希儿，绝区零-安比 → 安比，model:atri → Atri */
function voiceDisplayName(v) {
  if (!v || v.name === "ref") return "Fairy Ⅲ";
  let raw = String(v.label || v.name).replace(/^model:/, "");
  for (const prefix of ["星铁-", "绝区零-", "sapi-"]) {
    if (raw.startsWith(prefix)) {
      raw = raw.slice(prefix.length);
      break;
    }
  }
  if (!raw) return "Fairy Ⅲ";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** 把名字同步到侧栏 / 聊天头 / 通话页 / 窗口标题 / 头像字母 */
function applyDisplayName(name) {
  if (!name || name === displayName) return;
  displayName = name;
  const set = (sel, text) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = text;
  };
  set("#brand-name", name.toUpperCase());
  set("#chat-name", name);
  set("#thread-name", name);
  set("#call-name", name);
  document.title = name + " · H.D.D";
  // 侧栏会话头像 + 输入框占位符也跟着换
  paintAvatar(document.getElementById("thread-avatar"), currentVoiceName, currentHasAvatar, name.slice(0, 1));
  if (inputEl) inputEl.placeholder = `向 ${name} 发送信息…（Enter 发送 / 按住右下麦克风说话）`;

  const greetEl = document.getElementById("greet");
  if (greetEl) greetEl.textContent = name + " 已就绪 · 全部推理在本机完成";
  // 已经渲染出来的机器人头像字母也跟着换
  document.querySelectorAll(".msg.bot .avatar").forEach((a) => paintAvatar(a, currentVoiceName, currentHasAvatar, name.slice(0, 1)));
  // 人设里的自称也要跟着换（换完立刻预热，避免首条消息等 prompt 预填）
  if (window.fairyCall?.persona) {
    window.fairyCall
      .persona(name)
      .then((text) => text && send({ t: "persona", text }))
      .catch(() => {});
  }
}

/* ---------------- 信息模式 ---------------- */
function addMsg(role, text) {
  const el = document.createElement("div");
  el.className = "msg " + (role === "user" ? "user" : "bot");
  el.innerHTML = `<div class="avatar">${role === "user" ? "我" : ""}</div><div class="bubble"><span class="txt"></span></div>`;
  if (role !== "user") paintAvatar(el.querySelector(".avatar"), currentVoiceName, currentHasAvatar, displayName.slice(0, 1));
  el.querySelector(".txt").textContent = text || "";
  logEl.appendChild(el);
  logEl.scrollTop = logEl.scrollHeight;
  return el.querySelector(".bubble");
}
function setBubbleText(bubble, text) {
  const t = bubble?.querySelector(".txt");
  if (t) t.textContent = text;
  else if (bubble) bubble.textContent = text;
}
function addSys(text) {
  const el = document.createElement("div");
  el.className = "sys";
  el.textContent = text;
  logEl.appendChild(el);
  logEl.scrollTop = logEl.scrollHeight;
  return el;
}
function meta(bubble, text) {
  const m = document.createElement("span");
  m.className = "meta";
  m.textContent = text;
  bubble.appendChild(m);
}

/** 播放一段音频，同时把这段文字按播放进度逐字写出（带时间兜底） */
function playSegment(seg, onProgress) {
  return new Promise((resolve) => {
    try {
      currentAudio?.pause();
    } catch {}
    const audio = new Audio("data:audio/wav;base64," + seg.audio);
    currentAudio = audio;

    const rate = 12; // 每秒大约 12 个字（兜底用）
    const expectSec = Math.max(0.8, seg.text.length / rate);
    const startedAt = performance.now();
    let raf = 0;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      onProgress(seg.text);
      resolve();
    };

    const tick = () => {
      if (done) return;
      const real = audio.duration;
      const byAudio = Number.isFinite(real) && real > 0 ? audio.currentTime / real : 0;
      const byClock = (performance.now() - startedAt) / 1000 / expectSec;
      const pct = Math.min(1, Math.max(byAudio, byClock * 0.98));
      onProgress(seg.text.slice(0, Math.floor(pct * seg.text.length)));
      raf = requestAnimationFrame(tick);
    };

    audio.addEventListener("loadedmetadata", () => {
      cancelAnimationFrame(raf);
      tick();
    });
    audio.addEventListener("ended", finish);
    audio.addEventListener("error", finish);
    audio.play().then(
      () => {
        if (!raf) tick();
      },
      () => {
        // 自动播放被拦：退化成纯文本节奏显示
        tick();
      },
    );
    // 硬兜底：超过预期时长 1.6 倍还没结束就收尾
    setTimeout(finish, expectSec * 1600 + 800);
  });
}

/* ---------------- 一轮「发消息 → 出字 → 出声音」 ---------------- */
async function converse(text, { bubble, subMe, onState } = {}) {
  const sid = ++sidCounter;
  const token = ++converseToken;
  // 清掉遗留光标（上一轮可能已被打断，没机会走 finish）
  document.querySelectorAll(".bubble.typing").forEach((b) => b.classList.remove("typing"));
  try {
    currentAudio?.pause();
  } catch {}
  currentAudio = null;

  const queue = [];
  let playing = false;
  let shown = "";
  let replyText = "";
  let finished = false;

  const target = (partial) => {
    if (bubble) setBubbleText(bubble, partial);
    if (subMe) subMe.textContent = partial;
  };

  /** 收尾：清 typing、必要时补全文字，绝不留空壳 */
  const finish = (fallback) => {
    if (finished) return;
    finished = true;
    stopWaitTick?.();
    bubble?.classList.remove("typing");
    const cur = bubble?.querySelector(".txt")?.textContent || "";
    if (!cur) setBubbleText(bubble, fallback || replyText || "（已取消）");
    onState?.("done");
  };

  const drain = async () => {
    if (playing) return;
    playing = true;
    while (queue.length) {
      if (token !== converseToken) {
        queue.length = 0;
        break;
      }
      const seg = queue.shift();
      stopWaitTick();
      hint("正在朗读…（剩余部分边念边合成）");
      await playSegment(seg, (p) => target(shown + p));
      shown += seg.text;
      target(shown);
    }
    playing = false;
    if (token !== converseToken) {
      finish(replyText || "（已打断）");
      return;
    }
    if (sid === sidCounter) onState?.("done");
  };

  let waitTick = 0;
  const startWaitTick = () => {
    const t0 = Date.now();
    clearInterval(waitTick);
    waitTick = setInterval(() => {
      if (finished) return clearInterval(waitTick);
      hint("正在合成语音… " + ((Date.now() - t0) / 1000).toFixed(1) + "s（第一句好了就开始逐字跟读）");
    }, 200);
  };
  const stopWaitTick = () => {
    clearInterval(waitTick);
    waitTick = 0;
  };

  let settled = false;
  const watchdog = setTimeout(() => {
    if (settled || sid !== sidCounter) return;
    settled = true;
    off();
    finish("（引擎没有响应，请重试）");
    hint("超时：引擎没有响应");
  }, 45000);

  const off = onMessage((msg) => {
    if (msg.sid !== sid) return;

    if (msg.t === "segment") {
      if (token !== converseToken) return;
      queue.push(msg);
      if (!playing) drain();
      return;
    }

    if (msg.t === "reply") {
      replyText = msg.text || "";
      if (bubble && msg.mode) {
        meta(bubble, `${msg.mode === "quality" ? "7B" : "3B"} · 首字 ${msg.firstTokenMs}ms · ${(msg.ms / 1000).toFixed(1)}s`);
      }
      // 这里**不预填**文字：等第一句语音到达后从 0 开始逐字，避免"先整段再重播"
      if (!queue.length) startWaitTick();
      return;
    }

    if (msg.t === "done") {
      settled = true;
      clearTimeout(watchdog);
      off();
      if (token !== converseToken) return finish(replyText || "（已打断）");
      const wait = setInterval(() => {
        if (playing || queue.length) return;
        clearInterval(wait);
        finish(replyText);
      }, 120);
      setTimeout(() => {
        clearInterval(wait);
        finish(replyText);
      }, 120000);
      return;
    }

    if (msg.t === "tts_error" || msg.t === "error") {
      toast("引擎：" + (msg.error || "出错"), true);
      settled = true;
      clearTimeout(watchdog);
      finish("（出错：" + (msg.error || "未知") + "）");
      off();
    }
  });

  send({ t: "chat", text, speak: true, sid });
  return { sid, queue };
}

function sendInfoMode(rawText) {
  const raw = rawText ?? inputEl.value;
  const text = meaningfulText(raw);
  inputEl.value = "";
  if (!text) {
    hint(raw ? "没听清，再说一次？" : "");
    return;
  }
  addMsg("user", text);
  const bubble = addMsg("bot", "");
  bubble.classList.add("typing");
  hint("Fairy 正在思考…");
  converse(text, {
    bubble,
    onState: (st) => {
      if (st === "done") {
        bubble.classList.remove("typing");
        hint("");
      }
    },
  });
}

/* ---------------- 音色库 ---------------- */
function renderVoices(list) {
  voicesCache = list;
  const box = $("#vlist");
  if (!box) return;
  const kw = ($("#vfilter").value || "").trim().toLowerCase();
  const shown = kw ? list.filter((v) => ((v.label || v.name) + " " + (v.version || "")).toLowerCase().includes(kw)) : list;
  box.innerHTML = "";
  const active = list.find((v) => v.active);
  if (active) {
    setStatus("voice", String(active.label || active.name).replace(/^model:/, ""));
    currentVoiceName = active.name;
    currentHasAvatar = !!active.hasAvatar;
    applyDisplayName(voiceDisplayName(active));
    // 顶栏 + 通话页 + 已渲染气泡的头像一起重绘
    const top = document.querySelector(".chat-head .eye");
    if (top) top.style.display = "none"; // 顶栏保留眼徽（品牌），头像在消息里
    document.querySelectorAll(".msg.bot .avatar").forEach((a) => paintAvatar(a, currentVoiceName, currentHasAvatar, displayName.slice(0, 1)));
    const halo = document.querySelector("#halo");
    if (halo) {
      let img = halo.querySelector("img.halo-img");
      if (currentHasAvatar) {
        if (!img) {
          img = document.createElement("img");
          img.className = "halo-img";
          img.alt = "";
          halo.appendChild(img);
        }
        img.src = avatarUrl(currentVoiceName);
      } else if (img) img.remove();
    }
  }
  if (!shown.length) {
    box.innerHTML = '<div class="vmeta" style="padding:8px">没有匹配的音色</div>';
    return;
  }
  for (const v of shown) {
    const row = document.createElement("div");
    row.className = "vrow" + (v.active ? " on" : "");
    row.innerHTML =
      `<span class="vavatar"></span><span class="vname">${v.label || v.name} ` +
      (v.active ? '<span class="badge">使用中</span>' : "") +
      (v.kind === "model" ? `<span class="badge model">模型${v.version ? "·" + v.version : ""}</span>` : "") +
      `</span><span class="vmeta">${v.mb}MB</span>`;
    row.addEventListener("click", async () => {
      if (v.active) return;
      const w = $("#vwait");
      w.classList.remove("hidden");
      const t0 = Date.now();
      const timer = setInterval(() => {
        $("#vwait-text").textContent = `正在切换到「${v.label || v.name}」… ${((Date.now() - t0) / 1000).toFixed(1)}s`;
      }, 200);
      const off = onMessage((m) => {
        if (m.t !== "activated") return;
        off();
        clearInterval(timer);
        w.classList.add("hidden");
        $("#vmodal").classList.add("hidden");
      });
      send({ t: "activate", name: v.name });
    });
    paintAvatar(row.querySelector(".vavatar"), v.name, !!v.hasAvatar, voiceDisplayName(v).slice(0, 1));
    box.appendChild(row);
  }
}

/* ---------------- 通话模式 ---------------- */
const callState = {
  active: false,
  phase: "idle",
  startAt: 0,
  timer: 0,
  stream: null,
  audioCtx: null,
  analyser: null,
  raf: 0,
  recorder: null,
  chunks: [],
  speaking: false,
  silenceSince: 0,
  loudSince: 0,
  threshold: 0.022,
  muted: false,
};

function setPhase(phase) {
  callState.phase = phase;
  const halo = $("#halo");
  if (halo) halo.className = "halo " + phase;
  const map = { listening: "在听你说…", thinking: "我在想…", speaking: "正在说话（可直接打断）", idle: "已接通" };
  const el = $("#call-state");
  if (el) el.textContent = map[phase] || phase;
}

async function enterCall(fromShot = false) {
  $("#info").classList.remove("active");
  $("#call").classList.add("active");
  callState.active = true;
  callState.startAt = Date.now();
  clearInterval(callState.timer);
  callState.timer = setInterval(() => {
    const el = $("#call-timer");
    if (el) el.textContent = fmtTimer(Date.now() - callState.startAt);
  }, 500);
  setPhase("listening");
  if (fromShot) return;
  try {
    callState.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    callState.audioCtx = new AudioContext();
    const src = callState.audioCtx.createMediaStreamSource(callState.stream);
    callState.analyser = callState.audioCtx.createAnalyser();
    callState.analyser.fftSize = 1024;
    src.connect(callState.analyser);
    startVadLoop();
    toast("通话已接通，直接说话即可");
  } catch (e) {
    toast("麦克风不可用：" + (e.message || e), true);
    setPhase("idle");
  }
}

function exitCall() {
  callState.active = false;
  clearInterval(callState.timer);
  cancelAnimationFrame(callState.raf);
  try {
    if (callState.recorder?.state === "recording") callState.recorder.stop();
  } catch {}
  try {
    callState.stream?.getTracks().forEach((t) => t.stop());
  } catch {}
  try {
    callState.audioCtx?.close();
  } catch {}
  try {
    currentAudio?.pause();
  } catch {}
  send({ t: "stop" });
  const dur = Date.now() - callState.startAt;
  $("#call").classList.remove("active");
  $("#info").classList.add("active");
  const you = $("#sub-you");
  const me = $("#sub-me");
  if (you) you.textContent = "";
  if (me) me.textContent = "";
  addSys(`通话结束 · 时长 ${fmtTimer(dur)}`);
}

function rms() {
  if (!callState.analyser) return 0;
  const buf = new Uint8Array(callState.analyser.fftSize);
  callState.analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

function drawWave() {
  const c = $("#wave");
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || 900;
  const h = c.clientHeight || 96;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const g = c.getContext("2d");
  const buf = new Uint8Array(callState.analyser ? callState.analyser.fftSize : 512);
  if (callState.analyser) callState.analyser.getByteTimeDomainData(buf);
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = callState.phase === "listening" ? "#22c55e" : callState.phase === "speaking" ? "#7dd3fc" : "#facc15";
  g.lineWidth = 2 * dpr;
  g.beginPath();
  const step = Math.max(1, Math.floor(buf.length / c.width));
  for (let x = 0; x < c.width; x++) {
    const v = (buf[x * step] - 128) / 128;
    const y = c.height / 2 + v * (c.height / 2) * 0.9;
    x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
}

function startVadLoop() {
  const loop = () => {
    if (!callState.active) return;
    drawWave();
    const level = rms();
    // 她说话时抬高阈值，压掉扬声器回声（半双工打断）
    const thr = Math.max(callState.speaking ? 0.055 : callState.threshold, callState.threshold);

    if (callState.phase === "speaking") {
      if (level > thr * 2.2) {
        if (!callState.loudSince) callState.loudSince = Date.now();
        else if (Date.now() - callState.loudSince > 350) {
          callState.loudSince = 0;
          bargeIn();
        }
      } else callState.loudSince = 0;
    }

    if (callState.phase === "listening" && !callState.muted) {
      if (level > thr) {
        if (!callState.recorder) startUtterance();
        callState.silenceSince = 0;
      } else if (callState.recorder) {
        if (!callState.silenceSince) callState.silenceSince = Date.now();
        else if (Date.now() - callState.silenceSince > 700) endUtterance();
      }
    }
    callState.raf = requestAnimationFrame(loop);
  };
  callState.raf = requestAnimationFrame(loop);
}

function startUtterance() {
  callState.silenceSince = 0;
  callState.chunks = [];
  try {
    callState.recorder = new MediaRecorder(callState.stream, { mimeType: "audio/webm" });
  } catch {
    return;
  }
  callState.recorder.ondataavailable = (e) => e.data.size && callState.chunks.push(e.data);
  callState.recorder.onstop = () => {
    const blob = new Blob(callState.chunks, { type: "audio/webm" });
    callState.recorder = null;
    if (blob.size < 2500) return;
    blob.arrayBuffer().then((buf) => {
      let bin = "";
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      setPhase("thinking");
      send({ t: "asr", audio: btoa(bin) });
    });
  };
  callState.recorder.start();
}

function endUtterance() {
  try {
    callState.recorder?.stop();
  } catch {}
  callState.recorder = null;
  callState.silenceSince = 0;
}

function bargeIn() {
  send({ t: "stop" });
  try {
    currentAudio?.pause();
  } catch {}
  callState.speaking = false;
  const me = $("#sub-me");
  if (me) me.textContent = "";
  setPhase("listening");
  toast("已打断");
}

function handleAsr(msg) {
  const text = meaningfulText(msg?.text);
  const you = $("#sub-you");
  if (!text) {
    setPhase("listening");
    toast(msg?.error ? "听写失败：" + msg.error : "没听清，再说一次？", true);
    return;
  }
  if (you) you.textContent = text;
  callState.speaking = true;
  setPhase("speaking");
  converse(text, {
    subMe: $("#sub-me"),
    onState: (st) => {
      if (st !== "done") return;
      callState.speaking = false;
      if (callState.active) setPhase("listening");
    },
  });
}

/* ---------------- 初始化 ---------------- */
function init() {
  connect();

  onMessage((msg) => {
    if (msg.t === "asr") {
      if (callState.active) handleAsr(msg);
      else {
        const text = meaningfulText(msg.text);
        if (!text) {
          hint(msg.error ? "听写失败：" + msg.error : "没听清，再说一次？");
          return;
        }
        hint("");
        addSys("🎤 " + text);
        sendInfoMode(text);
      }
    }
  });

  $("#composer").addEventListener("submit", (e) => {
    e.preventDefault();
    sendInfoMode();
  });
  $("#btn-clear").addEventListener("click", () => {
    logEl.innerHTML = "";
    addSys("会话已清空");
  });
  $("#btn-voices").addEventListener("click", () => {
    $("#vmodal").classList.remove("hidden");
    renderVoices(voicesCache);
  });
  $("#v-close").addEventListener("click", () => $("#vmodal").classList.add("hidden"));
  $("#vfilter").addEventListener("input", () => renderVoices(voicesCache));

  $("#btn-call").addEventListener("click", () => enterCall(false));
  $("#btn-call-entry").addEventListener("click", () => enterCall(false));
  $("#btn-hangup").addEventListener("click", exitCall);
  $("#btn-mute").addEventListener("click", () => {
    callState.muted = !callState.muted;
    $("#btn-mute").classList.toggle("off", callState.muted);
    toast(callState.muted ? "已静音" : "已取消静音");
  });
  $("#btn-speaker").addEventListener("click", () => {
    toast("音量已最大");
    if (currentAudio) currentAudio.volume = 1;
  });

  // 信息模式：按住说话
  let rec = null;
  let chunks = [];
  const startRec = async () => {
    if (rec) return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec = new MediaRecorder(s, { mimeType: "audio/webm" });
      chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        s.getTracks().forEach((t) => t.stop());
        rec = null;
        const blob = new Blob(chunks, { type: "audio/webm" });
        if (blob.size < 2000) {
          hint("录音太短");
          return;
        }
        hint("听写中…");
        const buf = await blob.arrayBuffer();
        let bin = "";
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        send({ t: "asr", audio: btoa(bin) });
      };
      rec.start();
      $("#mic").classList.add("rec");
      hint("录音中…松开结束");
    } catch (e) {
      toast("麦克风不可用：" + (e.message || e), true);
    }
  };
  const stopRec = () => {
    $("#mic").classList.remove("rec");
    try {
      rec?.stop();
    } catch {}
  };
  $("#mic").addEventListener("mousedown", startRec);
  $("#mic").addEventListener("mouseup", stopRec);
  $("#mic").addEventListener("mouseleave", stopRec);

  inputEl.focus();
  applyDisplayName(displayName);
  paintAvatar(document.getElementById("thread-avatar"), "ref", false, "F");
  const greet = addSys(displayName + " 已就绪 · 全部推理在本机完成");
  if (greet) {
    greet.id = "greet";
    document.getElementById("greet")?.setAttribute("data-role", "greet");
  }

  // 测试钩子
  window.__fairyEnterCall = (shot) => enterCall(!!shot);
  window.__fairySimulateSpeech = (text) => handleAsr({ text });
}

init();
