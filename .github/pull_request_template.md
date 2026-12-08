## What / 改了什么

<!-- One logical change. Imperative, short. 一个提交只做一件事，标题用祈使句。 -->

## Why / 为什么

<!-- Link the issue when there is one. Closes #123 -->

## How I verified / 怎么验证的

- [ ] `npm run check` resource self-check passes (`npm run check` 资源自检通过)
- [ ] Ran `npm run engine` + `npm start` and exercised the change by hand (手测过)
- [ ] `npm run check:docs` passes — required if any `.md`/`NOTICE`/`LICENSE` changed (改过文档必须跑)
- [ ] UI change includes a screenshot with window title and local paths cropped out (UI 改动附脱敏截图)

## Measured / 实测（latency, VRAM or voice quality changed? fill this. 涉及延迟/显存/音质时填）

| Item | Before | After |
| --- | --- | --- |
| LLM first token | | |
| TTS first sentence | | |
| VRAM resident | | |

## Docs / 文档

- [ ] Touched docs → **both languages updated** (`NAME.md` + `NAME.zh-CN.md`) （中英两份都改了）
- [ ] TOC / anchors updated in both files (目录索引与锚点已同步，CI 会校验)

## Not included / 明确没有包含

- [ ] No `models/` `engines/` `runtime/` `voices/` files or voice samples (未提交模型、运行时、音色样本)
- [ ] No drive-by dependency bumps or reformat-only diff (没有顺手升级依赖 / 纯格式化 diff)

## Notes for the reviewer / 给 reviewer 的话

<!-- Anything tricky, known gaps, or follow-up work. 有坑的地方、已知缺口、后续计划。 -->
