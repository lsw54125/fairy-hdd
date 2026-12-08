# -*- coding: utf-8 -*-
"""更新文档：音色切换缓存 + 交互改进"""
import io

readme = r"E:\Game\Fairy\README.md"
log = r"E:\Game\Fairy\docs\install-log.md"

s = io.open(readme, encoding="utf-8").read()
marker = "## 朗读"
add = """## 切换音色有多快

| 场景 | 耗时 |
| --- | --- |
| 首次打开语音引擎（应用启动时后台预热） | 3–4 秒（不再阻塞你操作） |
| 切到没加载过的崩铁角色 | ≈1.2 秒（首次加载 s1+s2 权重） |
| 切回已用过的角色 / 切回克隆音色 | **≈0 ms**（权重缓存，LRU 8 个） |
| 切换后第一句朗读 | 1–2 秒（重编码参考音） |

切换交互：点下去后**整个音色列表置灰 + 转圈 + 实时秒数**，完成后**自动关闭弹窗**并弹顶部提示条（含耗时），
不会再出现「点了没反应又点几次」导致排队的情况（已加防连点）。

"""
if "## 切换音色有多快" not in s:
    s = s.replace(marker, add + marker)
io.open(readme, "w", encoding="utf-8").write(s)

t = io.open(log, encoding="utf-8").read()
add2 = """## 第五轮：切换音色提速 + 交互反馈

问题：换音色时界面像卡死，日志里同一次操作出现 4–8 条「切换音色中…」。

根因两条：
1. **没有反馈** → 用户以为没生效，连点多次，每次点击都排队一次 1.2 秒的权重加载（8 次 ≈ 10 秒，越点越慢）
2. **每次切换都重新加载 s1.ckpt(148MB) + s2.pth(81MB)**，切回克隆音色还要再重载一次底模

改法：
- `tts_server.py` 加模型缓存：`MODEL_CACHE[(s1,s2)] = (t2s, vits, 标量配置快照)`，LRU 8 个；
  命中时只换指针 → **0–1 ms**；底模也入缓存，切回克隆同样秒切
- 应用启动 2.5 秒后**后台预热 TTS**（首启 3–4 秒提前跑掉）
- UI：等待层（列表置灰 + 转圈 + 实时秒数）→ 成功后**自动关闭弹窗** + 顶部提示条（含耗时），并加**防连点**

实测（`app/scripts/bench-switch.mjs`）：

```
启动+底模      23433ms（首启，仅一次）
A 冷加载        1095ms
B 冷加载        1213ms
A 再切（缓存）      0ms
B 再切（缓存）      1ms
回底模（缓存）       0ms
```

注意：`deepcopy(tts.configs)` 会撞上 torch 非叶子张量，改为**只快照标量字段**
（version/filter_length/sampling_rate/hop_length/win_length/n_speakers/semantic_frame_rate/
use_vocoder/权重路径/hz/max_sec/languages + is_v2pro）。

"""
if "第五轮：切换音色提速" not in t:
    t = t.replace("## 未安装（附原因）", add2 + "## 未安装（附原因）")
io.open(log, "w", encoding="utf-8").write(t)
print("文档已更新")
