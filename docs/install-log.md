# Installation log (reproducible checklist)

**English** · [中文](install-log.zh-CN.md)

Installed: this session · Target directory `E:\Game\Fairy` · Fully offline-capable

## Document Index

- [Components in place and their sizes](#components-in-place-and-their-sizes)
- [Version matrix (verified to work together)](#version-matrix-verified-to-work-together)
- [Measured results](#measured-results)
- [Pitfalls hit and fixed during installation](#pitfalls-hit-and-fixed-during-installation)
- [Regression results (`npx electron . --selftest` → `logs\selftest.json`)](#regression-results-npx-electron----selftest--logsselftestjson)
- [Bugs fixed during debugging](#bugs-fixed-during-debugging)
- [Round 3: community voices / Ming / mobile voice input](#round-3-community-voices--ming--mobile-voice-input)
  - [Community pre-trained character voices (✅ usable)](#community-pre-trained-character-voices--usable)
  - [Ming-3.0-tts 0.5B (⚠️ integrated, quality not acceptable)](#ming-30-tts-05b--integrated-quality-not-acceptable)
  - [Mobile-side voice input (✅ usable)](#mobile-side-voice-input--usable)
  - [Extended regression (9 items all green)](#extended-regression-9-items-all-green)
- [Round 4: Honkai: Star Rail + Zenless Zone Zero voice packs](#round-4-honkai-star-rail--zenless-zone-zero-voice-packs)
  - [Measured](#measured)
  - [Pitfalls hit](#pitfalls-hit)
- [Round 5: faster voice switching + interaction feedback](#round-5-faster-voice-switching--interaction-feedback)
- [Round 6: speech and text sync (sentence streaming + word-by-word reveal)](#round-6-speech-and-text-sync-sentence-streaming--word-by-word-reveal)
- [Not installed (with reasons)](#not-installed-with-reasons)

## Components in place and their sizes

| Path | Contents | Size |
| --- | --- | --- |
| `runtime\python311` | Standalone Python 3.11.9 (npmmirror installer, does not pollute the system PATH) | 6.0 GB (includes torch/transformers etc.) |
| `models\llm` | Qwen2.5-3B-Instruct Q4_K_M (1.9G) + 7B-Instruct Q4_K_M (4.5G, two shards) | 6.4 GB |
| `models\asr\sensevoice` | SenseVoiceSmall int8 ONNX + tokens (sherpa-onnx) | 229 MB |
| `models\tts\gpt-sovits` | GPT-SoVITS v2final: s1bert25hz-5kh ckpt, s2G2333k, bert, hubert, sv | 1.4 GB |
| `engines\GPT-SoVITS` | Upstream source (186 .py + resources, fetched file by file through jsDelivr) | 1.2 GB (includes the G2PW cache) |
| `app\node_modules` | Electron 33.4.11, node-llama-cpp 3.22.3 + CUDA prebuilt package, qrcode, pngjs, puppeteer-core, ws | 1.1 GB |
| Total | | **≈17 GB** |

## Version matrix (verified to work together)

| Component | Version |
| --- | --- |
| Python | 3.11.9 |
| torch / torchaudio | 2.7.1+cu126 (CUDA 12.6, sm_86 works) |
| transformers | 4.57.6 |
| numpy | 1.26.4 (GPT-SoVITS requires <2.0) |
| sherpa-onnx | 2.0.3 |
| onnxruntime | 1.32.0 |
| Electron | 33.4.11 |
| node-llama-cpp | 3.22.3 (+ `@node-llama-cpp/win-x64-cuda@3.22.3`, the version must match the main package) |
| FFmpeg | 9.0.2 (already installed system-wide, reused directly) |
| Chromium engine | reuses the local Edge (Puppeteer downloads nothing extra) |

## Measured results

| Stage | Result |
| --- | --- |
| LLM 3B (37/37 layers offloaded to GPU) | first token ≈2.5s (cold start) / ≈0.5s (warm), steady state **≈120 tok/s**, VRAM 1.84GB |
| LLM 7B (28 layers on GPU + 9 layers on CPU) | loads and runs; after VRAM is reserved for TTS it is no longer fully offloaded |
| ASR SenseVoice int8 | 8.08s Chinese audio → text in **340ms** (RTF 0.04), CPU |
| TTS GPT-SoVITS v2 fp16 | 6.82s audio / **4.27s** inference (RTF 0.63), first load 5–6s, VRAM ≈2.2GB |
| Video rendering | 3 dialogue turns → 1080×1920 MP4 (H.264 + AAC), Puppeteer frame capture + FFmpeg compositing |
| QR pairing | `http://192.168.1.16:7620/?t=…`, a phone on the LAN connects straight to the same model |
| Electron end-to-end self-test | `npx electron . --selftest` → llm/asr/tts/pair, all four green |

## Pitfalls hit and fixed during installation

1. **GitHub throttled** (git protocol 1–12 KB/s, frequent stalls; codeload/ghproxy and other mirrors all 0 B/s)
   → pulled the file tree through the GitHub **API** and fetched files one by one from **fastly.jsdelivr.net** (62 KB/s); cloning uses `scripts/ghfetch.sh` with resumable retries.
2. **HuggingFace unreachable** → everything goes through `hf-mirror.com` (0.4 MB/s); model weights preferably from `modelscope.cn` (32 MB/s).
3. **SenseVoice onnx poisoned by a "resumed" download** (first byte 0) → clean download plus first-byte verification with `scripts/fetch-verify.sh`.
4. **pip pushed the CUDA torch back to the CPU build** (2.15.0+cpu) → pinned versions with `scripts/constraints.txt`, restored via `--force-reinstall --no-deps`.
5. **transformers 4.57 rejects `torch.load` for torch<2.6** (CVE-2025-32434) → upgraded to torch 2.7.1+cu126.
6. **node-llama-cpp CUDA package version mismatch** (3.22.2 vs 3.22.4) → the binary package version must match the main package, rolled back to a paired 3.22.3 install.
7. Hidden dependencies — **jieba_fast / numba / matplotlib / nltk / resampy / onnxruntime** etc. — filled in one by one; `nltk_data` came from the nltk_data repo on jsDelivr (cmudict, punkt, tagger).
8. **G2PW Chinese polyphone model** is pulled automatically from ModelScope on first call (about 640MB).
9. **TTS output is int16-scale float** (±11560) → normalizing to ±1 would clip it into a square wave, so it now normalizes adaptively by peak value.

## Regression results (`npx electron . --selftest` → `logs\selftest.json`)

| Item | Measured |
| --- | --- |
| LLM multi-turn + memory | two turns 16.4s (first token 10.0s, cold start), answered “蓝色” correctly ✅ |
| ASR | 8.08s Chinese → 3.3s (including first load), text fully correct ✅ |
| TTS | gpt-sovits, 5.7s audio, RMS −21.1 dBFS / peak 29162 ✅ |
| Voice library | 4 voices auditioned one by one, all successful (ref 866ms / David 5.9s first load / Huihui 1.1s / Zira …) ✅ |
| Real Chromium playback | `played:true, currentTime:0.61, advanced:true` ✅ |
| Video rendering | 2 turns → MP4 0.18MB ✅ |
| QR pairing | `http://192.168.1.16:7620/?t=…` + PNG QR code ✅ |

## Bugs fixed during debugging

| Symptom | Root cause | Fix |
| --- | --- | --- |
| **The second dialogue turn always throws** `Cannot read properties of undefined (reading 'filter')` | double bookkeeping: a manual `setChatHistory` overrode the session's own history, so the Qwen wrapper received incomplete items | handed history to `LlamaChatSession` and injected the persona via `systemPrompt` |
| No sound | ① “auto read-aloud” is off by default ② output at only −28 dBFS | enabled by default; normalized peak to −1 dBFS (+10 dB) |
| Voice-library modal blank / misaligned | `#vmodal` never got the `#modal` styles; the renderer patch was never actually written to disk | merged the style selectors; rewrote the whole block and verified it with `node --check` |
| QR modal token is `null` | `pair.info()` was read before `await start()` | start first, then read info |
| Two instances report `EADDRINUSE` | port was hard-coded | auto-increments when 7620 is taken (7621…) |
| Main process throws `SyntaxError: Unexpected token ')'` | temporary debug code injected through the shell got mangled by escaping | removed it; added `--ipcprobe` to stub each IPC call and prevent regressions |

## Round 3: community voices / Ming / mobile voice input

### Community pre-trained character voices (✅ usable)

Integration: `models\voices\<name>\{s1.ckpt, s2.pth, ref.wav, ref.txt}`, hot-switched with `init_vits_weights` + `init_t2s_weights`, **auto-detects the v1/v2/v3/v4 architecture**, no restart required.

Installed sample: `ATRI_GPT-SoVITS` (HF, 228MB, Japanese v1). Measured: weight switch 4.2s, 2.6s of audio synthesized normally; switching back to the base model 2.8s.
Download tool: `scripts\dl-sovits-voice.ps1` (goes through hf-mirror, 0.4–1.5MB/s).

### Ming-3.0-tts 0.5B (⚠️ integrated, quality not acceptable)

| Item | Result |
| --- | --- |
| Code (103 files from jsDelivr) / weights (ModelScope 2.9GB) | in place |
| Model load | 3.8s, `sr=44100`, VRAM ≈2GB |
| Generation speed | **0.25 s/step, 12.5 steps per second of audio → RTF≈3** |
| Length | `stop_head` does not converge → a 15-character sentence generates 26–36s; truncated with a heuristic `max_decode_steps` (estimated duration by character count ÷ number of shards) it comes down to 7.2s |
| Intelligibility | **unintelligible**: synthesized audio played back through SenseVoice, text similarity 0.06 |
| transformers 4.46.3 (`runtime\ming-venv`, shares torch via system-site-packages) | turns into “stops instantly” (0.6s), equally unintelligible |

Conclusion: **disabled by default** (`config.json → tts.engine = gpt-sovits`). To push on, the upstream author would have to confirm how the 0.5b checkpoint maps to `stop_head` / AudioVAE in the repo (the repo's `requirements.txt` pins transformers==4.46.3, yet neither version behaves correctly on this machine).

### Mobile-side voice input (✅ usable)

- New endpoint `POST /api/asr?t=<token>` (body is webm/opus): ffmpeg → 16k wav → SenseVoice → returns `{text,lang,ms}`
- Mobile page rewritten: hold to talk (MediaRecorder) → transcription → auto-send to `/api/chat` → play the voice reply
- Measured: 16KB webm → “今天天气不错，我们出去走走吧。” in 2.3s; 401 without a token
- Bug fixed along the way: `ming_server` wrapped only stdout in UTF-8 while stdin stayed cp936 (the main process passes `PYTHONIOENCODING`, but running it standalone garbles Chinese) — fixed as well

### Extended regression (9 items all green)

`npx electron . --selftest` → `logs\selftest.json`: llm / asr / tts / voices / playback / render / pair / **mobile** / **modelVoice**.

## Round 4: Honkai: Star Rail + Zenless Zone Zero voice packs

Unified importer: `app/scripts/install_voice.py` (`list star|zzz` / `star <character...>` / `zzz <speaker...>`)

| Game | Source | Form | Installed |
| --- | --- | --- | --- |
| Honkai: Star Rail | `baicai1145/GPT-SoVITS-STAR` (52 characters) | fine-tuned weights s1.ckpt + s2.pth + reference audio | March 7th, Firefly, Silver Wolf, Jingliu, Acheron (5) |
| Zenless Zone Zero | `simon3000/zenless-voice` (933 speakers, with subtitle json) | in-game voice clips (zero-shot cloning) | Anby, Ellen, Corin, Jane, Lucy, Seth, Pan Yinhu, Pulchra, Ben, Burnice, Grace, Soukaku, Miyabi, Soldier 11, Anton, Piper, Starlight Billy (17) |
| Other | `2DIPW/ATRI_GPT-SoVITS` | fine-tuned weights | ATRI (1) |

The 17 Zenless Zone Zero voices are the **playable characters** that could be confirmed in the dataset (the remaining 900+ are NPCs/mobs,
excluded by size + keywords; the full candidate list is in `logs\zzz-install-list.txt`, just append by name). Cloned voices take **5.0 MB** in total.

Three self-healing behaviors of the importer:
- reference audio must be **3–10 seconds** (a GPT-SoVITS hard limit), out-of-range picks are re-selected automatically
- when no single clip qualifies, it automatically **concatenates** the longest few (subtitles joined with “；”)
- when a pack has **no subtitles**, it calls the local SenseVoice to **transcribe automatically** (e.g. Piper, Soldier 11)

### Measured

- Full audition: **all 85/85 voices produce sound** (`app/scripts/test-all-voices.mjs`)
- Model voice switching: 3.7–6.6s (including weight hot-loading); cloned voices: 2.0–3.2s
- Disk: `models\voices` 1.4GB (6 model voices) + `voices` 5.0MB (17 Zenless Zone Zero + 4 system voices)

### Pitfalls hit

| Problem | Cause | Fix |
| --- | --- | --- |
| Zenless Zone Zero download 401 | the dataset requires the `/datasets/` prefix | fixed the URL |
| Some zips “not a zip file” | the mirror returns 404 (HTML) for the `1-10` directory, while `11-500` holds the real files | when parsing speakers, prefer the `11-500` group to avoid getting the 404 page |
| Large packs break halfway | urllib has no retry | added Range-based resume + 3 retries + integrity verification |
| Empty directories left behind | failed extraction leaves empty folders | delete empty directories after import, then retry the install |
| Garbled Chinese filenames | the zip uses GBK, decoded as cp437 | `name.encode('cp437').decode('gbk')` |

## Round 5: faster voice switching + interaction feedback

Problem: the UI looks frozen while switching voices, and the log shows 4–8 “switching voice…” entries for a single action.

Two root causes:
1. **No feedback** → users think it did not take effect and click repeatedly; every click queues another 1.2-second weight load (8 clicks ≈ 10 seconds, the more you click the slower it gets)
2. **Every switch reloads s1.ckpt(148MB) + s2.pth(81MB)**, and switching back to a cloned voice reloads the base model once more

Fixes:
- `tts_server.py` gained a model cache: `MODEL_CACHE[(s1,s2)] = (t2s, vits, scalar config snapshot)`, LRU of 8;
  a hit only swaps pointers → **0–1 ms**; the base model is cached too, so switching back to a clone is instant as well
- **background TTS warm-up** 2.5 seconds after app start (the 3–4 second first-start cost is paid up front)
- UI: waiting layer (list greyed out + spinner + live seconds) → on success the modal **closes automatically** + a top toast (with elapsed time), plus a **guard against repeated clicks**

Measured (`app/scripts/bench-switch.mjs`):

```
start + base model           23433ms (first launch only)
A cold load                   1095ms
B cold load                   1213ms
A again (cached)                 0ms
B again (cached)                 1ms
back to base model (cached)      0ms
```

Note: `deepcopy(tts.configs)` runs into non-leaf torch tensors, so it now **snapshots scalar fields only**
(version/filter_length/sampling_rate/hop_length/win_length/n_speakers/semantic_frame_rate/
use_vocoder/weight paths/hz/max_sec/languages + is_v2pro).

## Round 6: speech and text sync (sentence streaming + word-by-word reveal)

Problem: the text is done in 0.2 seconds, but the voice waits for the whole paragraph to be synthesized (6–10 seconds) before it plays — the two are completely out of sync.

Approach:
- `TtsClient.splitSentences()` splits by sentence (≤30 characters, long sentences split further at commas, overly short fragments merged)
- `TtsClient.speakStream()` synthesizes sentence by sentence and calls back after each one (`main.js`'s `tts:stream` IPC pushes `tts:segment` events)
- the renderer **plays while receiving**: playback starts as soon as the first sentence lands, and during playback `requestAnimationFrame` maps
  `audio.currentTime / audio.duration` to “characters revealed”, producing a **word-by-word reveal**
- the bubble structure became `<bubble><span class="txt"></span></bubble>`, so meta (first token / elapsed) is no longer wiped by the per-character refresh
- new messages / session switches bump `speakSid++` to invalidate the previous queue, so two audio streams never overlap

Regression: `--selftest` still 9/9 green (tts 333491ms includes the streaming read-aloud, modelVoice 11s).

## Not installed (with reasons)

| Component | Reason |
| --- | --- |
| Fish Speech | high-end upstream, needs ≥8GB VRAM; a 6GB card OOMs, kept in the acknowledgements only |
| Ming-3.0-tts / IndexTTS weights | backup engines, the interface slot is reserved (`config.json → tts.engine`), pull them with `scripts\dl-optional.ps1` when needed |
| pyopenjtalk | needs a C++ build on Windows, so Japanese segmentation is not enabled; Chinese/English dubbing is unaffected |
| CUDA Toolkit | not needed: torch / node-llama-cpp both ship their own runtime |
