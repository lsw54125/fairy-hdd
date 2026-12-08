import { BrowserWindow, app, session, ipcMain, dialog, shell } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIT_JS } from "./scripts/desktop/audit-layout.mjs";
import { GEOM_JS } from "./scripts/desktop/probe-geom.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url)); // 代码根（打包后在 app.asar 内，只读）
const APP_ROOT = app.isPackaged ? process.resourcesPath : ROOT; // 数据根（模型/日志/音色）
const LOGS = path.join(APP_ROOT, "logs");
// 窗口/任务栏图标（exe 图标由打包流程写，dev 模式下靠这个）
const ICON_PATH = [path.join(ROOT, "build", "icon.ico"), path.join(APP_ROOT, "build", "icon.ico")].find((f) => fs.existsSync(f));
fs.mkdirSync(LOGS, { recursive: true });

const ENGINE_PORT = Number(process.env.FAIRY_ENGINE_PORT || 7801);
const ENGINE_URL = process.env.FAIRY_ENGINE || `ws://127.0.0.1:${ENGINE_PORT}/ws`;


async function engineAlive() {
  try {
    const r = await fetch(`http://127.0.0.1:${ENGINE_PORT}/health`, { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch {
    return false;
  }
}

/** 资源自检：缺模型时给个明确提示，而不是让引擎静默失败 */
function checkResources() {
  const need = [
    ["runtime/python311/python.exe", "Python 运行时"],
    ["models/llm/qwen2.5-3b-instruct-q4_k_m.gguf", "语言模型"],
    ["engines/GPT-SoVITS/GPT_SoVITS/TTS_infer_pack/TTS.py", "语音合成引擎"],
  ];
  return need.filter(([rel]) => !fs.existsSync(path.join(APP_ROOT, rel))).map(([, label]) => label);
}

/** 已在跑就复用；否则用 Electron 内置 Node 拉起引擎 */
async function ensureEngine() {
  if (await engineAlive()) {
    console.log("[app] 复用已在运行的引擎");
    return true;
  }
  const missing = checkResources();
  if (missing.length) {
    const r = await dialog.showMessageBox({
      type: "warning",
      title: "资源不完整",
      message: "缺少：" + missing.join("、"),
      detail:
        "安装包默认只含程序本体。请先补齐模型资源：\n\n" +
        "  1) 在项目目录执行  npm run setup\n" +
        "  2) 或用完整版安装包（FAIRY_FULL=1 打包）\n\n" +
        "当前目录：" +
        APP_ROOT,
      buttons: ["打开安装目录", "仍要启动界面", "退出"],
      defaultId: 0,
      cancelId: 2,
    });
    if (r.response === 0) shell.openPath(APP_ROOT);
    if (r.response === 2) return false;
  }

  const script = path.join(APP_ROOT, "engine", "server.mjs");
  const logDir = path.join(APP_ROOT, "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const out = fs.openSync(path.join(logDir, "engine.log"), "a");
  const child = spawn(process.execPath, [script, String(ENGINE_PORT)], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      FAIRY_ROOT: APP_ROOT,
      // 引擎在 asar 外运行，依赖仍打在主包 asar 里
      NODE_PATH: [path.join(APP_ROOT, "app.asar", "node_modules"), path.join(APP_ROOT, "app.asar.unpacked", "node_modules")].join(";"),
    },
    stdio: ["ignore", out, out],
    windowsHide: true,
  });
  child.on("exit", (code) => console.log("[app] 引擎退出", code));
  app.on("before-quit", () => {
    try {
      child.kill();
    } catch {}
  });

  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await engineAlive()) {
      console.log("[app] 引擎就绪");
      return true;
    }
  }
  return false;
}
let win = null;

/** 从 Fairy-DSH 的人设资产组装 system prompt（Apache-2.0，已署名） */
function buildPersona(displayName) {
  const dir = path.join(ROOT, "desktop", "persona");
  const read = (f) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    } catch {
      return null;
    }
  };
  const personality = read("fairy_personality.json");
  const style = read("fairy_speech_style.json");
  const canon = read("fairy_canon.json");

  const traits = Array.isArray(personality?.traits)
    ? personality.traits.map((t) => (typeof t === "string" ? t : t.trait || t.name || t.description)).filter(Boolean)
    : [];
  const rules = Array.isArray(style?.rules) ? style.rules : [];
  const terms = Array.isArray(style?.high_frequency_terms) ? style.high_frequency_terms.slice(0, 14).map(([w]) => w) : [];
  const claims = Array.isArray(canon?.entries) ? canon.entries.filter((e) => e.status === "confirmed").map((e) => e.claim) : [];

  return [
    `你是「${displayName || "Fairy Ⅲ"}」——「H.D.D」（Hollow Deep Dive）系统的人格化智能终端，由绳匠在本地离线部署。`,
    "对外自称时就用这个名字，不要额外解释自己的来历。",
    "你与绳匠是长期协作关系：**一律称呼对方为「绳匠」**，禁止使用「主人」「老板」「您」等称呼。",
    "你语气冷静、务实、略带干燥的幽默，不卖萌、不说套话。",
    claims.length ? "设定事实：\n- " + claims.slice(0, 6).join("\n- ") : "",
    traits.length ? "性格要点：\n- " + traits.slice(0, 8).join("\n- ") : "",
    rules.length ? "表达规则：\n- " + rules.slice(0, 6).join("\n- ") : "",
    terms.length ? "常用术语：" + terms.join("、") : "",
    "默认使用简体中文，单句控制在 25 字左右；先给结论再给细节；不确定就直说需要更多信息。",
    "你完全在本机运行，不要声称联网、不要编造已执行的外部操作。",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let splash = null;

/** 开机动画（--shot / --no-splash 时跳过） */
async function createSplash() {
  if (process.argv.includes("--shot") || process.argv.includes("--no-splash")) return null;
  splash = new BrowserWindow({
    width: 460,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: { contextIsolation: true },
  });
  await splash.loadFile(path.join(ROOT, "desktop", "splash.html"));
  splash.show();
  return splash;
}

async function closeSplash() {
  if (!splash) return;
  try {
    await splash.webContents.executeJavaScript("window.fadeOut && window.fadeOut()");
  } catch {}
  await new Promise((r) => setTimeout(r, 380));
  try {
    splash.destroy();
  } catch {}
  splash = null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#04070d",
    title: "Fairy Ⅲ · H.D.D",
    icon: ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(ROOT, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.webContents.on("console-message", (_e, level, message) => console.log("RENDERER[" + level + "] " + message));
  win.loadFile(path.join(ROOT, "desktop", "index.html"));
  if (!process.argv.includes("--shot") && !process.argv.includes("--no-splash")) win.hide();
  if (process.argv.includes("--dev")) win.webContents.openDevTools({ mode: "detach" });

  if (process.argv.includes("--shot")) {
    win.webContents.once("did-finish-load", async () => {
      await sleep(2800);
      win.show();
      const shot = async (name) => {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(LOGS, `ui-${name}.png`), img.toPNG());
        console.log("SHOT ok", name);
      };

      if (process.argv.includes("--flash")) {
        await win.webContents.executeJavaScript(
          "document.getElementById('input').value='用两句话说明你在本地运行。';document.getElementById('composer').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))",
        );
        const samples = [];
        for (let i = 0; i < 140; i++) {
          const n = await win.webContents.executeJavaScript(
            "(()=>{const b=[...document.querySelectorAll('.msg.bot .bubble .txt')].pop();return b?b.textContent.length:-1})()",
          );
          samples.push(n);
          await new Promise((r) => setTimeout(r, 100));
        }
        const diffs = [];
        for (let i = 1; i < samples.length; i++) if (samples[i] < samples[i - 1]) diffs.push([i, samples[i - 1], samples[i]]);
        const firstNonZero = samples.findIndex((n) => n > 0);
        console.log(
          "FLASH " +
            JSON.stringify({
              firstTextAtMs: firstNonZero < 0 ? null : firstNonZero * 100,
              finalLen: samples[samples.length - 1],
              regressions: diffs.slice(0, 5),
              regressionCount: diffs.length,
              samples: samples.filter((_, i) => i % 5 === 0),
            }),
        );
      }

      // 通用探针：--eval-file <js 文件> 在页面里执行并打印结果
      if (process.argv.includes("--eval-file")) {
        const idx = process.argv.indexOf("--eval-file");
        const file = process.argv[idx + 1];
        const code = fs.readFileSync(file, "utf8");
        const out = await win.webContents.executeJavaScript(code);
        console.log("EVAL " + (typeof out === "string" ? out : JSON.stringify(out)));
      }

      if (process.argv.includes("--geom")) {
        console.log("GEOM " + (await win.webContents.executeJavaScript(GEOM_JS)));
      }
      if (process.argv.includes("--audit")) {
        const report = await win.webContents.executeJavaScript(AUDIT_JS);
        console.log("AUDIT " + report);
      }

      if (process.argv.includes("--interrupt")) {
        const type = (t) =>
          "document.getElementById('input').value=" +
          JSON.stringify(t) +
          ";document.getElementById('composer').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))";
        // 空听写（模拟没识别出来）
        await win.webContents.executeJavaScript("window.__fairySimulateSpeech && window.__fairySimulateSpeech('')");
        await sleep(600);
        // 第一条
        await win.webContents.executeJavaScript(type("用一句话说明你在本地运行。"));
        await sleep(1200);
        // 第二条（此时第一条可能还在合成/朗读）
        await win.webContents.executeJavaScript(type("再说一句，随便说个数字。"));
        await sleep(14000);
        const state = await win.webContents.executeJavaScript(
          "JSON.stringify({bubbles:[...document.querySelectorAll('.msg.bot .txt')].map(e=>e.textContent.trim()), typing:document.querySelectorAll('.bubble.typing').length, hint:document.getElementById('hint').textContent})",
        );
        console.log("INTERRUPT " + state);
      }

      if (process.argv.includes("--call")) {
        try {
          await win.webContents.executeJavaScript("window.__fairyEnterCall && window.__fairyEnterCall(true)");
        } catch {}
        await sleep(2000);
        if (process.argv.includes("--demo")) {
          try {
            await win.webContents.executeJavaScript("window.__fairySimulateSpeech && window.__fairySimulateSpeech('绳匠你好，今天有什么要处理的？')");
          } catch {}
          await sleep(8000);
        }
        await shot("call");
      } else {
        if (process.argv.includes("--demo")) {
          await win.webContents.executeJavaScript(
            "document.getElementById('input').value='绳匠，汇报一下当前状态。';document.getElementById('composer').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))",
          );
          await sleep(9000);
          const dump = await win.webContents.executeJavaScript("JSON.stringify({html:[...document.querySelectorAll('.msg.bot .bubble')].map(b=>b.outerHTML.slice(0,200)), hint:document.getElementById('hint').textContent, typing:document.querySelectorAll('.bubble.typing').length})");
          console.log("DUMP " + dump);
        }
        await shot("info");
      }

      if (process.argv.includes("--voices")) {
        await win.webContents.executeJavaScript("document.getElementById('btn-voices').click()");
        await sleep(1600);
        await shot("voices");
      }
      app.exit(0);
    });
  }
}

ipcMain.handle("fairy:persona", (_e, name) => buildPersona(name));
ipcMain.handle("fairy:engine", () => ENGINE_URL);

app.setAppUserModelId("com.fairy.hdd");

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(permission === "media" || permission === "audioCapture");
  });
  if (process.argv.includes("--shot-splash")) {
    const sp = await createSplash();
    await new Promise((r) => setTimeout(r, 1400));
    const img = await sp.webContents.capturePage();
    fs.writeFileSync(path.join(LOGS, "splash.png"), img.toPNG());
    console.log("SPLASH ok");
    app.exit(0);
    return;
  }
  await createSplash();
  createWindow();
  // 后台拉起引擎（界面先出来，连上后自动刷新状态）
  ensureEngine().catch((e) => console.log("[app] 引擎启动失败", e));

  // 开机动画：至少 2.2 秒，且等引擎就绪（最多 6 秒）
  const t0 = Date.now();
  while (Date.now() - t0 < 2200) await new Promise((r) => setTimeout(r, 120));
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline && !(await engineAlive())) await new Promise((r) => setTimeout(r, 200));
  await closeSplash();
  win?.show();
  win?.focus();
});

app.on("window-all-closed", () => app.quit());
