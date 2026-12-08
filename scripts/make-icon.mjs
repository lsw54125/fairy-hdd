// 生成多尺寸 icon.ico：SVG →(Electron 渲染)→ 1024 PNG →(ffmpeg 缩放 + 圆角 alpha 遮罩)→ 打包 ICO
// 用法： node scripts/make-icon.mjs
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(ROOT, "build");
const FFMPEG = process.env.FAIRY_FFMPEG || "ffmpeg";
const SIZES = [256, 128, 64, 48, 32, 16];
const RADIUS_RATIO = 0.22; // 圆角半径 = 边长 × 22%
const SS = 4; // 超采样

fs.mkdirSync(BUILD, { recursive: true });

/** 1) Electron 渲染 SVG → 1024×1024 PNG */
async function renderSvg() {
  const out = path.join(BUILD, "icon-1024.png");
  await run(path.join(ROOT, "node_modules", "electron", "dist", "electron.exe"), [
    "scripts/render-icon.cjs",
    "build/icon.svg",
    "build/icon-1024.png",
  ], { cwd: ROOT, maxBuffer: 1 << 26 });
  console.log("渲染", path.relative(ROOT, out), fs.statSync(out).size + "B");
  return out;
}

/** 2) 缩放到指定尺寸并裁圆角 alpha（彻底去掉白底/白边） */
async function resizeAndMask(src, size) {
  const { stdout } = await run(
    FFMPEG,
    ["-v", "error", "-i", src, "-vf", `scale=${size}:${size}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
    { maxBuffer: 1 << 26, encoding: "buffer" },
  );
  const buf = Buffer.from(stdout);
  const r = size * RADIUS_RATIO;

  const inside = (x, y) => {
    const cx = Math.min(Math.max(x, r), size - r);
    const cy = Math.min(Math.max(y, r), size - r);
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          if (inside(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) hit++;
        }
      }
      const i = (y * size + x) * 4 + 3;
      buf[i] = Math.round((buf[i] * hit) / (SS * SS));
    }
  }

  // 写回 PNG：先落地 raw 文件（execFile 不支持 stdin 输入）
  const rawPath = path.join(BUILD, `raw-${size}.rgba`);
  fs.writeFileSync(rawPath, buf);
  const out = path.join(BUILD, `icon-${size}.png`);
  await run(
    FFMPEG,
    ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${size}x${size}`, "-i", rawPath, "-pix_fmt", "rgba", out],
    { maxBuffer: 1 << 26 },
  );
  fs.rmSync(rawPath, { force: true });
  return out;
}

/** 3) 打包 ICO（PNG 内嵌） */
function packIco(entries, outFile) {
  const images = entries.map(({ size, p }) => ({ size, buf: fs.readFileSync(p) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + 16 * images.length;
  images.forEach((img, i) => {
    const b = i * 16;
    dir.writeUInt8(img.size >= 256 ? 0 : img.size, b);
    dir.writeUInt8(img.size >= 256 ? 0 : img.size, b + 1);
    dir.writeUInt8(0, b + 2);
    dir.writeUInt8(0, b + 3);
    dir.writeUInt16LE(1, b + 4);
    dir.writeUInt16LE(32, b + 6);
    dir.writeUInt32LE(img.buf.length, b + 8);
    dir.writeUInt32LE(offset, b + 12);
    offset += img.buf.length;
  });

  fs.writeFileSync(outFile, Buffer.concat([header, dir, ...images.map((i) => i.buf)]));
  console.log(`ICO -> ${path.relative(ROOT, outFile)}  ${(fs.statSync(outFile).size / 1024).toFixed(1)}KB (${images.length} 尺寸)`);
}

const png1024 = await renderSvg();
const entries = [];
for (const size of SIZES) {
  entries.push({ size, p: await resizeAndMask(png1024, size) });
  console.log("  遮罩", size + "px");
}
packIco(entries, path.join(BUILD, "icon.ico"));
