import fs from "node:fs";
import path from "node:path";

// GitHub 锚点算法（与之前目录索引一致）
const slug = (s) =>
  s
    .replace(/[\uFE0F\u200D]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N}\p{M}\- ]/gu, "")
    .replace(/ /g, "-")
    .trim()
    .toLowerCase();

const files = [
  "README.md",
  "README.zh-CN.md",
  "README-desktop.md",
  "README-desktop.zh-CN.md",
  "ACKNOWLEDGEMENTS.md",
  "ACKNOWLEDGEMENTS.zh-CN.md",
  "NOTICE",
  "NOTICE.zh-CN.md",
  "LICENSE.zh-CN.md",
  "CONTRIBUTING.md",
  "CONTRIBUTING.zh-CN.md",
  "docs/IDEA.md",
  "docs/IDEA.zh-CN.md",
  "docs/install-log.md",
  "docs/install-log.zh-CN.md",
  "docs/hardware-profile.md",
  "docs/hardware-profile.zh-CN.md",
  "docs/LEARNING.md",
  "docs/LEARNING.zh-CN.md",
];

let fail = 0;
for (const f of files) {
  const raw = fs.readFileSync(f, "utf8");
  const lines = raw.split(/\r?\n/);

  // 1) BOM / 编码
  const bom = raw.charCodeAt(0) === 0xfeff;
  if (bom) (fail++, console.log(`❌ ${f} 有 BOM`));

  // 2) 内部锚点
  let fence = false;
  const seen = new Map();
  const anchors = new Set();
  const heads = [];
  lines.forEach((l) => {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) return;
    const m = /^#{1,4} (.+)$/.exec(l);
    if (!m) return;
    heads.push(m[1]);
    let s = slug(m[1]);
    if (seen.has(s)) seen.set(s, seen.get(s) + 1), (s += "-" + seen.get(s));
    else seen.set(s, 0);
    anchors.add(s);
  });
  const badAnchor = [...raw.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]).filter((a) => !anchors.has(a));

  // 3) 相对链接目标是否存在（相对于该文件所在目录）
  const badLink = [...raw.matchAll(/\]\(([^)#:][^)]*)\)/g)]
    .map((m) => m[1].split("#")[0])
    .filter((p) => p && !/^https?:/.test(p) && !fs.existsSync(path.resolve(path.dirname(f), p)));

  const tag = badAnchor.length || badLink.length ? "❌" : "✅";
  if (badAnchor.length || badLink.length) fail++;
  console.log(
    `${tag} ${f.padEnd(24)} 标题 ${String(heads.length).padStart(2)} | 锚点失效 ${badAnchor.length} | 链接失效 ${badLink.length}` +
      (badAnchor.length ? ` → ${[...new Set(badAnchor)].join(",")}` : "") +
      (badLink.length ? ` → ${[...new Set(badLink)].join(",")}` : ""),
  );
}

// 4) 目录索引条目数与标题数一致性
for (const f of files) {
  const lines = fs.readFileSync(f, "utf8").split(/\r?\n/);
  const s = lines.findIndex((l) => /^## (Document Index|Document index|文档索引)$/.test(l));
  if (s < 0) continue;
  let e = s + 1;
  while (e < lines.length && !/^## /.test(lines[e])) e++;
  const items = lines.slice(s, e).filter((l) => /^\s*- \[/.test(l)).length;
  console.log(`   ${f} 目录条目 ${items}`);
}

// 5) 双语切换链接互通
const pairs = [
  ["README.md", "README.zh-CN.md"],
  ["README-desktop.md", "README-desktop.zh-CN.md"],
  ["ACKNOWLEDGEMENTS.md", "ACKNOWLEDGEMENTS.zh-CN.md"],
  ["NOTICE", "NOTICE.zh-CN.md"],
  ["CONTRIBUTING.md", "CONTRIBUTING.zh-CN.md"],
  ["docs/IDEA.md", "docs/IDEA.zh-CN.md"],
  ["docs/install-log.md", "docs/install-log.zh-CN.md"],
  ["docs/hardware-profile.md", "docs/hardware-profile.zh-CN.md"],
  ["docs/LEARNING.md", "docs/LEARNING.zh-CN.md"],
];
for (const [en, zh] of pairs) {
  const a = fs.readFileSync(en, "utf8");
  const b = fs.readFileSync(zh, "utf8");
  const aLinks = a.includes(path.basename(zh));
  const bLinks = b.includes(path.basename(en));
  const ok = aLinks && bLinks;
  if (!ok) fail++;
  console.log(`${ok ? "✅" : "❌"} 切换链接 ${en} ⇄ ${zh}`);
}
console.log(fail ? `\n有 ${fail} 项问题` : "\n全部通过");
process.exitCode = fail ? 1 : 0;
