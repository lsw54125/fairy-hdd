# 为 Fairy Ⅲ · H.D.D 贡献代码

[English](CONTRIBUTING.md) · **中文**

感谢你愿意花时间参与。这是一个「全离线本地助手」的个人项目，所以最有价值的贡献是
**可复现的 bug 报告**、**其它硬件上的实测数据**，以及**小而聚焦的补丁**。

## 动手之前

- 先读 [`README.zh-CN.md`](README.zh-CN.md) 与 [`ACKNOWLEDGEMENTS.zh-CN.md`](ACKNOWLEDGEMENTS.zh-CN.md)。
- `models/` `engines/` `runtime/` `voices/` **不在**仓库里（体积 + 版权）。模型用 `npm run setup` 拉；
  音色文件请自备，**不要**提交音色参考音频或受版权保护角色的克隆产物。
- 本项目是 Apache-2.0。提交贡献即表示你同意以该许可发布你的贡献。

## 报告问题

用 **Bug report** 模板开 issue，请包含：

- 你做了什么、期望什么、实际发生了什么
- `npm run check` 的输出，以及 `logs/` 中相关日志行
- 显卡型号、显存、驱动版本、Node 版本、Windows 版本
- 单独跑 `npm run engine` 是否能复现

日志里常有本机路径 —— 粘贴前请**把个人信息涂掉**。

## 开发环境

```powershell
npm install          # electron / electron-builder / node-llama-cpp
npm run check        # 资源自检：模型、引擎、运行时
npm run engine       # 终端 A：引擎服务（7801）
npm start            # 终端 B：界面
```

提 PR 前建议跑：

```powershell
npm run check:docs   # 双语文档：BOM、锚点、相对链接、切换链接
node scripts/check-models.mjs
```

## 代码地图

| 路径 | 职责 |
| --- | --- |
| `main.js` / `preload.cjs` | Electron 主进程、自动拉起引擎、资源自检、测试钩子 |
| `desktop/` | 渲染层：信息模式 + 通话模式（`index.html` / `style.css` / `app.js`）、开机动画、人设 JSON |
| `engine/server.mjs` | 引擎服务：WebSocket、`/health`、`/avatar` |
| `engine/lib/` | LLM / ASR / TTS 客户端、配置、音色、配对、成片渲染 |
| `engine/py/` | Python 旁路（sherpa-onnx、GPT-SoVITS、Ming） |
| `scripts/` | 自检、基准与端到端探针 |
| `docs/` | 详细文档（双语） |

## 代码风格

- **跟随周围代码**：2 空格缩进、ES 模块（`.mjs`）、没有构建步骤。
- 渲染层保持零依赖：不引入打包器、不引入框架。
- 注释中英文都行，短一点，讲**为什么**。
- 不要在同一个 PR 里顺手重排无关代码，保持 diff 可读。

## 文档是双语的

每篇文档都有两份：`NAME.md`（英文，默认）与 `NAME.zh-CN.md`（中文）。改动文档时：

1. **两份都改**，结构、表格、代码块保持一致。
2. 保留 H1 下的 `English · **中文**` 切换行（链到 `NAME.zh-CN.md`，反向版链回 `NAME.md`）。
3. 跑 `npm run check:docs` —— 它会校验 BOM、代码围栏、GitHub 锚点、相对链接，以及两个语言版本是否互相链接。

## 提交与 PR

- 一个提交只做一件事；标题用祈使句（`fix: 第一条气泡一直转圈`）。
- 涉及延迟或显存时，说明你**实测**到的数字，而不只是改了什么。
- UI 改动建议附截图，截图要裁掉窗口标题和文件路径。
- 不要顺手升级依赖版本 —— 先开 issue 讨论。

## 会被拒的内容

- 打包模型权重、音色样本、游戏素材，或任何落入 [`NOTICE.zh-CN.md`](NOTICE.zh-CN.md) 所述
  miHoYo / HoYoverse 名称与形象范围的东西。
- 生成物（`dist/`、`logs/`、`exports/`）与纯格式化 diff。
- 只改一种语言、另一种不同步的文档补丁。
