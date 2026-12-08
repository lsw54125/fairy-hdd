# Hardware profile and selection rationale

**English** · [中文](hardware-profile.zh-CN.md)

Collected: measured during this installation (`Win32_ComputerSystem` / `nvidia-smi` / bandwidth probes)

## Machine

| Item | Value |
| --- | --- |
| Model | LENOVO 82JQ (Legion 5 series) |
| CPU | AMD Ryzen 7 5800H (8C/16T) |
| Memory | 30.0 GB available (32GB physical) |
| GPU | NVIDIA RTX 3060 Laptop **6144 MiB** (sm_86, driver 617.42) |
| Integrated GPU | AMD Radeon Graphics (shared 4GB reported value, unusable for CUDA) |
| Disk | E: 228 GB free (the drive this project lives on), C: 47 GB free |
| Existing toolchain | Node 25.2.1, Git 2.54, FFmpeg 9.0.2, Edge |
| Missing | Python (WindowsApps stub), Ollama, CUDA Toolkit |

## VRAM budget (6GB is the single hard constraint throughout)

| Purpose | Footprint | Trade-off |
| --- | --- | --- |
| LLM 3B Q4_K_M (37/37 layers) | ≈1.9GB + KV 0.4GB | Default tier, measured 120 tok/s |
| LLM 7B Q4_K_M (28 layers on GPU) | ≈3.6GB + KV 0.6GB | Quality tier, the remaining layers run on CPU |
| GPT-SoVITS v2 (fp16) | ≈2.0–2.4GB | Coexists with 3B without pressure; fully on GPU alongside 7B it OOMs |
| Conclusion | 3B + SoVITS resident together ≈ 4.7GB ✅ | On the 7B tier, TTS is better run on its own or with fewer layers |

In `app/lib/llm.mjs`, `gpuLayersFor()` computes how many of the 7B layers fit on the GPU by "reserving 2.3GB for TTS" (about 75% of the 37 layers).

## Component keep/drop decisions

| Component | Decision | Reason |
| --- | --- | --- |
| SenseVoice + sherpa-onnx | **Install** (CPU) | int8 model is 228MB, RTF≈0.04, no VRAM cost, high Chinese accuracy |
| GPT-SoVITS v2 | **Install** (GPU fp16) | Zero-shot cloning, runs in 6GB; v2final weights total 1.25GB |
| Qwen2.5-3B / 7B Q4_K_M | **Install** | llama.cpp's most stable quantization tier at 6GB |
| Ming-3.0-tts 0.5B | Reserved | 2.8GB weights, kept as the "even lower spec" fallback, interface already in place |
| IndexTTS | Reserved | Backup engine, weights and interface slot already left open |
| Fish Speech | **Do not install** | Higher-end upstream, doesn't fit in 6GB VRAM, kept for credits only |
| FFmpeg / Puppeteer / Electron / node-qrcode / pngjs | **Install** | FFmpeg already on the system; Puppeteer reuses the local Edge, so no Chromium download |

## Measured network (determined the whole install strategy)

| Target | Speed | Action |
| --- | --- | --- |
| `modelscope.cn` | **32 MB/s** | All weights come from here |
| `mirrors.nju.edu.cn/pytorch/whl/cu121` | **38 MB/s** | torch 2.5.1+cu121 |
| `registry.npmmirror.com` | **8 MB/s** | npm / Electron / Python installers |
| `fastly.jsdelivr.net` | 62 KB/s | Fetching GitHub sources file by file |
| `hf-mirror.com` | 0.24–0.44 MB/s | SenseVoice onnx (228MB, about 9 minutes) |
| `github.com` git protocol | 1–12 KB/s, drops often | **Give up**, only use its API to list the file tree |
| `huggingface.co` | Unreachable | Must go through hf-mirror |
| `ghproxy/ghfast/kkgithub/bgithub` etc. | 0 B/s across the board | Unusable |
