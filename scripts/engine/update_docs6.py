# -*- coding: utf-8 -*-
"""文档：语音与文字同步（流式逐句合成 + 逐字跟读）"""
import io

readme = r"E:\Game\Fairy\README.md"
log = r"E:\Game\Fairy\docs\install-log.md"

s = io.open(readme, encoding="utf-8").read()
add = """## 语音与文字同步（逐字跟读）

开着「自动朗读」时，回复**不再先秒出全文再等语音**，而是：

1. 大模型出完文字后，按句切分（≤30 字，长句按逗号再切）
2. **第 1 句合成完立刻播放**，同时后台继续合成第 2、3 …句（流水线）
3. 气泡里的文字按**当前这句音频的播放进度**逐字写出（`currentTime / duration` 映射到字数）

效果：语音起播 ≈ 1.5–3 秒（原来是「等全文合成」≈ 6–10 秒），文字和声音始终贴着走。
关掉「自动朗读」则恢复原来的秒出全文。换新消息会自动作废上一轮朗读队列。

实测（`app/scripts/test-stream.mjs`，3 句 50 字）：

```
#1 首段（含引擎冷启）  12字 111KB
#2 +2.4s            18字 211KB
#3 +3.0s            20字 220KB
```

"""
if "## 语音与文字同步" not in s:
    s = s.replace("## 切换音色有多快", add + "## 切换音色有多快")
io.open(readme, "w", encoding="utf-8").write(s)

t = io.open(log, encoding="utf-8").read()
add2 = """## 第六轮：语音与文字同步（逐句流式 + 逐字跟读）

问题：文字 0.2 秒就出完，语音要等整段合成完（6–10 秒）才响，两者完全脱节。

做法：
- `TtsClient.splitSentences()` 按句切分（≤30 字，长句按逗号再切，过短碎片合并）
- `TtsClient.speakStream()` 逐句合成、合成完一句回调一句（`main.js` 的 `tts:stream` IPC 推 `tts:segment` 事件）
- 渲染进程 **边收边播**：第一句到就开播，播放时用 `requestAnimationFrame` 把
  `audio.currentTime / audio.duration` 映射成「已显示字数」，实现**说一个字显示一个字**
- 气泡结构改成 `<bubble><span class="txt"></span></bubble>`，meta（首字/耗时）不会再被逐字刷新冲掉
- 新消息/切会话会 `speakSid++` 作废上一轮队列，避免两段声音叠着播

回归：`--selftest` 9 项仍全绿（tts 333491ms 里包含流式朗读、modelVoice 11s）。

"""
if "第六轮：语音与文字同步" not in t:
    t = t.replace("## 未安装（附原因）", add2 + "## 未安装（附原因）")
io.open(log, "w", encoding="utf-8").write(t)
print("文档已更新")
