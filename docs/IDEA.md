# Open / Run / Package with IntelliJ IDEA

**English** · [中文](IDEA.zh-CN.md)

## Document Index

- [1. Open the project](#1-open-the-project)
- [2. Install the Node.js plugin](#2-install-the-nodejs-plugin)
- [3. First dependency install](#3-first-dependency-install)
- [4. Three run configurations (built in)](#4-three-run-configurations-built-in)
- [5. Build the installer](#5-build-the-installer)
  - [If packaging fails with `Cannot create symbolic link ... winCodeSign`](#if-packaging-fails-with-cannot-create-symbolic-link--wincodesign)
  - [Installer size notes](#installer-size-notes)
- [6. Debugging tips](#6-debugging-tips)
- [7. FAQ](#7-faq)

## 1. Open the project

`File → Open…` and pick the **project root** you cloned (the folder containing `package.json`,
for example `E:\Game\Fairy`).

## 2. Install the Node.js plugin

In `Settings → Plugins → Marketplace`, search for **Node.js** (bundled with IntelliJ IDEA Ultimate;
the Community edition needs it installed, and some Node features are limited — prefer Ultimate, or
just use the command line plus IDEA for editing).

Once installed, go to `Settings → Languages & Frameworks → Node.js`:

| Item | Value |
| --- | --- |
| Node interpreter | `node.exe` (wherever Node is installed on your machine, e.g. `C:\Program Files\nodejs\node.exe`) |
| Package manager | `npm` (the matching `npm.cmd` next to it) |

## 3. First dependency install

In IDEA, open the **npm** tool window on the right → double-click `install`, or run in a terminal:

```powershell
cd <your clone>
npm install
```

## 4. Three run configurations (built in)

They can be picked straight from the run configuration dropdown in the top right:

| Configuration | What it does | When to use it |
| --- | --- | --- |
| **Fairy 引擎服务 (7801)** | `node engine/server.mjs` | When you want engine logs or breakpoints inside IDEA |
| **Fairy 界面 (Electron)** | `npm run start` | Everyday UI startup (it launches the engine automatically if it isn't running) |
| **Fairy 打包 EXE 安装包** | `npm run dist` | To produce an installer |

The configuration files live in `.idea/runConfigurations/` and can be edited directly.

> Running only "Fairy 界面" is fine too — when the main process sees that 7801 isn't up, it starts
> the engine with Electron's bundled Node, and writes the log to `logs/engine.log`.

## 5. Build the installer

```powershell
# Command line (recommended; clicking the configuration in IDEA also works)
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm run dist          # app only ≈380MB
npm run dist:full     # with models ≈18GB
npm run dist:dir      # portable, no install
```

Artifacts land in `dist\`:

```
dist\FairyHDD-1.0.0-x64.exe        ← double-click to install
dist\win-unpacked\                 ← portable directory (run Fairy HDD.exe directly)
```

### If packaging fails with `Cannot create symbolic link ... winCodeSign`

Without Windows Developer Mode, extracting the macOS symlinks inside `winCodeSign` fails. Two fixes:

```powershell
# Option A (already used in this project): turn off rcedit/signing in the config
#   electron-builder.config.cjs → win.signAndEditExecutable: false

# Option B: pre-extract manually (into the electron-builder cache)
$cache = "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign"
Get-ChildItem $cache -Filter *.7z | ForEach-Object {
  $dir = Join-Path $cache $_.BaseName
  if (-not (Test-Path $dir)) {
    & ".\node_modules\7zip-bin\win\x64\7za.exe" x -snl- -bd $_.FullName "-o$dir"
  }
}
```

> With signing disabled the installer has **no digital signature**, so Windows warns about an
> unknown publisher ("未知发布者").

### Installer size notes

| Target | Size | Notes |
| --- | --- | --- |
| `dist` (default) | ≈380MB | App + engine + Python runtime; the target machine needs `npm run setup` on first run to fetch models |
| `dist:full` | ≈18GB | LLM/ASR/TTS weights + engine source + 85 voices; NSIS packaging takes 30+ minutes |
| `dist:dir` | ≈1GB | Portable directory, can be copied directly |

## 6. Debugging tips

| Need | How |
| --- | --- |
| See the renderer console | Add `--dev` on start (`npm run dev`); DevTools opens automatically |
| Measure layout / find overflow | `npx electron . --shot --audit` → prints `AUDIT {...}` |
| Measure element geometry | `npx electron . --shot --eval-file scripts/desktop/probe-geom.mjs` |
| Run the UI probes | `--eval-file scripts/desktop/probe-thread.js` (name sync) / `probe-name-memory.js` (voice-switch memory) |
| Engine end-to-end tests | `node scripts/desktop/test-interrupt.mjs` (two messages back to back) / `test-oneturn.mjs` |
| Engine health check | `npm run health` |

## 7. FAQ

| Symptom | Cause / action |
| --- | --- |
| UI shows "引擎断开" (engine disconnected) | 7801 isn't up: `npm run engine`, or check `logs/engine.log` |
| Sidebar shows "语音合成 pending" (speech synthesis pending) | TTS takes about 20 seconds on first start (loads GPT+SoVITS+BERT+hubert), just wait |
| Message says "资源不完整" (resources incomplete) | Run `npm run setup` to fetch models |
| Icon is the default Electron one after packaging | Run `npm run icon` to generate `build/icon.ico`, then `npm run dist` (afterPack writes it into the exe) |
| Packaged app fails to run with `Cannot find module 'ws'` | `engine/` must sit in `resources/` (outside asar); already configured in `electron-builder.config.cjs` |
