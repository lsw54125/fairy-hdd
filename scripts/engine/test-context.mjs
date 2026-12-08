// 上下文记忆 + reset + 档位切换（文件为 UTF-8，避免命令行编码问题）
import { Llm } from "../../engine/lib/llm.mjs";

const llm = new Llm();
const t = async (n, f) => {
  const s = Date.now();
  try {
    const r = await f();
    console.log(`[OK  ] ${n} ${Date.now() - s}ms :: ${String(r).slice(0, 80)}`);
  } catch (e) {
    console.log(`[FAIL] ${n} ${Date.now() - s}ms :: ${e.message}`);
  }
};

await t("ask1 记住蓝色", async () => (await llm.ask("请记住：我最喜欢的颜色是蓝色。只回复“记住了”。", { maxTokens: 30 })).text);
await t("ask2 问颜色", async () => (await llm.ask("我最喜欢什么颜色？只回答颜色。", { maxTokens: 20 })).text);
await t("reset", async () => (llm.reset(), "cleared"));
await t("ask3 reset后", async () => (await llm.ask("我最喜欢什么颜色？不知道就说不知道。", { maxTokens: 30 })).text);
await t("switch 7B", async () => JSON.stringify(await llm.switchMode("quality")));
await t("ask4 7B", async () => (await llm.ask("用一句话介绍你自己。", { maxTokens: 60 })).text);
await t("switch 3B", async () => JSON.stringify(await llm.switchMode("fast")));
await t("ask5 3B", async () => (await llm.ask("说一句简短的话。", { maxTokens: 40 })).text);

await llm.dispose();
process.exit(0);
