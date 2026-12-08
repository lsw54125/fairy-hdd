/**
 * 首次运行/安装后的资源自检：检查 Python 运行时、模型、引擎源码、音色库是否齐全。
 * 用法： node scripts/check-models.mjs [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const need = [
  { key: "python", label: "Python 3.11 运行时", path: "runtime/python311/python.exe", size: "≈50MB", hint: "安装包自带；若从源码跑请执行 scripts/setup-resources.ps1" },
  { key: "llm", label: "语言模型 Qwen2.5-3B", path: "models/llm/qwen2.5-3b-instruct-q4_k_m.gguf", size: "≈1.9GB", hint: "从 ModelScope 下载（setup-resources.ps1）" },
  { key: "asr", label: "SenseVoice 听写模型", path: "models/asr/sensevoice/model.int8.onnx", size: "≈228MB", hint: "从 hf-mirror 下载" },
  { key: "ttsBase", label: "GPT-SoVITS 底模", path: "models/tts/gpt-sovits/gsv-v2final-pretrained/s2G2333k.pth", size: "≈1.2GB", hint: "含 bert/hubert/sv 权重" },
  { key: "ttsEngine", label: "GPT-SoVITS 源码", path: "engines/GPT-SoVITS/GPT_SoVITS/TTS_infer_pack/TTS.py", size: "≈14MB", hint: "jsDelivr 逐文件拉取" },
  { key: "voices", label: "音色库", dir: "voices", size: "≈8MB", hint: "克隆音色（星铁/绝区零角色音色可选）" },
];

const results = need.map((n) => {
  const p = path.join(ROOT, n.path || n.dir);
  let ok = false;
  let extra = "";
  try {
    if (n.dir) {
      ok = fs.existsSync(p) && fs.readdirSync(p).some((f) => f.endsWith(".wav"));
      extra = ok ? `${fs.readdirSync(p).filter((f) => f.endsWith(".wav")).length} 个音色` : "";
    } else {
      ok = fs.existsSync(p) && fs.statSync(p).size > 1024;
      extra = ok ? `${(fs.statSync(p).size / 1048576).toFixed(1)}MB` : "";
    }
  } catch {
    ok = false;
  }
  return { ...n, ok, extra };
});

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ ok: results.every((r) => r.ok), results }, null, 2));
} else {
  console.log("\n  Fairy Ⅲ · H.D.D 资源自检\n");
  for (const r of results) {
    console.log(`  ${r.ok ? "✓" : "✗"} ${r.label.padEnd(22)} ${r.ok ? r.extra : `缺失（${r.size}）→ ${r.hint}`}`);
  }
  const missing = results.filter((r) => !r.ok);
  console.log(missing.length ? `\n  还缺 ${missing.length} 项，执行： npm run setup\n` : "\n  全部就绪 ✅  启动： npm run engine  +  npm start\n");
  process.exitCode = missing.length ? 1 : 0;
}
