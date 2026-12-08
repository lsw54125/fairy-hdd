# 用 IntelliJ IDEA 打开 / 运行 / 打包

[English](IDEA.md) · **中文**

## 文档索引

- [1. 打开项目](#1-打开项目)
- [2. 装 Node.js 插件](#2-装-nodejs-插件)
- [3. 首次安装依赖](#3-首次安装依赖)
- [4. 三个运行配置（已内置）](#4-三个运行配置已内置)
- [5. 打包安装包](#5-打包安装包)
  - [如果打包报 `Cannot create symbolic link ... winCodeSign`](#如果打包报-cannot-create-symbolic-link--wincodesign)
  - [安装包体积说明](#安装包体积说明)
- [6. 调试小技巧](#6-调试小技巧)
- [7. 常见问题](#7-常见问题)

## 1. 打开项目

`File → Open…` 选择 **`E:\Game\Fairy`**（项目根，含 `package.json`）。

## 2. 装 Node.js 插件

`Settings → Plugins → Marketplace` 搜 **Node.js**（IntelliJ IDEA Ultimate 自带；
Community 版需安装，且部分 Node 功能受限 —— 建议 Ultimate 或直接用命令行 + IDEA 编辑）。

装完后 `Settings → Languages & Frameworks → Node.js`：

| 项 | 值 |
| --- | --- |
| Node interpreter | `D:\software\nodejs\node.exe`（你机器上的位置） |
| Package manager | `npm`（`D:\software\nodejs\npm.cmd`） |

## 3. 首次安装依赖

IDEA 右侧 **npm** 工具窗 → 双击 `install`，或终端执行：

```powershell
cd E:\Game\Fairy
npm install
```

## 4. 三个运行配置（已内置）

右上角运行配置下拉里直接能选：

| 配置名 | 做什么 | 什么时候用 |
| --- | --- | --- |
| **Fairy 引擎服务 (7801)** | `node engine/server.mjs` | 想在 IDEA 里看引擎日志、断点时 |
| **Fairy 界面 (Electron)** | `npm run start` | 日常启动界面（会自动拉起引擎，若引擎没跑） |
| **Fairy 打包 EXE 安装包** | `npm run dist` | 出安装包 |

配置文件在 `.idea/runConfigurations/`，可直接改。

> 只跑「Fairy 界面」也行 —— 主进程检测到 7801 没在跑，会自动用 Electron 内置 Node 拉起引擎，
> 日志写到 `logs/engine.log`。

## 5. 打包安装包

```powershell
# 命令行（推荐，IDEA 里点配置也行）
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm run dist          # 仅程序 ≈380MB
npm run dist:full     # 连模型 ≈18GB
npm run dist:dir      # 绿色免安装
```

产物在 `dist\`：

```
dist\FairyHDD-1.0.0-x64.exe        ← 双击安装
dist\win-unpacked\                 ← 绿色版目录（可直接跑 Fairy HDD.exe）
```

### 如果打包报 `Cannot create symbolic link ... winCodeSign`

Windows 无开发者模式时，解压 `winCodeSign` 里的 macOS 符号链接会失败。两种解决：

```powershell
# 方案 A（本项目已采用）：配置里关掉 rcedit/签名
#   electron-builder.config.cjs → win.signAndEditExecutable: false

# 方案 B：手动预解压（放到 electron-builder 缓存里）
$cache = "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign"
Get-ChildItem $cache -Filter *.7z | ForEach-Object {
  $dir = Join-Path $cache $_.BaseName
  if (-not (Test-Path $dir)) {
    & "E:\Game\Fairy\node_modules\7zip-bin\win\x64\7za.exe" x -snl- -bd $_.FullName "-o$dir"
  }
}
```

> 关掉签名后安装包**没有数字签名**，Windows 会提示「未知发布者」。

### 安装包体积说明

| 目标 | 体积 | 说明 |
| --- | --- | --- |
| `dist`（默认） | ≈380MB | 程序 + 引擎 + Python 运行时；目标机首次运行需 `npm run setup` 补模型 |
| `dist:full` | ≈18GB | 含 LLM/ASR/TTS 权重 + 引擎源码 + 85 个音色；NSIS 打包需 30 分钟以上 |
| `dist:dir` | ≈1GB | 绿色目录，可直接拷贝 |

## 6. 调试小技巧

| 需求 | 做法 |
| --- | --- |
| 看渲染进程控制台 | 启动加 `--dev`（`npm run dev`），自动开 DevTools |
| 量布局 / 找溢出 | `npx electron . --shot --audit` → 打印 `AUDIT {...}` |
| 量元素几何 | `npx electron . --shot --eval-file scripts/desktop/probe-geom.mjs` |
| 跑界面探针 | `--eval-file scripts/desktop/probe-thread.js`（名字同步）/ `probe-name-memory.js`（换音色记忆） |
| 引擎端到端测试 | `node scripts/desktop/test-interrupt.mjs`（连发两条）/ `test-oneturn.mjs` |
| 引擎健康检查 | `npm run health` |

## 7. 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 界面显示「引擎断开」 | 7801 没起：`npm run engine`，或看 `logs/engine.log` |
| 侧栏「语音合成 pending」 | TTS 首启约 20 秒（加载 GPT+SoVITS+BERT+hubert），稍等 |
| 提示「资源不完整」 | 跑 `npm run setup` 补模型 |
| 打包后图标是 Electron 默认 | 跑 `npm run icon` 生成 `build/icon.ico`，再 `npm run dist`（afterPack 会自动写入 exe） |
| 打包后运行报 `Cannot find module 'ws'` | `engine/` 必须放在 `resources/`（asar 外），已在 `electron-builder.config.cjs` 配好 |
