// 用 Electron 渲染 SVG → 1024×1024 PNG（1:1 CSS 像素，无滚动条）
// 由 scripts/make-icon.mjs 调起： npx electron scripts/render-icon.cjs <svg> <out.png>
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const [, , svgPath, outPath] = process.argv;
const SIZE = 1024;

// 关键：强制 DPR=1，否则 180% 缩放下视口只有 ~569px，SVG 溢出被裁 + 出滚动条
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app.commandLine.appendSwitch("high-dpi-support", "1");
app.disableHardwareAcceleration();

const svg = fs.readFileSync(path.resolve(svgPath), "utf8");
const html = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;overflow:hidden;background:#00000000}
  svg{display:block;width:${SIZE}px;height:${SIZE}px}
</style>${svg}`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    resizable: false,
    webPreferences: { zoomFactor: 1, offscreen: true },
  });
  win.setContentSize(SIZE, SIZE);
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 600));
  const img = await win.webContents.capturePage();
  const { width, height } = img.getSize();
  fs.writeFileSync(path.resolve(outPath), img.toPNG());
  console.log(`RENDER ok ${width}x${height} ${fs.statSync(path.resolve(outPath)).size}B`);
  app.exit(0);
});
