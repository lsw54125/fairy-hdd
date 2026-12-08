# -*- coding: utf-8 -*-
"""记录「先整段再逐字」的修复"""
import io

p = r"E:\Game\FairyCall\README.md"
s = io.open(p, encoding="utf-8").read()

row = "| 先弹出整段文字，过一会儿又从 0 重新逐字（看着像重播） | `reply` 到达时我为了「不留空白」把整段文字先铺上了，等第一段音频到达后 `drain` 又从 0 开始揭示 | 删掉 `reply` 阶段的预填；首句音频到达前只显示转圈光标 + 提示「正在合成语音… 1.2s（第一句好了就开始逐字跟读）」，到达后从 0 单调增长 |\n"

if "先弹出整段文字" not in s:
    s = s.replace(
        "| 合成语音那几秒气泡全空 |",
        row + "| 合成语音那几秒气泡全空 |",
    )
    # 补一条首句延迟优化
    s = s.replace(
        "回归脚本：`node scripts/test-interrupt.mjs`",
        "另外把切句粒度从 ≤30 字改成 **≤16 字**（`TtsClient.splitSentences`），首句合成从 4.7 秒压到 **2.3 秒**，\n句间停顿略多但更接近真人换气；`--flash` 钩子会每 100ms 采样气泡文字长度并断言**单调增长**（不能回退）。\n\n回归脚本：`node scripts/test-interrupt.mjs`",
    )
io.open(p, "w", encoding="utf-8").write(s)
print("README 更新:", "先弹出整段文字" in s, "| 16 字:", "≤16 字" in s)
