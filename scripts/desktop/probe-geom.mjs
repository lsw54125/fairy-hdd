/** 侧栏按钮几何探针：量出「歪了」的具体偏移 */
export const GEOM_JS = `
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
      gap: cs.gap,
      margin: cs.margin,
      padding: cs.padding,
      width: cs.width,
    };
  };
  const btn = document.querySelector("#btn-call");
  let insets = null;
  let text = null;
  let scroll = null;
  if (btn) {
    const br = btn.getBoundingClientRect();
    insets = [...btn.children].map((n) => {
      const r = n.getBoundingClientRect();
      return [n.tagName, Math.round(r.left - br.left), Math.round(br.right - r.right), Math.round(r.width), Math.round(r.height)];
    });
    text = btn.textContent.trim();
    scroll = [btn.scrollWidth, btn.clientWidth];
  }
  const rail = document.querySelector("#rail");
  return JSON.stringify(
    {
      rail: pick("#rail"),
      railScroll: rail ? [rail.scrollWidth, rail.clientWidth, rail.scrollHeight, rail.clientHeight] : null,
      actions: pick(".rail-actions"),
      voices: pick("#btn-voices"),
      call: pick("#btn-call"),
      ico: pick("#btn-call .ico"),
      foot: pick(".foot"),
      insets,
      btnScroll: scroll,
      text,
    },
    null,
    1,
  );
})()
`;
