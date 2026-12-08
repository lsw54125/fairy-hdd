# Fairy Ⅲ · H.D.D

[English](README.md) · **中文**

绝区零「Fairy」风格的**双模式本地智能助手**：信息模式 + 通话模式，全部推理在本机完成
（LLM · 听写 ASR · 音色克隆 TTS），界面为 H.D.D 终端风格。

> 一个项目跑完：引擎服务 + Electron 界面 + 模型资源 + 打包脚本 + IDEA 运行配置。

[![License: Apache 2.0](https://img.shields.io/github/license/lsw54125/fairy-hdd)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?logo=windows&logoColor=white)](#已知限制)
[![Docs: 中 / EN](https://img.shields.io/badge/docs-%E4%B8%AD%20%2F%20EN-2ea44f)](docs/IDEA.zh-CN.md)
[![docs](https://github.com/lsw54125/fairy-hdd/actions/workflows/docs.yml/badge.svg)](https://github.com/lsw54125/fairy-hdd/actions/workflows/docs.yml)

```
┌──────────────────────────────────────────────────────────┐
│ main.js / desktop/          Electron 界面（信息 + 通话）    │
│   信息模式：会话列表 / 气泡 / 按住说话                        │
│   通话模式：VAD 自动接话 / 打断 / 波形 / 逐字字幕              │
└──────────────────────┬───────────────────────────────────┘
                       │ WebSocket  ws://127.0.0.1:7801/ws
┌──────────────────────▼───────────────────────────────────┐
│ engine/server.mjs           引擎服务（独立进程，自动拉起）     │
│   engine/lib/*.mjs          LLM / ASR / TTS 客户端封装       │
│   engine/py/*.py            Python 旁路（sherpa-onnx / SoVITS）│
└──────────────────────┬───────────────────────────────────┘
                       │
        runtime/python311 · models · engines · voices
```

![开机动画：眼徽 + 三重脉冲环 + 扫描线 + 进度条](docs/splash.png)

*开机动画：初始化推理栈… → 加载音色库 · 85 个… → 连接本机引擎…*

## 文档索引

- [快速开始](#快速开始)
- [打包成 exe 安装包](#打包成-exe-安装包)
- [用 IntelliJ IDEA 打开](#用-intellij-idea-打开)
- [开机动画](#开机动画)
- [图标](#图标)
- [功能](#功能)
- [文档](#文档)
- [已知限制](#已知限制)
- [许可证](#许可证)

## 仓库结构

```
Fairy/
├─ main.js                    Electron 主进程（窗口 / 自动拉起引擎 / 资源自检 / 测试钩子）
├─ preload.cjs                暴露人设与引擎地址
├─ desktop/                   界面
│  ├─ index.html  style.css  app.js
│  └─ persona/                Fairy-DSH 人设 JSON（Apache-2.0 署名）
├─ engine/
│  ├─ server.mjs              引擎服务（WS + /health + /avatar）
│  ├─ lib/                    llm.mjs · asr.mjs · tts.mjs · voices.mjs · config.mjs …
│  └─ py/                     asr_server.py · tts_server.py · ming_server.py
├─ scripts/
│  ├─ engine/                 引擎侧诊断（试音、基准、权重探测）
│  ├─ desktop/                界面侧探针（名字/记忆/中断/布局）+ start.ps1
│  ├─ check-models.mjs        资源自检
│  ├─ setup-resources.ps1     一键补齐模型/引擎/运行时
│  └─ fetch*.sh pdl.sh …      国内镜像下载工具
├─ runtime/                   Python 3.11（独立，不污染系统）
├─ models/                    llm / asr / tts 权重
├─ engines/GPT-SoVITS/        TTS 源码（pretrained_models 软链到 models/tts/gpt-sovits）
├─ voices/                    克隆音色（含 avatars/ 头像）
├─ logs/ exports/ dist/       日志 / 成片 / 安装包
├─ electron-builder.config.cjs
└─ .idea/runConfigurations/   IDEA 运行配置（引擎 / 界面 / 打包）
```

## 快速开始

```powershell
git clone https://github.com/lsw54125/fairy-hdd.git
cd fairy-hdd           # 或者你 clone 到的目录
npm install            # 首次（含 electron / electron-builder / node-llama-cpp）
npm run check          # 资源自检
npm run engine         # 终端 A：引擎服务（7801）
npm start              # 终端 B：界面
```

打包后**不需要**单独跑 `npm run engine` —— 主进程会自动用 Electron 内置 Node 拉起引擎。

> **仓库里只有代码与文档**（约 1.5MB）。`models/` `engines/` `runtime/` `voices/` 因体积与版权原因不入库：
> 模型用 `npm run setup` 拉取，音色按 `voices/<角色名>.wav` + `<角色名>.txt` 自己放回即可。

## 打包成 exe 安装包

```powershell
# 仅程序（约 380MB 安装包，目标机首次运行需补模型）
npm run dist

# 连模型一起（约 18GB，生成完整离线安装包，耗时很久）
npm run dist:full

# 绿色版（免安装目录）
npm run dist:dir
```

产物：`dist\FairyHDD-1.0.0-x64.exe`（NSIS 安装器，可选安装目录、建桌面快捷方式）。

| 模式 | 含什么 | 目标机需要 |
| --- | --- | --- |
| `dist` | 程序 + 引擎 + Python 运行时 | 模型（`npm run setup` 下载，约 3.5GB） |
| `dist:full` | 全部（模型/引擎/音色） | 无（离线可用） |

## 用 IntelliJ IDEA 打开

见 [`docs/IDEA.md`](docs/IDEA.md)。已内置 3 个运行配置：

| 配置 | 作用 |
| --- | --- |
| **Fairy 引擎服务 (7801)** | 直接跑 `engine/server.mjs` |
| **Fairy 界面 (Electron)** | `npm run start` |
| **Fairy 打包 EXE 安装包** | `npm run dist` |

## 开机动画

启动时先弹一个无边框 H.D.D 面板：眼徽 + 三重脉冲环 + 扫描线 + 进度条 + 逐行引导文字
（「初始化推理栈…」→「加载音色库 · 85 个…」→「连接本机引擎…」），
至少 2.2 秒、等引擎就绪（最多 6 秒）后**淡出**再显示主窗口。

| 需求 | 命令 |
| --- | --- |
| 正常启动（带动画） | `npm start` |
| 跳过动画 | `npm start -- --no-splash` |
| 只截动画 | `npx electron . --shot-splash` → `logs/splash.png` |

源文件：`desktop/splash.html`（纯 HTML/CSS，无依赖；`window.fadeOut()` 由主进程调用）。

## 图标

安装器与 App exe 都用 Fairy 眼徽（H.D.D 风格：深蓝圆角底 + 青色眼形 + 扫描线 + 外发光）。

```
build/icon.svg      源文件（矢量，改颜色/形状直接编辑）
build/icon.ico      多尺寸 ICO（256/128/64/48/32/16）
npm run icon        重新生成（Electron 渲染 → ffmpeg 缩放 → 打包 ICO）
```

打包时通过 `afterPack` 用 rcedit 把图标写进 `Fairy HDD.exe`（`signAndEditExecutable: false`
是为了绕过 winCodeSign 的符号链接权限问题，所以图标单独打）；NSIS 安装器图标由 `nsis.installerIcon` 指定。

## 功能

- **信息模式**：会话列表 / 气泡 / 按住说话 / 音色库（85 个音色）/ 头像跟随音色 / 名字跟随音色
- **通话模式**：能量 VAD 自动断句（静音 700ms 判定）、可打断（barge-in）、实时波形、双行字幕、通话计时
- **语音与文字同步**：逐句流式合成，文字按音频进度**逐字**出现（不回退）
- **音色**：GPT-SoVITS 零样本克隆 + 崩铁/绝区零微调权重热切换（LRU 缓存，重复切换 0–1ms）
- **手机端**：扫码配对，手机浏览器可直接打字/按住说话

实测（RTX 3060 Laptop 6GB）：LLM 首字 45ms、听写 RTF 0.04、TTS 首句 ≈2.3s、通话首声 1.5–3s。

## 文档

- [`docs/LEARNING.zh-CN.md`](docs/LEARNING.zh-CN.md) —— 学习指南：从看懂到会改到会加功能
- [`docs/IDEA.zh-CN.md`](docs/IDEA.zh-CN.md) —— IDEA 打开 / 运行 / 打包
- [`docs/install-log.zh-CN.md`](docs/install-log.zh-CN.md) —— 安装实录、版本矩阵、踩坑与修复记录
- [`docs/hardware-profile.zh-CN.md`](docs/hardware-profile.zh-CN.md) —— 硬件画像与选型依据
- [`ACKNOWLEDGEMENTS.zh-CN.md`](ACKNOWLEDGEMENTS.zh-CN.md) —— 开源致谢（Fairy-DSH 人设 Apache-2.0 署名）
- [`CONTRIBUTING.zh-CN.md`](CONTRIBUTING.zh-CN.md) —— 开发环境、代码风格、双语文档要求
- [`README-desktop.zh-CN.md`](README-desktop.zh-CN.md) —— 界面侧早期说明（历史文档）

## 已知限制

- 通话模式是**半双工打断**（阈值判定），外放大音量建议戴耳机；未接 WebRTC AEC
- 6GB 显存下 LLM + TTS 常驻约 4.3GB，同时只建议开一个前端
- 安装包未签名（无证书），Windows 可能提示「未知发布者」

## 许可证

代码以 **Apache License 2.0** 发布，全文见 [`LICENSE`](LICENSE)，版权声明见 [`NOTICE`](NOTICE)。
另附中文参考译文 [`LICENSE.zh-CN.md`](LICENSE.zh-CN.md)（非官方、仅供理解，与英文原文冲突时以英文原文为准）。

| 范围 | 许可 |
| --- | --- |
| 本仓库代码与文档 | Apache-2.0 |
| `desktop/persona/` 人设资产（来自 Fairy-DSH） | Apache-2.0（Chengzhibense，见 `desktop/persona/NOTICE-Fairy-DSH.txt`） |
| 「Fairy」「绝区零 / Zenless Zone Zero」等名称与角色形象 | 归 miHoYo / HoYoverse，**不在**本许可范围 |

仓库不包含游戏原始素材、模型权重、推理运行时与音色参考音频；详见 [`ACKNOWLEDGEMENTS.zh-CN.md`](ACKNOWLEDGEMENTS.zh-CN.md)。
