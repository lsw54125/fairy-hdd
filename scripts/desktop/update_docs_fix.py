# -*- coding: utf-8 -*-
"""记录本轮显示/并发 bug 的修复"""
import io

p = r"E:\Game\FairyCall\README.md"
s = io.open(p, encoding="utf-8").read()

add = """## 已知问题与修复记录

| 现象 | 根因 | 修法 |
| --- | --- | --- |
| 语音没识别出来时，日志里冒出「🎤 ·」和只有一个「·」的气泡 | SenseVoice 对静音返回纯标点，前端当成有效文本发了出去 | 引擎按 `\\p{L}\\p{N}` 过滤，纯标点/空白→返回空；前端 `meaningfulText()` 再挡一层，只提示「没听清，再说一次？」 |
| 连发第二条消息时，**第一条气泡永远停在转圈**（"Fairy 正在思考…"） | ① node-llama-cpp 的会话不可并发 `prompt`，第二条请求把第一条挂住；② 第一条被新消息顶掉后没人补文字 | ① 引擎里 `chatChain` 串行化所有 chat，新消息先作废旧 sid（打断旧朗读）；② 渲染端 `converse` 加 `finish()`：被打断/超时/出错时都把已收到的回复补进气泡并清掉光标；再配 45 秒看门狗 |
| 逐字跟读偶尔卡住不动 | 某些 wav 的 `audio.duration` 为 `Infinity`，`currentTime/duration` 恒为 0 | `playSegment` 加时间兜底：按「字数/12 字每秒」算进度，取两者较大值；再兜底 1.6 倍时长强制收尾 |
| 合成语音那几秒气泡全空 | 只有开播才开始写文字 | 提示区改成「正在合成语音…（逐字跟读会在播放时出现）」→ 开播后「正在朗读…（剩余部分边念边合成）」 |
| 通话页空字幕留下两个孤立深色小方块 | 空的 `<div class="line">` 仍占位并带背景 | `.subs .line:empty{display:none}` |
| 挂断按钮是个白疙瘩 | 手绘 SVG 路径算错 | 换标准 phone-off 轮廓（`M22 16.92v3a2 2…`） |
| 音色库最后一行被「关闭」按钮压住 / 选中的模型音色不显示「使用中」 | 列表无底部留白；徽标是二选一 | 加 `padding-bottom:8px` + `scrollbar-gutter:stable`；徽标改成可同时显示 |

回归脚本：`node scripts/test-interrupt.mjs`（连发两条，验证串行化与打断）、
`node scripts/test-oneturn.mjs`（单轮端到端时序）、`npx electron . --shot --interrupt`（UI 层断言气泡非空、无转圈）。

"""
if "## 已知问题与修复记录" not in s:
    s = s.replace("## 已知限制", add + "## 已知限制")
io.open(p, "w", encoding="utf-8").write(s)
print("README 已更新:", "## 已知问题与修复记录" in s)
