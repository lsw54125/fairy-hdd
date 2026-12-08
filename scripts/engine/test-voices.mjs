// 音色库冒烟：生成系统音色参考样本 + 逐个切换试音
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, TMP, abs, saveState } from "../../engine/lib/config.mjs";
import { TtsClient } from "../../engine/lib/tts.mjs";

const run = promisify(execFile);
const tts = new TtsClient();
const dir = abs("voices");
fs.mkdirSync(dir, { recursive: true });

// 1) 列出系统音色
const ps = `Add-Type -AssemblyName System.Speech
(New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | ForEach-Object { $_.VoiceInfo | Select-Object Name,Gender,Culture | ConvertTo-Json -Compress }`;
const { stdout } = await run("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps]);
const installed = stdout
  .trim()
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => JSON.parse(l));
console.log(
  "[sapi]",
  installed.map((v) => `${v.Name}(${v.Gender}/${v.Culture.Name})`).join("  "),
);

// 2) 为每个系统音色生成参考样本
const made = [];
for (const v of installed) {
  const isZh = /zh/i.test(v.Culture.Name);
  const text = isZh
    ? "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。"
    : "Hi, this is your local assistant speaking. This sample is used as a reference voice.";
  const name = "sapi-" + v.Name.replace(/^Microsoft\s+/, "").replace(/\s+Desktop$/i, "").replace(/\s+/g, "");
  const tmp = path.join(TMP, name + ".wav");
  await tts.sapi(text, v.Name, tmp);
  const dst = path.join(dir, name + ".wav");
  await run(process.env.FAIRY_FFMPEG || "ffmpeg", ["-y", "-i", tmp, "-ac", "1", "-ar", "32000", dst]);
  fs.writeFileSync(path.join(dir, name + ".txt"), text, "utf8");
  const kb = Math.round(fs.statSync(dst).size / 1024);
  made.push(name);
  console.log("[make]", name.padEnd(18), kb + "KB");
}

// 3) 逐个激活 → 用同一句话试音（验证"换音色"确实换嗓）
const line = "换音色测试：现在说话的是哪一位？";
for (const name of made) {
  saveState({ activeVoice: name });
  tts.engine = "gpt-sovits";
  const r = await tts.speak(line);
  const size = fs.statSync(r.file).size;
  console.log("[speak]", name.padEnd(18), r.engine, `${r.ms}ms`, `${Math.round(size / 1024)}KB`);
}

saveState({ activeVoice: made[0] || "" });
console.log("[done] 激活音色 =", made[0], "| 目录:", dir);
