# -*- coding: utf-8 -*-
"""把 README 音色包表格里的数量更新为最终值"""
import io

p = r"E:\Game\Fairy\README.md"
s = io.open(p, encoding="utf-8").read()

new_star = "| 崩铁 | `baicai1145/GPT-SoVITS-STAR`（52 角色） | `models\\voices\\星铁-<角色>\\` | 模型·v2（**已装 52/52，约 12GB**） |"
new_zzz = "| 绝区零 | `simon3000/zenless-voice`（1057 说话人，剧情/战斗语音 + 字幕） | `voices\\绝区零-<角色>.wav` + `.txt` | 克隆（**已装 28 个，约 8MB**） |"

out = []
for line in s.split("\n"):
    if "GPT-SoVITS-STAR" in line:
        out.append(new_star)
    elif "zenless-voice" in line:
        out.append(new_zzz)
    else:
        out.append(line)

io.open(p, "w", encoding="utf-8").write("\n".join(out))
print("README 更新完成")
