/**
 * electron-builder 配置
 *   npm run dist        仅打包程序（约 150MB，首次启动会提示下载模型）
 *   npm run dist:full   连 17GB 模型/引擎/Python 运行时一起打包（生成上 GB 安装包，耗时很久）
 *   npm run dist:dir    只生成免安装目录（绿色版）
 */
const fs = require("node:fs");
const path = require("node:path");

const FULL = process.env.FAIRY_FULL === "1" || process.env.FAIRY_FULL === "true";
const ICON = path.join(__dirname, "build", "icon.ico");

/** 从 electron-builder 缓存里找 rcedit（winCodeSign 包里自带） */
function findRcedit() {
  const cache = path.join(process.env.LOCALAPPDATA || "", "electron-builder", "Cache", "winCodeSign");
  if (!fs.existsSync(cache)) return null;
  for (const d of fs.readdirSync(cache)) {
    for (const exe of ["rcedit-x64.exe", "rcedit-ia32.exe"]) {
      const f = path.join(cache, d, exe);
      if (fs.existsSync(f)) return f;
    }
  }
  return null;
}
const ROOT = __dirname;

const extraResources = [];
if (FULL) {
  for (const dir of ["runtime", "models", "engines", "voices"]) {
    if (fs.existsSync(path.join(ROOT, dir))) extraResources.push({ from: dir, to: dir, filter: ["**/*"] });
  }
}

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: "com.fairy.hdd",
  productName: "Fairy HDD",
  copyright: "Fairy Ⅲ · H.D.D （Fairy-DSH 人设 Apache-2.0 署名）",
  directories: { output: "dist", buildResources: "build" },
  files: [
    "main.js",
    "preload.cjs",
    "config.json",
    "package.json",
    "desktop/**/*",
    "scripts/desktop/audit-layout.mjs",
    "scripts/desktop/probe-geom.mjs",
    "!engine/**",
    "!**/*.map",
    "!**/*.md",
  ],
  extraResources: [
    { from: "config.json", to: "config.json" },
    { from: "engine", to: "engine", filter: ["**/*", "!**/__pycache__/**"] },
    ...extraResources,
  ],
  asar: true,
  asarUnpack: [
    "**/*.node",
    "**/*.dll",
    "**/node_modules/node-llama-cpp/**",
    "**/node_modules/@node-llama-cpp/**",
  ],
  win: {
    icon: ICON,
    // Windows 无签名证书 + 无开发者模式：跳过 rcedit/签名（否则 winCodeSign 解压会因符号链接权限失败）
    // 图标改由 afterPack 手动打（rcedit 单独跑不需要符号链接）
    signAndEditExecutable: false,
    target: [{ target: "nsis", arch: ["x64"] }],
    artifactName: "FairyHDD-${version}-${arch}.${ext}",
  },
  afterPack: async (context) => {
    const { execFile } = require("node:child_process");
    const { promisify } = require("node:util");
    const run = promisify(execFile);
    const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
    const rcedit = findRcedit();
    if (!rcedit) {
      console.warn("[afterPack] 未找到 rcedit，跳过 exe 图标（安装器图标仍生效）");
      return;
    }
    if (!fs.existsSync(exe) || !fs.existsSync(ICON)) return;
    await run(rcedit, [
      exe,
      "--set-icon", ICON,
      "--set-file-version", context.packager.appInfo.version,
      "--set-product-version", context.packager.appInfo.version,
      "--set-version-string", "FileDescription", "Fairy Ⅲ · H.D.D",
      "--set-version-string", "ProductName", "Fairy HDD",
      "--set-version-string", "LegalCopyright", "Fairy-DSH persona (Apache-2.0)",
    ]);
    console.log("[afterPack] exe 图标已写入", path.basename(exe));
  },
  nsis: {
    installerIcon: ICON,
    uninstallerIcon: ICON,
    installerHeaderIcon: ICON,
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "Fairy H.D.D",
    uninstallDisplayName: "Fairy H.D.D",
    deleteAppDataOnUninstall: false,
  },
  publish: null,
};
