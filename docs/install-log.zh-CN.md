# 安装记录（可复现清单）

[English](install-log.md) · **中文**

安装时间：本次会话 · 目标目录 `E:\Game\Fairy` · 全部离线可跑

## 文档索引

- [落地的组件与体积](#落地的组件与体积)
- [版本矩阵（已验证可协同）](#版本矩阵已验证可协同)
- [实测结果](#实测结果)
- [安装过程中踩到并解决的坑](#安装过程中踩到并解决的坑)
- [回归结果（`npx electron . --selftest` → `logs\selftest.json`）](#回归结果npx-electron----selftest--logsselftestjson)
- [调试过程中修掉的 bug](#调试过程中修掉的-bug)
- [第三轮：社区音色 / Ming / 手机语音](#第三轮社区音色--ming--手机语音)
  - [社区预训练角色音色（✅ 可用）](#社区预训练角色音色-可用)
  - [Ming-3.0-tts 0.5B（⚠️ 接入完成，质量不达标）](#ming-30-tts-05b-接入完成质量不达标)
  - [手机端语音输入（✅ 可用）](#手机端语音输入-可用)
  - [扩展后的回归（9 项全绿）](#扩展后的回归9-项全绿)
- [第四轮：崩铁 + 绝区零 音色包](#第四轮崩铁--绝区零-音色包)
  - [实测](#实测)
  - [踩到的坑](#踩到的坑)
- [第五轮：切换音色提速 + 交互反馈](#第五轮切换音色提速--交互反馈)
- [第六轮：语音与文字同步（逐句流式 + 逐字跟读）](#第六轮语音与文字同步逐句流式--逐字跟读)
- [未安装（附原因）](#未安装附原因)

## 落地的组件与体积

| 路径 | 内容 | 体积 |
| --- | --- | --- |
| `runtime\python311` | 独立 Python 3.11.9（npmmirror 安装包，未污染系统 PATH） | 6.0 GB（含 torch/transformers 等） |
| `models\llm` | Qwen2.5-3B-Instruct Q4_K_M（1.9G）+ 7B-Instruct Q4_K_M（4.5G，两分片） | 6.4 GB |
| `models\asr\sensevoice` | SenseVoiceSmall int8 ONNX + tokens（sherpa-onnx） | 229 MB |
| `models\tts\gpt-sovits` | GPT-SoVITS v2final：s1bert25hz-5kh ckpt、s2G2333k、bert、hubert、sv | 1.4 GB |
| `engines\GPT-SoVITS` | 上游源码（186 个 .py + 资源，jsDelivr 逐文件取） | 1.2 GB（含 G2PW 缓存） |
| `app\node_modules` | Electron 33.4.11、node-llama-cpp 3.22.3 + CUDA 预编译包、qrcode、pngjs、puppeteer-core、ws | 1.1 GB |
| 合计 | | **≈17 GB** |

## 版本矩阵（已验证可协同）

| 组件 | 版本 |
| --- | --- |
| Python | 3.11.9 |
| torch / torchaudio | 2.7.1+cu126（CUDA 12.6，sm_86 可用） |
| transformers | 4.57.6 |
| numpy | 1.26.4（GPT-SoVITS 要求 <2.0） |
| sherpa-onnx | 2.0.3 |
| onnxruntime | 1.32.0 |
| Electron | 33.4.11 |
| node-llama-cpp | 3.22.3（+ `@node-llama-cpp/win-x64-cuda@3.22.3`，版本必须与主包一致） |
| FFmpeg | 9.0.2（系统已装，直接复用） |
| Chromium 内核 | 复用本机 Edge（Puppeteer 不额外下载） |

## 实测结果

| 环节 | 结果 |
| --- | --- |
| LLM 3B（37/37 层上卡） | 首字 ≈2.5s（冷启动）/ ≈0.5s（热），稳态 **≈120 tok/s**，VRAM 1.84GB |
| LLM 7B（28 层上卡 + 9 层 CPU） | 可加载运行，为 TTS 预留显存后不再全量上卡 |
| ASR SenseVoice int8 | 8.08s 中文音频 → **340ms** 出文本（RTF 0.04），CPU |
| TTS GPT-SoVITS v2 fp16 | 6.82s 音频 / **4.27s** 推理（RTF 0.63），首次加载 5–6s，VRAM ≈2.2GB |
| 成片渲染 | 3 段对话 → 1080×1920 MP4（H.264 + AAC），Puppeteer 截帧 + FFmpeg 合成 |
| 扫码配对 | `http://192.168.1.16:7620/?t=…`，局域网手机可直连同一台模型 |
| Electron 端到端自检 | `npx electron . --selftest` → llm/asr/tts/pair 四项全绿 |

## 安装过程中踩到并解决的坑

1. **GitHub 被限速**（git 协议 1–12 KB/s、频繁断流；codeload/ghproxy 等镜像全 0 B/s）
   → 用 GitHub **API** 取文件树，用 **fastly.jsdelivr.net** 逐文件下载（62 KB/s）；克隆用 `scripts/ghfetch.sh` 断点重试。
2. **HuggingFace 不可达** → 全部走 `hf-mirror.com`（0.4 MB/s）；模型权重优先 `modelscope.cn`（32 MB/s）。
3. **SenseVoice onnx 被"续传"污染**（首字节 0）→ `scripts/fetch-verify.sh` 净下载 + 首字节校验。
4. **pip 把 CUDA torch 顶成 CPU 版**（2.15.0+cpu）→ 用 `scripts/constraints.txt` 锁版本，`--force-reinstall --no-deps` 恢复。
5. **transformers 4.57 拒绝 torch<2.6 的 `torch.load`**（CVE-2025-32434）→ 升级到 torch 2.7.1+cu126。
6. **node-llama-cpp CUDA 包版本错配**（3.22.2 vs 3.22.4）→ 二进制包版本必须与主包一致，退回 3.22.3 成对安装。
7. **jieba_fast / numba / matplotlib / nltk / resampy / onnxruntime** 等隐性依赖逐个补齐；`nltk_data` 从 jsDelivr 的 nltk_data 仓库取（cmudict、punkt、tagger）。
8. **G2PW 中文多音字模型**首次调用自动从 ModelScope 拉取（约 640MB）。
9. **TTS 输出是 int16 量级 float**（±11560）→ 若按 ±1 归一化会削顶成方波，改为按峰值自适应归一化。

## 回归结果（`npx electron . --selftest` → `logs\selftest.json`）

| 项 | 实测 |
| --- | --- |
| LLM 多轮 + 记忆 | 两轮 16.4s（首字 10.0s 冷启动），能答出「蓝色」✅ |
| ASR | 8.08s 中文 → 3.3s（含首次加载），文本完全正确 ✅ |
| TTS | gpt-sovits，5.7s 音频，RMS −21.1 dBFS / 峰值 29162 ✅ |
| 音色库 | 4 个音色逐个试听全部成功（ref 866ms / David 5.9s 首次加载 / Huihui 1.1s / Zira …）✅ |
| Chromium 真实播放 | `played:true, currentTime:0.61, advanced:true` ✅ |
| 成片渲染 | 2 段 → MP4 0.18MB ✅ |
| 扫码配对 | `http://192.168.1.16:7620/?t=…` + PNG 二维码 ✅ |

## 调试过程中修掉的 bug

| 现象 | 根因 | 处理 |
| --- | --- | --- |
| **第二轮对话必报** `Cannot read properties of undefined (reading 'filter')` | 双重建账：手动 `setChatHistory` 覆盖了会话自己的历史，Qwen wrapper 取到不完整项 | 历史交给 `LlamaChatSession`，人格用 `systemPrompt` 注入 |
| 没声音 | ①「自动朗读」默认关 ②输出仅 −28 dBFS | 默认开启；峰值归一到 −1 dBFS（+10 dB） |
| 音色库弹窗空白/错位 | `#vmodal` 未套用 `#modal` 样式；renderer 补丁未真正写入 | 样式选择器合并；整段重写并以 `node --check` 验证 |
| 扫码弹窗 token 为 `null` | `pair.info()` 在 `await start()` 之前取值 | 先 start 再取 info |
| 开两个实例报 `EADDRINUSE` | 端口写死 | 7620 被占时自动顺延（7621…） |
| 主进程弹出 `SyntaxError: Unexpected token ')'` | 调试期用 shell 注入的临时代码被转义弄坏 | 已删除；并加 `--ipcprobe` 逐个 IPC 打桩防复发 |

## 第三轮：社区音色 / Ming / 手机语音

### 社区预训练角色音色（✅ 可用）

接入方式：`models\voices\<名>\{s1.ckpt, s2.pth, ref.wav, ref.txt}`，用 `init_vits_weights` + `init_t2s_weights` 热切，**自动识别 v1/v2/v3/v4 架构**，无需重启。

已装样本：`ATRI_GPT-SoVITS`（HF，228MB，日语 v1）。实测：切权重 4.2s，合成 2.6s 音频正常；切回底模 2.8s。
下载工具：`scripts\dl-sovits-voice.ps1`（走 hf-mirror，0.4–1.5MB/s）。

### Ming-3.0-tts 0.5B（⚠️ 接入完成，质量不达标）

| 项 | 结果 |
| --- | --- |
| 代码（jsDelivr 取 103 文件）/ 权重（ModelScope 2.9GB） | 就位 |
| 模型加载 | 3.8s，`sr=44100`，显存 ≈2GB |
| 生成速度 | **0.25 s/步，12.5 步/秒音频 → RTF≈3** |
| 长度 | `stop_head` 不收敛 → 15 字句子生成 26–36s；用启发式 `max_decode_steps`（按字数估时长 ÷ 分片数）截断后可到 7.2s |
| 可懂度 | **不可懂**：合成→SenseVoice 回听，文本相似度 0.06 |
| transformers 4.46.3（`runtime\ming-venv`，system-site-packages 共享 torch） | 变成“秒停”（0.6s），同样不可懂 |

结论：**默认不启用**（`config.json → tts.engine = gpt-sovits`）。若要继续攻坚，需要上游作者确认 0.5b 检查点与仓库 `stop_head` / AudioVAE 的对应关系（仓库 `requirements.txt` 锁 transformers==4.46.3，但本机两种版本行为都不对）。

### 手机端语音输入（✅ 可用）

- 新端点 `POST /api/asr?t=<token>`（body 为 webm/opus）：ffmpeg → 16k wav → SenseVoice → 返回 `{text,lang,ms}`
- 移动端页面重写：按住说话（MediaRecorder）→ 听写 → 自动发给 `/api/chat` → 回放语音
- 实测：16KB webm → “今天天气不错，我们出去走走吧。” 2.3s；无 token 返回 401
- 顺手修的 bug：`ming_server` 只包了 stdout 的 UTF-8，stdin 仍是 cp936（虽然主进程会传 `PYTHONIOENCODING`，但独立运行时中文会乱码）——已一并修好

### 扩展后的回归（9 项全绿）

`npx electron . --selftest` → `logs\selftest.json`：llm / asr / tts / voices / playback / render / pair / **mobile** / **modelVoice**。

## 第四轮：崩铁 + 绝区零 音色包

统一导入器：`app/scripts/install_voice.py`（`list star|zzz` / `star <角色...>` / `zzz <说话人...>`）

| 游戏 | 来源 | 形态 | 已装 |
| --- | --- | --- | --- |
| 崩坏：星穹铁道 | `baicai1145/GPT-SoVITS-STAR`（52 角色） | 微调权重 s1.ckpt + s2.pth + 参考音 | 三月七、流萤、银狼、镜流、黄泉（5） |
| 绝区零 | `simon3000/zenless-voice`（933 说话人，带字幕 json） | 游戏语音片段（零样本克隆） | 安比、艾莲、可琳、简、露西、赛斯、潘引壶、珀尔切拉、本、柏妮思、格莉丝、苍角、雅、11号、安东、派派、星光比利（17） |
| 其他 | `2DIPW/ATRI_GPT-SoVITS` | 微调权重 | ATRI（1） |

绝区零这 17 个是数据集里能确认的**可玩角色**（其余 900+ 是 NPC/杂兵，按体积+关键词排除，
完整候选清单在 `logs\zzz-install-list.txt`，按名字追加即可）。克隆音色共占 **5.0 MB**。

导入器的三个自愈行为：
- 参考音必须 **3–10 秒**（GPT-SoVITS 硬限制），越界自动重选
- 没有单条合格时，自动**拼接**最长几段（字幕用「；」连接）
- 包里**没字幕**时，调本机 SenseVoice **自动听写**（如派派、11 号）

### 实测

- 全量试音：**85/85 个音色全部可出声**（`app/scripts/test-all-voices.mjs`）
- 模型音色切换：3.7–6.6s（含权重热加载）；克隆音色：2.0–3.2s
- 磁盘：`models\voices` 1.4GB（6 个模型音色）+ `voices` 5.0MB（17 个绝区零 + 4 个系统音色）

### 踩到的坑

| 问题 | 原因 | 处理 |
| --- | --- | --- |
| 绝区零 下载 401 | 数据集要带 `/datasets/` 前缀 | 修正 URL |
| 部分 zip “not a zip file” | 镜像对 `1-10` 目录返 404（HTML），而 `11-500` 才是真实文件 | 解析发言时分组优先 `11-500`，逼免拿到 404 页 |
| 大包下到一半断 | urllib 无重试 | 加 Range 断点续传 + 3 次重试 + 完整性校验 |
| 空目录残留 | 解压失败留下空文件夹 | 导入后删空目录，重试安装 |
| 中文文件名乱码 | zip 用 GBK，被当 cp437 | `name.encode('cp437').decode('gbk')` |

## 第五轮：切换音色提速 + 交互反馈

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

## 第六轮：语音与文字同步（逐句流式 + 逐字跟读）

问题：文字 0.2 秒就出完，语音要等整段合成完（6–10 秒）才响，两者完全脱节。

做法：
- `TtsClient.splitSentences()` 按句切分（≤30 字，长句按逗号再切，过短碎片合并）
- `TtsClient.speakStream()` 逐句合成、合成完一句回调一句（`main.js` 的 `tts:stream` IPC 推 `tts:segment` 事件）
- 渲染进程 **边收边播**：第一句到就开播，播放时用 `requestAnimationFrame` 把
  `audio.currentTime / audio.duration` 映射成「已显示字数」，实现**说一个字显示一个字**
- 气泡结构改成 `<bubble><span class="txt"></span></bubble>`，meta（首字/耗时）不会再被逐字刷新冲掉
- 新消息/切会话会 `speakSid++` 作废上一轮队列，避免两段声音叠着播

回归：`--selftest` 9 项仍全绿（tts 333491ms 里包含流式朗读、modelVoice 11s）。

## 未安装（附原因）

| 组件 | 原因 |
| --- | --- |
| Fish Speech | 高配上游，需 ≥8GB 显存；6GB 卡会 OOM，仅致谢保留 |
| Ming-3.0-tts / IndexTTS 权重 | 备用引擎，接口位已留（`config.json → tts.engine`），需要时用 `scripts\dl-optional.ps1` 拉取 |
| pyopenjtalk | Windows 需 C++ 编译，日语分词未启用；中/英配音不受影响 |
| CUDA Toolkit | 不需要：torch / node-llama-cpp 都自带运行时 |
