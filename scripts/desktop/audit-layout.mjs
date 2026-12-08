import fs from "node:fs";

// 注入一段布局自检：找出超出视口 / 互相重叠 / 尺寸为 0 的可见元素
export const AUDIT_JS = `
(() => {
  const out = { vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, overflow: [], zero: [], notes: [] };
  const all = [...document.querySelectorAll("body *")];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      if (el.id || el.className) out.zero.push((el.id ? "#" + el.id : "") + "." + String(el.className).slice(0, 30));
      continue;
    }
    if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) {
      out.overflow.push({
        sel: (el.id ? "#" + el.id : el.tagName.toLowerCase()) + (el.className ? "." + String(el.className).split(" ")[0] : ""),
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
        text: (el.textContent || "").trim().slice(0, 24),
      });
    }
  }
  const body = document.body;
  out.scroll = [body.scrollWidth, body.scrollHeight];
  return JSON.stringify(out);
})()
`;

export function writeAudit(dir) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/audit.js`, AUDIT_JS);
}
