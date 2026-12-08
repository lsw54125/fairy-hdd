// 探针：切到某个音色后，检查各处显示名是否同步
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const snap = () => ({
    brand: document.querySelector("#brand-name")?.textContent,
    chat: document.querySelector("#chat-name")?.textContent,
    thread: document.querySelector("#thread-name")?.textContent,
    call: document.querySelector("#call-name")?.textContent,
    title: document.title,
    status: document.querySelector("#st-voice")?.textContent,
    avatar: [...document.querySelectorAll(".msg.bot .avatar")].map((a) => a.textContent).join(""),
  });

  const before = snap();

  // 打开音色库，找一个「星铁-」开头的音色点下去
  document.querySelector("#btn-voices").click();
  await sleep(800);
  const rows = [...document.querySelectorAll("#vlist .vrow")];
  const target = rows.find((r) => r.textContent.includes("星铁-") && !r.classList.contains("on"));
  const targetName = target ? target.querySelector(".vname").textContent.trim() : "(没找到)";
  target?.click();
  await sleep(6000);

  const after = snap();
  return JSON.stringify({ targetName, before, after }, null, 1);
})();
