import fs from "node:fs";

// 量一下侧栏按钮的几何，定位「歪了」
const JS = `
(() => {
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      sel,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      display: cs.display,
      justify: cs.justifyContent,
      align: cs.alignItems,
      padding: cs.padding,
      gap: cs.gap,
    };
  };
  const out = {
    rail: pick("#rail"),
    actions: pick(".rail-actions"),
    voices: pick("#btn-voices"),
    call: pick("#btn-call"),
    ico: pick("#btn-call .ico"),
    foot: pick(".foot"),
  };
  // 按钮内容是否居中：比较图标左边缘到按钮左边缘 与 文本右边缘到按钮右边缘
  const btn = document.querySelector("#btn-call");
  if (btn) {
    const br = btn.getBoundingClientRect();
    const kids = [...btn.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
    const spans = kids.map((n) => {
      const r = (n.nodeType === 1 ? n : btn).getBoundingClientRect();
      return [Math.round(r.left - br.left), Math.round(br.right - r.right)];
    });
    out.btnCallInsets = spans;
    out.btnCallText = btn.textContent.trim();
  }
  return JSON.stringify(out, null, 1);
})()
`;

fs.writeFileSync(process.argv[2] || "logs/geom.js", JS);
console.log("写入几何探针");
