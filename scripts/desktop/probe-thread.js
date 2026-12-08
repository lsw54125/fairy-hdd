(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const snap = () => ({
    brand: document.querySelector("#brand-name")?.textContent,
    chat: document.querySelector("#chat-name")?.textContent,
    threadName: document.querySelector("#thread-name")?.textContent,
    threadAvatar: document.querySelector("#thread-avatar")?.textContent,
    threadHasImg: document.querySelector("#thread-avatar")?.classList.contains("has-img"),
    placeholder: document.querySelector("#input")?.placeholder,
    title: document.title,
  });
  const before = snap();

  document.querySelector("#btn-voices").click();
  await sleep(900);
  const rows = [...document.querySelectorAll("#vlist .vrow")];
  const target = rows.find((r) => r.textContent.includes("星铁") && !r.classList.contains("on"));
  const picked = target?.querySelector(".vname")?.textContent?.trim() || null;
  target?.click();
  await sleep(5500);

  return JSON.stringify({ picked, before, after: snap() }, null, 1);
})();
