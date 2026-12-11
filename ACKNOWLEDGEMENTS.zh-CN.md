# 开源致谢 · Acknowledgements

[English](ACKNOWLEDGEMENTS.md) · **中文**

## 人设与视觉参考

| 项目 | 用途 | 许可 |
| --- | --- | --- |
| **Fairy-DSH** — https://github.com/Chengzhibense/Fairy-DSH | Fairy 人设资产（`fairy_personality.json` / `fairy_speech_style.json` / `fairy_canon.json` / `fairy_world_view.json` / `fairy_anti_fanon.json` / `fairy_relationships.json`）、H.D.D 终端视觉方向 | **Apache-2.0**，LICENSE / NOTICE / TRADEMARKS / THIRD_PARTY_NOTICES 见 `desktop/persona/` |

> 人设资产与上游 `main` @ `d639887`（2026-08-29）逐文件 sha256 校验一致后原样引入。
> 其中 `fairy_relationships.json` 只入库、**未**接入 `buildPersona()`：它的 `owner` 标签含「主人」，与本项目
> 「一律称呼对方为绳匠」的规则冲突。
| **AssassinVIX/fairy-zzz-plugin** — https://github.com/AssassinVIX/fairy-zzz-plugin | H.D.D 主题的早期实现（视觉参考） | MIT |
| **SkyWingDN/dsh-fairy-zzz** — https://github.com/SkyWingDN/dsh-fairy-zzz | 上述两者的整合优化版（视觉参考） | 见仓库 |

> 「绝区零 / Zenless Zone Zero」「Fairy」相关名称与形象版权归 miHoYo / HoYoverse 所有。
> 本项目不包含任何游戏原始素材；Apache-2.0 许可**不授予**上述名称、商标与角色形象的使用权。

## 推理引擎（本仓库驱动的本地推理栈）

| 项目 | 在本项目承担 |
| --- | --- |
| **GPT-SoVITS** — https://github.com/RVC-Boss/GPT-SoVITS | 音色克隆配音（85 个音色：崩铁 / 绝区零 / ATRI / 系统音色） |
| **SenseVoice** — https://github.com/FunAudioLLM/SenseVoice | 本地听写（中/英/日/韩/粤） |
| **sherpa-onnx** — https://github.com/k2-fsa/sherpa-onnx | 听写 ONNX 推理（CPU，RTF 0.04） |
| **llama.cpp**（经 node-llama-cpp 绑定） | LLM 推理后端（Qwen2.5-3B/7B） |
| **Ming-3.0-tts** — https://github.com/inclusionAI/Ming-3.0-tts | 低配 TTS 引擎（已接入，实测质量不达标，默认不启用） |
| **Fish Speech** — https://github.com/fishaudio/fish-speech | 高配上游（本机显存不足，未安装） |
| **IndexTTS** — https://github.com/index-tts/index-tts | 备用 TTS（接口位保留） |

## 应用外壳与工具链

| 项目 | 用途 |
| --- | --- |
| **Electron** — https://github.com/electron/electron | 桌面应用壳 |
| **ws** — https://github.com/websockets/ws | 引擎与界面之间的本地 WebSocket |
| **FFmpeg** — https://github.com/FFmpeg/FFmpeg | 通话/听写音频转码 |
| **node-qrcode** / **pngjs** | 手机扫码配对二维码（引擎侧能力） |
| **Puppeteer** | 成片截帧（引擎侧能力） |
| **PyTorch** — https://github.com/pytorch/pytorch · **Transformers** — https://github.com/huggingface/transformers | 底层依赖 |

各组件许可以其仓库为准。
