# 学习指南：从看懂到会改到会加功能

[English](LEARNING.md) · **中文**

这份文档是给「想读懂这个项目并动手改」的人写的。它按**从读、到改、到造**的顺序组织，
每一阶段都有明确的时间盒、要读的文件（带行号）、要练的手、和一句验收标准。

> 如果你只想跑起来，看 [`../README.zh-CN.md`](../README.zh-CN.md) 的「快速开始」就够了；
> 想改东西，从本文的**阶段 1** 开始。

## 文档索引

- [一、项目全貌](#一项目全貌)
- [二、语法地图](#二语法地图)
- [三、代码地图（带行号）](#三代码地图带行号)
- [四、学习流程（5 个阶段）](#四学习流程5-个阶段)
- [五、练习手册](#五练习手册)
- [六、调试手册](#六调试手册)
- [七、修改工作流](#七修改工作流)
- [八、学习资料](#八学习资料)
- [九、新手常踩的坑](#九新手常踩的坑)

## 一、项目全貌

规模（实测统计）：JS/HTML/CSS **6,717 行**（35 个 `.mjs` + 5 个 `.js`）· Python **1,583 行** ·
PowerShell **390 行** · 最大单文件 `desktop/app.js` 804 行。属于「一个人能通读完」的体量。

```
┌─────────────────────────────────────────────────────────────┐
│ desktop/            渲染进程（原生 JS，无框架无构建）          │
│   index.html / style.css / app.js / splash.html              │
└───────────────┬─────────────────────────────────────────────┘
                │ WebSocket  ws://127.0.0.1:7801/ws   ← JSON，用 t 字段路由
┌───────────────▼─────────────────────────────────────────────┐
│ engine/server.mjs   引擎服务（独立进程，main.js 自动拉起）      │
│   lib/llm.mjs       node-llama-cpp + CUDA（Qwen2.5 3B / 7B）  │
│   lib/asr.mjs       sherpa-onnx（SenseVoice，CPU）            │
│   lib/tts.mjs       GPT-SoVITS 零样本克隆 + 音色热切换          │
│   lib/voices.mjs    扫描 voices/、头像、当前音色持久化          │
│   lib/pair.mjs      手机扫码配对（本机 HTTP + 一次性 token）     │
│   lib/render.mjs    Puppeteer 成片                             │
│   lib/selftest.mjs  端到端自检                                  │
│   py/*.py           Python 旁路：行分隔 JSON over stdin/stdout  │
└─────────────────────────────────────────────────────────────┘
```

| 层 | 主要文件 | 语言 | 用什么 |
| --- | --- | --- | --- |
| 界面 | `desktop/app.js` `style.css` `index.html` | 原生 JS（ES 模块） | WebSocket、getUserMedia、MediaRecorder、AudioContext、AnalyserNode、canvas、requestAnimationFrame |
| 主进程 | `main.js` `preload.cjs` | Electron + Node | child_process、fs、无边框窗口、截图钩子、IPC |
| 引擎 | `engine/server.mjs` `engine/lib/*.mjs` | Node（ESM） | ws、http、crypto、readline、Buffer/base64 |
| 推理 | `engine/lib/llm.mjs` `asr.mjs` `tts.mjs` | Node 调原生库/子进程 | node-llama-cpp(CUDA)、sherpa-onnx、GPT-SoVITS |
| 旁路 | `engine/py/*.py` | Python 3.11 | subprocess、sys.stdin/stdout、numpy、torch、soundfile |
| 工具 | `scripts/**` | Node + Python + PowerShell | 自检、基准、头像导入、打包、文档校验 |

## 二、语法地图

### JS（本项目实际用到的，括号里是出现次数）

| 语法点 | 在哪儿见 | 为什么重要 |
| --- | --- | --- |
| `async function` / `await`（18 / 167） | 几乎所有 I/O：加载模型、调 WS、等子进程 | 全项目异步的基础 |
| 箭头函数 `=>`（324） | 回调、`const sleep = (ms) => new Promise(...)` | 项目里回调比 `await` 还多 |
| 模板字符串 | 日志与 UI 文本 | `` `首字 ${ms}ms` `` |
| 解构 + 默认参数 | `engine/lib/llm.mjs:112` `ask(question, { onChunk, onDone } = {})` | 参数是可选项时的标准写法 |
| 可选链 `?.` / 空值合并 `??`（62 / 18） | `maxTokens ?? cfg.llm.maxTokens` | 配置兜底 |
| 展开 `...`（40） | 合并配置、透传参数 | 少写一堆赋值 |
| `class` + `static`（4 / 1） | `llm.mjs` 的 `LlmClient`、`tts.mjs` 的 `TtsClient` | 引擎侧三个客户端都是 class |
| `Map` 当缓存 | `engine/lib/voices.mjs` 音色热切换 | 重复切换 0–1ms 的来源 |
| **Promise 串行化** | `engine/server.mjs:38` `let chatChain = Promise.resolve()` | 把并发请求排队，是「第一条气泡一直转圈」bug 的解法 |
| 回调式流 API | `onChunk` / `onSegment` | 流式输出不 await 全量，而是边到边推 |

### 浏览器 API

`new WebSocket(...)` 双向 JSON · `navigator.mediaDevices.getUserMedia({ audio })` 拿麦克风 ·
`new MediaRecorder(...)` 录 webm · `AudioContext + createMediaStreamSource + AnalyserNode` 算音量做 VAD ·
`canvas + requestAnimationFrame` 画波形 · `<audio>` + `Blob`/`URL.createObjectURL` 播 TTS 片段 ·
`fetch("/avatar?name=…")` 取头像。

### Node API

`child_process.spawn` 拉起引擎与 Python · `execFile` 调 ffmpeg · `http.createServer` 提供 `/health` `/avatar` ·
`readline` 按行读子进程输出 · `crypto.randomBytes` 生成手机配对 token · `Buffer.from(base64)` 传音频。

### Python

**行分隔 JSON 协议**是最值得学的一点：一次读一行、处理、回一行，见 `engine/py/asr_server.py`（113 行，可整篇读完）。
其余是 `subprocess`、`numpy`、`torch`、`soundfile`、`argparse`。

### PowerShell

`param()` 参数块 · `Start-Process` 后台拉起 · `Invoke-RestMethod` 探 `/health` ·
`Split-Path -Parent $PSScriptRoot` 从脚本位置推仓库根（本项目所有脚本都这么定位，不写死路径）。

## 三、代码地图（带行号）

### 文字链路（理解项目的钥匙）

```
desktop/index.html                    输入框 / 发送按钮 / 气泡容器
desktop/app.js:39   onMessage()       注册消息回调
desktop/app.js:43   send()            发 {t:"chat", text}
desktop/app.js:53   connect()         new WebSocket + onmessage 分发
engine/server.mjs:197 switch (msg.t)  协议路由（ping/status/voices/activate/persona/stop/chat/asr）
engine/server.mjs:235 case "chat"     加锁进 chatChain → llm.ask()
engine/server.mjs:183 send()          回 {t:"token"} / {t:"reply"} / {t:"done"}
engine/lib/llm.mjs:112 ask()          onChunk 流式吐字
desktop/app.js:264  converse()        接流、写气泡、驱动 TTS
```

### 语音链路

```
desktop/app.js:603 startVadLoop()     AnalyserNode 算 RMS → 判定说话/停顿
desktop/app.js:496 callState.threshold  静音阈值 0.022（她说话时抬到 0.055，见 :609）
desktop/app.js:627 > 700ms 静音        判定一句说完 → endUtterance() :659
engine/lib/asr.mjs                    WS {t:"asr"} → Python asr_server.py
engine/lib/tts.mjs:183 splitSentences 按 ≤16 字切句（首句越快越好）
engine/lib/tts.mjs:210 speakStream()   逐句合成，onSegment 回调（base64 + 时长）
desktop/app.js:211 playSegment()     播放 + 按播放进度「逐字揭示」
```

### 其它关键点

| 位置 | 作用 |
| --- | --- |
| `main.js:20 engineAlive()` / `:40 ensureEngine()` | 主进程探活并自动拉起引擎（所以打包后不用手动 `npm run engine`） |
| `main.js:100 buildPersona()` | 把人设 JSON 拼成 system prompt |
| `main.js:141 createSplash()` | 无边框开机动画，等引擎就绪后淡出 |
| `engine/lib/llm.mjs:63 gpuLayersFor()` | 按显存预算算 7B 能上卡几层（6GB 是硬约束） |
| `engine/lib/tts.mjs:82 _spawn()` | 拉起 Python TTS 服务的标准姿势 |
| `engine/lib/voices.mjs` | 扫 `voices/`、头像匹配、当前音色持久化 |
| `engine/lib/pair.mjs` | 手机扫码配对：本机 HTTP + 一次性 token |
| `scripts/check-docs.mjs` | 108 行，最好的「写工具脚本」范本（BOM/锚点/链接校验） |

## 四、学习流程（5 个阶段）

### 阶段 0 · 环境跑通（半天，不改代码）

- 读 `README.zh-CN.md`「快速开始」→ `npm install` → `npm run check` → `npm run engine` + `npm start`
- 会看日志：`logs/llm.log`（模型加载/推理）、`tts.log`（合成）、`asr.log`（听写）、`start.log`（主进程）
- **验收**：能说出「引擎是后台进程，界面是前端，两者靠 7801 端口 WebSocket 通信」

### 阶段 1 · 追通文字链（1–2 天）★ 最重要

按上面「文字链路」那张表逐个文件读，每个文件**只看一个函数**，不要通读。
重点看 `engine/server.mjs:235-280` 那 40 行：一次 chat 从进来到分发出去的完整过程。

- 学到：ESM import/export、async/await、回调式流式、WS 消息协议
- **验收**：能在纸上画出一次对话的 6 个跳点，并说出 `chatChain` 解决什么问题

### 阶段 2 · 追通语音链（2–3 天）

按「语音链路」那张表读。重点理解两件事：

1. **VAD 是纯数学**：不是识别模型，就是算音量超过阈值多久、静音多久算说完
2. **逐字揭示是按音频播放进度算的**：不是打字动画（见 `playSegment` 里对 `audio.currentTime` 和
   「字数 / 12 字每秒」两套进度取较大值）

- 学到：base64 音频、子进程 stdin/stdout、流式合成、AudioContext
- **验收**：能解释「为什么文字是跟着声音逐字出现，而不是一次刷完」

### 阶段 3 · 会改（约 1 周）

做第五节的 5 个微练习。原则：**每次只改一个常量**，改完观察现象，再改回去对比。

- **验收**：能自己定位「这个数字在哪个文件哪一行」并预测改大改小的后果

### 阶段 4 · 会加功能（1–2 周）

从「纯前端」→「加一条协议」→「加后端能力」→「加 Python 旁路」四档递进，见第五节进阶练习。

- **验收**：能从零加一个带按钮、带协议、带后端逻辑的小功能，并写进 PR 描述

### 阶段 5 · 工程化（选做）

`electron-builder.config.cjs` 打包 → `npm run dist` → `.github/workflows/docs.yml` 的 CI 流程 →
`scripts/check-docs.mjs` 的写法 → [`../CONTRIBUTING.zh-CN.md`](../CONTRIBUTING.zh-CN.md) 的提交规范。

## 五、练习手册

### 微练习（改完立刻能看见效果，零风险）

| # | 练习 | 改哪里 | 预期/观察 |
| --- | --- | --- | --- |
| 1 | TTS 切句 16 字 → 24 字 | `engine/lib/tts.mjs:183` | 首句延迟变短，但句间停顿变少、语气更「一口气」 |
| 2 | 通话 VAD 更灵敏 | `desktop/app.js:496` 的 `0.022` | 小声也能触发，但嘈杂环境容易误判 |
| 3 | 静音判定 700ms → 400ms | `desktop/app.js:627` | 接话更快，但说话中途换气会被切成两句 |
| 4 | 换主题色 | `desktop/style.css` 顶部的颜色变量 | 界面配色整体变化（含通话页光晕） |
| 5 | 改人设 | `main.js:100 buildPersona()` 与 `desktop/persona/*.json` | 她说话风格、称呼、句长变化 |

做练习前先 `git switch -c try/xxx`，坏了 `git checkout .` 一键回滚。

### 进阶练习（从易到难）

**A. 纯前端：加「导出对话为 .txt」按钮**
1. `desktop/index.html` 加一个按钮
2. `desktop/app.js` 里维护一个 `history` 数组（每次 `converse()` 收完把 `me/text/reply` push 进去）
3. 点击时 `new Blob([...], {type:"text/plain"})` + `URL.createObjectURL` + `<a download>` 触发下载
4. 无需改引擎 → 只跑 `npm start` 验证

**B. 加一条 WS 消息：`{t:"stats"}` 返回引擎状态**
1. `engine/server.mjs:197` 的 `switch` 加 `case "stats"`，回 `{t:"stats", vram, model, voice}`
2. `desktop/app.js` 加一个按钮 `send({t:"stats"})`，在 `onMessage` 里处理
3. 学会「协议两端同时改」，注意 `t` 字段命名风格保持一致

**C. 加后端能力：`/health` 增加字段**
1. `engine/server.mjs` 里那个 `/health` 处理函数加字段（例如当前音色、已加载模型档位）
2. 别破坏 `main.js:20 engineAlive()` 依赖的 `ok` 字段
3. 用 `npm run health` 或 `node scripts/desktop/test-engine-ws.mjs` 验证

**D. 加 Python 旁路（最难）**
1. 照 `engine/py/asr_server.py` 写一个「读一行 JSON、回一行 JSON」的脚本
2. 照 `engine/lib/tts.mjs:82 _spawn()` 的方式拉起它，注意 `python.exe` 路径用仓库根推导
3. 记得处理：进程崩溃重启、超时、输出的非 JSON 行（照抄现有的 try/catch 策略）

## 六、调试手册

| 现象 | 先看哪里 | 命令 |
| --- | --- | --- |
| 界面白屏 / 按钮没反应 | 渲染进程 Console | `npx electron . --dev`（开 DevTools） |
| 气泡一直转圈 | `logs/llm.log` + `engine/server.mjs` 的 `chatChain` | 检查是不是并发请求排队卡住 |
| 没有声音 | `logs/tts.log` | 看是合成失败还是播放失败 |
| 听写空 / 只出一个「·」 | `logs/asr.log` | SenseVoice 对静音返回纯标点，被前端过滤 |
| 引擎起不来 | `logs/start.log` + `logs/engine-err.log` | `npm run check` 缺什么资源 |
| 手机连不上 | `lib/pair.mjs` 的 token 与局域网 IP | 看 `logs/pair.log` |
| 打包后行为不同 | `electron-builder.config.cjs` 的 `files` / `extraResources` | 打包版没有 `node_modules` 的 dev 依赖 |

通用手法：

```powershell
npm run check                             # 资源自检
npm run health                            # 引擎活着吗
node scripts/desktop/test-engine-ws.mjs   # 不经过界面直接手测 WS 协议
npx electron . --selftest                 # 端到端自检 → logs/selftest.json
npm run check:docs                        # 改过 .md 必跑
```

规则：**问题在哪层就先看那层日志**，从最靠近现象的一层往外查。

## 七、修改工作流

```powershell
git fetch origin --prune            # 1. 先看远端有没有新东西
git switch -c feat/export-chat      # 2. 开分支（别直接在 main 上改）
#   ……改代码……
npm run check                       # 3. 资源自检没坏
npm run check:docs                  #    改过文档就跑这条
npm start                           # 4. 手测：改的东西真的生效
git add -A && git commit -m "feat: 导出对话为 txt"   # 5. 一个提交一件事
git push -u origin feat/export-chat # 6. 推分支
```

- 想合并进 `main`：开 PR（模板在 `.github/pull_request_template.md`），CI 会跑文档校验
- 只想自己用：`git switch main && git merge feat/export-chat && git push`
- 提交信息风格：`feat:` / `fix:` / `docs:` / `chore:` + 祈使句，参考 `git log --oneline`

## 八、学习资料

### 项目内部（先读这些）

| 资料 | 看什么 |
| --- | --- |
| [`../README.zh-CN.md`](../README.zh-CN.md) | 能力边界、快速开始、已知限制 |
| [`IDEA.zh-CN.md`](IDEA.zh-CN.md) | 怎么在 IDEA 里断点调试、怎么打包 |
| [`install-log.zh-CN.md`](install-log.zh-CN.md) | 版本矩阵、踩过的坑、国内镜像策略 |
| [`hardware-profile.zh-CN.md`](hardware-profile.zh-CN.md) | 显存预算怎么算的（解释了很多「为什么这么设计」） |
| [`../CONTRIBUTING.zh-CN.md`](../CONTRIBUTING.zh-CN.md) | 代码风格、双语文档规则、可拒内容 |
| `scripts/check-docs.mjs` | 108 行的工具脚本范本 |

### 外部（按需查，不用通读）

| 主题 | 资料 | 建议只看 |
| --- | --- | --- |
| JS 异步 | MDN「Promise」「async function」「使用 Promise」 | 回调→Promise→await 三节 |
| 浏览器 API | MDN「WebSocket」「MediaRecorder」「Web Audio API」「Canvas」 | WebSocket 全篇；Web Audio 只看 AnalyserNode |
| Electron | electronjs.org 的 Process Model、contextIsolation、ipcMain/ipcRenderer | Process Model 必读，其余查手册 |
| WebSocket 服务端 | `ws` 仓库 README | server 示例那段 |
| Node 子进程 | Node 官方文档 `child_process` | `spawn` 与 `execFile` 的区别 |
| Node 流 | Node 官方文档 `readline`、`stream` | 按行读子进程输出 |
| Python | 官方教程 3–9 章 + `pathlib`、`argparse`、`subprocess` | 够用即可 |
| llama.cpp 绑定 | `node-llama-cpp` 文档 | 加载模型、context、流式生成 |
| 语音识别 | `sherpa-onnx` 文档 | onnxruntime + 模型目录结构 |
| 语音合成 | GPT-SoVITS README | 零样本克隆的输入格式（参考音频 + 文本） |
| 打包 | electron-builder 文档 | `files`、`extraResources`、NSIS |
| CI | GitHub Actions 文档 | `on.push.paths`、`actions/checkout`、`setup-node` |
| 许可 | Apache-2.0 常见问题 | 商标与专利条款那两段 |

## 九、新手常踩的坑

1. **不要在 `main` 分支上直接改** —— 出问题回滚成本高，`git switch -c` 只要一秒
2. **别用 `require()`** —— 本项目全是 ES 模块（`.mjs` / `"type": "module"`），写 `require` 会直接报错
3. **改完文档必须中英两份** —— `npm run check:docs` 会挡住不同步的提交，CI 也会红
4. **`node-llama-cpp` 的会话不能并发 `prompt`** —— 这就是 `chatChain` 存在的原因，别绕过它
5. **Windows 路径反斜杠** —— 写脚本时用 `path.join` / `Path(__file__).parents`，别拼字符串
6. **不要提交 `models/`、`voices/`、`logs/`、`dist/`** —— 已被 `.gitignore` 排除，音色还涉及版权
7. **6GB 显存是硬约束** —— 加功能前先问「这会多占多少显存」，`llm.mjs:63` 的 `gpuLayersFor()` 就是为此存在
8. **改了协议要两端一起改** —— `t` 字段是唯一路由，漏改一端表现为「点了没反应」
