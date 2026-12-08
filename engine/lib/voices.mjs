import { dialog } from "electron";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { TMP, abs, logTo, saveState, state } from "./config.mjs";

const run = promisify(execFile);
const FFMPEG = process.env.FAIRY_FFMPEG || "ffmpeg";
const VOICES_DIR = () => abs("voices");

/** 文件名安全化（音色名既是显示名也是文件名） */
const safeName = (n) =>
  String(n || "")
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .trim()
    .slice(0, 40) || "voice";

const MODELS_DIR = () => abs("models/voices");

/** Ԥѵ��ģ����ɫ������ fine-tuned s1+s2�� */
function listModelVoices() {
  const dir = MODELS_DIR();
  if (!fs.existsSync(dir)) return [];
  const active = state.activeVoice || "";
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const base = path.join(dir, d.name);
      const s1 = path.join(base, "s1.ckpt");
      const s2 = path.join(base, "s2.pth");
      if (!fs.existsSync(s1) || !fs.existsSync(s2)) return null;
      const ref = path.join(base, "ref.wav");
      const txt = path.join(base, "ref.txt");
      let meta = {};
      try {
        meta = JSON.parse(fs.readFileSync(path.join(base, "meta.json"), "utf8"));
      } catch {}
      const mb = +((fs.statSync(s1).size + fs.statSync(s2).size) / 1048576).toFixed(0);
      return {
        name: "model:" + d.name,
        label: d.name,
        kind: "model",
        active: "model:" + d.name === active,
        prompt: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "",
        hasRef: fs.existsSync(ref),
        version: meta.version || "",
        note: meta.note || "",
        mb,
      };
    })
    .filter(Boolean);
}

function listVoices() {
  const dir = VOICES_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const active = state.activeVoice || "ref";
  const clones = fs
    .readdirSync(dir)
    .filter((f) => /\.(wav|mp3|flac|m4a|ogg)$/i.test(f))
    .map((f) => {
      const name = f.replace(/\.[^.]+$/, "");
      const txt = path.join(dir, name + ".txt");
      return {
        name,
        label: name,
        kind: "clone",
        file: f,
        active: name === active,
        prompt: fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : "",
        mb: +(fs.statSync(path.join(dir, f)).size / 1048576).toFixed(2),
      };
    });
  const models = listModelVoices();
  return [...clones, ...models].sort(
    (a, b) => (a.active ? -1 : b.active ? 1 : (a.kind === b.kind ? a.label.localeCompare(b.label) : a.kind === "clone" ? -1 : 1)),
  );
}

/** 任意音频 → 32k 单声道 wav，进音色库 */
async function importVoice(srcFile, name, promptText) {
  const n = safeName(name);
  const dst = path.join(VOICES_DIR(), n + ".wav");
  await run(FFMPEG, ["-y", "-i", srcFile, "-ac", "1", "-ar", "32000", dst], { maxBuffer: 1 << 26 });
  if (promptText != null) fs.writeFileSync(path.join(VOICES_DIR(), n + ".txt"), promptText, "utf8");
  return { name: n, file: dst };
}

/**
 * 注册音色库相关 IPC。
 * @param {import("electron").IpcMain} ipcMain
 * @param {{tts: any, getWindow: () => import("electron").BrowserWindow|null}} ctx
 */
export function registerVoices(ipcMain, ctx) {
  const { tts, getWindow } = ctx;

  /** 用系统 SAPI 现场合成一段参考音（无麦克风也能换音色） */
  async function makeSapiVoice(voiceName) {
    const isZh = !/Zira|David|Mark|Hazel|George|Guy/i.test(voiceName);
    const text = isZh
      ? "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。"
      : "Hi, this is your local assistant speaking. This sample is used as a reference voice.";
    const n = "sapi-" + voiceName.replace(/^Microsoft\s+/, "").replace(/\s+Desktop$/i, "").replace(/\s+/g, "");
    const r = await tts.sapi(text, voiceName, path.join(TMP, safeName(n) + ".wav"));
    return importVoice(r.file || r, safeName(n), text);
  }

  ipcMain.handle("voices:list", async () => listVoices());

  ipcMain.handle("voices:sapi-presets", async () => {
    const ps = `Add-Type -AssemblyName System.Speech
(New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | ForEach-Object { $_.VoiceInfo | Select-Object Name,Gender,Culture | ConvertTo-Json -Compress }`;
    try {
      const { stdout } = await run("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { maxBuffer: 1 << 22 });
      return stdout
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => {
          try {
            const j = JSON.parse(l);
            return { name: j.Name, gender: j.Gender, culture: j.Culture?.Name || "" };
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  });

  ipcMain.handle("voices:activate", async (_e, name) => {
    const raw = String(name || "");
    if (raw.startsWith("model:")) {
      const m = raw.slice(6);
      const base = path.join(MODELS_DIR(), m);
      if (!fs.existsSync(path.join(base, "s1.ckpt"))) throw new Error("ģ����ɫ�����ڣ�" + m);
      saveState({ activeVoice: raw });
      logTo("tts.log", "[tts] ����ģ����ɫ -> " + m);
      // Ԥ�ȣ���Ȩ���й�ȥ��Լ 3-6s����������һ�䲻�õ�
      let version = "";
      try {
        const r = await tts.preloadModel(path.join(base, "s1.ckpt"), path.join(base, "s2.pth"));
        version = r.version || "";
      } catch (e) {
        logTo("tts.log", "[tts] Ԥ��ģ��ʧ�ܣ�" + e.message);
      }
      return { active: raw, version, voices: listVoices() };
    }
    const n = safeName(raw);
    if (!fs.existsSync(path.join(VOICES_DIR(), n + ".wav"))) throw new Error("��ɫ�����ڣ�" + n);
    saveState({ activeVoice: n });
    logTo("tts.log", "[tts] ������ɫ -> " + n);
    try {
      await tts.preloadModel(null, null); // �лص�ģ
    } catch {}
    return { active: n, voices: listVoices() };
  });

  ipcMain.handle("pick:voice", async (_e, payload = {}) => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title: "选择参考音色（3-10 秒清晰的单人语音）",
      filters: [{ name: "音频", extensions: ["wav", "mp3", "flac", "m4a", "ogg"] }],
      properties: ["openFile"],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const src = r.filePaths[0];
    const base = path.basename(src).replace(/\.[^.]+$/, "");
    const out = await importVoice(src, payload.name || base, payload.prompt ?? "");
    return { ...out, voices: listVoices() };
  });

  ipcMain.handle("voices:make-preset", async (_e, voiceName) => {
    const out = await makeSapiVoice(voiceName);
    return { ...out, voices: listVoices() };
  });

  /** 麦克风录的 webm → 32k wav 入音色库 */
  ipcMain.handle("voices:record-save", async (_e, { buffer, name, prompt }) => {
    const stamp = Date.now();
    const webm = path.join(TMP, `vrec-${stamp}.webm`);
    fs.writeFileSync(webm, Buffer.from(buffer));
    const out = await importVoice(webm, name || `我的音色${stamp}`, prompt || "");
    try {
      fs.unlinkSync(webm);
    } catch {}
    return { ...out, voices: listVoices() };
  });

  ipcMain.handle("voices:rename", async (_e, { from, to, prompt }) => {
    const a = safeName(from);
    const b = safeName(to || from);
    const src = path.join(VOICES_DIR(), a + ".wav");
    if (!fs.existsSync(src)) throw new Error("音色不存在：" + a);
    fs.renameSync(src, path.join(VOICES_DIR(), b + ".wav"));
    if (fs.existsSync(path.join(VOICES_DIR(), a + ".txt"))) {
      fs.renameSync(path.join(VOICES_DIR(), a + ".txt"), path.join(VOICES_DIR(), b + ".txt"));
    }
    if (prompt != null) fs.writeFileSync(path.join(VOICES_DIR(), b + ".txt"), prompt, "utf8");
    if ((state.activeVoice || "ref") === a) saveState({ activeVoice: b });
    return listVoices();
  });

  ipcMain.handle("voices:delete", async (_e, name) => {
    const n = safeName(name);
    if (n === "ref") throw new Error("默认参考音色不能删除");
    for (const ext of [".wav", ".txt"]) {
      try {
        fs.unlinkSync(path.join(VOICES_DIR(), n + ext));
      } catch {}
    }
    if (state.activeVoice === n) saveState({ activeVoice: "" });
    return listVoices();
  });

  return { listVoices };
}
