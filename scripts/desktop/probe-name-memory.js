// 探针：换音色后名字是否同步 + 对话上下文是否还在 + 清空后自称是否变
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const type = (t) =>
    new Promise((res) => {
      document.getElementById("input").value = t;
      document.getElementById("composer").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      res();
    });
  const lastBot = () => [...document.querySelectorAll(".msg.bot .txt")].pop()?.textContent || "";
  const name = () => document.querySelector("#chat-name")?.textContent;

  // 1) 先说一句，让她记住
  await type("我叫绳匠，记住这个名字。");
  await sleep(9000);
  const first = { name: name(), reply: lastBot() };

  // 2) 切音色
  document.querySelector("#btn-voices").click();
  await sleep(700);
  const rows = [...document.querySelectorAll("#vlist .vrow")];
  const target = rows.find((r) => r.textContent.includes("绝区零-") && !r.classList.contains("on"));
  const targetName = target?.querySelector(".vname")?.textContent?.trim();
  target?.click();
  await sleep(5000);
  const afterSwitch = { name: name(), title: document.title };

  // 3) 换音色后继续聊：上下文应该还在（她记得我的名字）
  await type("我刚才说我叫什么？");
  await sleep(9000);
  const memory = lastBot();

  return JSON.stringify({ first, targetName, afterSwitch, memory }, null, 1);
})();
