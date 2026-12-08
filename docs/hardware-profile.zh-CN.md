# 硬件画像与选型依据

[English](hardware-profile.md) · **中文**

采集时间：本次安装时实测（`Win32_ComputerSystem` / `nvidia-smi` / 带宽探针）

## 机器

| 项 | 值 |
| --- | --- |
| 机型 | LENOVO 82JQ（Legion 5 系列） |
| CPU | AMD Ryzen 7 5800H（8C/16T） |
| 内存 | 30.0 GB 可用（32GB 物理） |
| GPU | NVIDIA RTX 3060 Laptop **6144 MiB**（sm_86，驱动 617.42） |
| 内置 GPU | AMD Radeon Graphics（共享 4GB 报告值，不能用于 CUDA） |
| 磁盘 | E: 剩 228 GB（本项目所在盘），C: 剩 47 GB |
| 已有工具链 | Node 25.2.1、Git 2.54、FFmpeg 9.0.2、Edge |
| 缺失 | Python（WindowsApps 占位）、Ollama、CUDA Toolkit |

## 显存预算（6GB 是全场唯一硬约束）

| 用途 | 占用 | 取舍 |
| --- | --- | --- |
| LLM 3B Q4_K_M（37/37 层） | ≈1.9GB + KV 0.4GB | 默认档，实测 120 tok/s |
| LLM 7B Q4_K_M（28 层上卡） | ≈3.6GB + KV 0.6GB | 画质档，剩余层走 CPU |
| GPT-SoVITS v2（fp16） | ≈2.0–2.4GB | 与 3B 共存无压力；与 7B 全量上卡会 OOM |
| 结论 | 3B + SoVITS 同驻 ≈ 4.7GB ✅ | 7B 档时 TTS 建议单独使用或降层 |

`app/lib/llm.mjs` 里 `gpuLayersFor()` 按"给 TTS 预留 2.3GB"计算 7B 的可上卡层数（37 层的约 75%）。

## 组件去留判定

| 组件 | 判定 | 理由 |
| --- | --- | --- |
| SenseVoice + sherpa-onnx | **装**（CPU） | int8 模型 228MB，RTF≈0.04，不占显存，中文准确率高 |
| GPT-SoVITS v2 | **装**（GPU fp16） | 零样本克隆，6GB 可跑；v2final 权重共 1.25GB |
| Qwen2.5-3B / 7B Q4_K_M | **装** | llama.cpp 在 6GB 上最稳的量化档 |
| Ming-3.0-tts 0.5B | 预留 | 权重 2.8GB，作为"再低配"退路，接口已留 |
| IndexTTS | 预留 | 备份引擎，权重与接口位已留 |
| Fish Speech | **不装** | 高配上游，6GB 显存不足，仅致谢保留 |
| FFmpeg / Puppeteer / Electron / node-qrcode / pngjs | **装** | 系统已有 FFmpeg；Puppeteer 复用本机 Edge 免下载 Chromium |

## 网络实测（决定了整套安装方式）

| 目标 | 速度 | 处置 |
| --- | --- | --- |
| `modelscope.cn` | **32 MB/s** | 所有权重走这里 |
| `mirrors.nju.edu.cn/pytorch/whl/cu121` | **38 MB/s** | torch 2.5.1+cu121 |
| `registry.npmmirror.com` | **8 MB/s** | npm / Electron / Python 安装包 |
| `fastly.jsdelivr.net` | 62 KB/s | GitHub 源码逐文件取 |
| `hf-mirror.com` | 0.24–0.44 MB/s | SenseVoice onnx（228MB，约 9 分钟） |
| `github.com` git 协议 | 1–12 KB/s、常断 | **放弃**，仅用其 API 列文件树 |
| `huggingface.co` | 不可达 | 必须走 hf-mirror |
| `ghproxy/ghfast/kkgithub/bgithub` 等 | 全部 0 B/s | 不可用 |
