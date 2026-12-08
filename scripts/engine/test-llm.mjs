// 冒烟测试：本地 LLM（node-llama-cpp + CUDA）
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getLlama, LlamaChatSession } from "node-llama-cpp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const modelFile = process.argv[2] || "models/llm/qwen2.5-3b-instruct-q4_k_m.gguf";
const gpuLayers = process.argv[3] === "auto" ? "auto" : Number(process.argv[3] ?? 99);

const t0 = Date.now();
const llama = await getLlama({ gpu: process.env.FAIRY_GPU || "auto" });
console.log("[llm] backend:", await llama.getVramState().then((v) => `cuda ok, total ${(v.total / 1024 ** 3).toFixed(1)}GB`).catch(() => "n/a"));

const model = await llama.loadModel({
  modelPath: path.resolve(root, modelFile),
  gpuLayers,
});
const context = await model.createContext({ contextSize: 4096 });
const session = new LlamaChatSession({
  contextSequence: context.getSequence(),
  systemPrompt: "你是 Fairy，一个完全离线运行的本地智能助手。回答简洁、中文优先。",
});
console.log(`[llm] loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s  layers=${model.gpuLayers ?? gpuLayers}/${model.fileInsights?.totalLayers ?? "?"}`);

const t1 = Date.now();
let first = 0, n = 0;
const ans = await session.prompt("用一句话介绍你自己，并说出你的名字。", {
  maxTokens: 160,
  temperature: 0.7,
  onTextChunk(chunk) {
    if (!first) first = Date.now() - t1;
    n += chunk.length;
    process.stdout.write(chunk);
  },
});
const total = (Date.now() - t1) / 1000;
console.log(`\n[llm] first-token ${first}ms | ${total.toFixed(2)}s | ~${(n / total).toFixed(1)} tok/s`);
await context.dispose();
await model.dispose();
await llama.dispose();
