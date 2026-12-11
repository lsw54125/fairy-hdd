# Open-source acknowledgements

**English** · [中文](ACKNOWLEDGEMENTS.zh-CN.md)

## Persona and visual references

| Project | Purpose | Licence |
| --- | --- | --- |
| **Fairy-DSH** — https://github.com/Chengzhibense/Fairy-DSH | Fairy persona assets (`fairy_personality.json` / `fairy_speech_style.json` / `fairy_canon.json` / `fairy_world_view.json` / `fairy_anti_fanon.json` / `fairy_relationships.json`), H.D.D terminal visual direction | **Apache-2.0**, see `desktop/persona/` for LICENSE, NOTICE, TRADEMARKS and THIRD_PARTY_NOTICES |

> Persona assets are synced verbatim from upstream `main` @ `d639887` (2026-08-29) and verified file-by-file with sha256.
> `fairy_relationships.json` is shipped as-is but **not** wired into `buildPersona()`: its `owner` labels include「主人」,
> which contradicts this project's rule that Fairy always addresses the user as「绳匠」.
| **AssassinVIX/fairy-zzz-plugin** — https://github.com/AssassinVIX/fairy-zzz-plugin | Early implementation of the H.D.D theme (visual reference) | MIT |
| **SkyWingDN/dsh-fairy-zzz** — https://github.com/SkyWingDN/dsh-fairy-zzz | Integrated and optimised version of the two above (visual reference) | see the repository |

> The names and character designs associated with "Zenless Zone Zero" and "Fairy" are copyrighted by miHoYo / HoYoverse.
> This project contains no original game assets; the Apache-2.0 licence **does not grant** any right to use those names, trademarks or character designs.

## Inference engines (the local stack this repo drives)

| Project | Role in this project |
| --- | --- |
| **GPT-SoVITS** — https://github.com/RVC-Boss/GPT-SoVITS | Voice-cloned speech (85 voices: Honkai: Star Rail / Zenless Zone Zero / ATRI / system voices) |
| **SenseVoice** — https://github.com/FunAudioLLM/SenseVoice | Local dictation (Chinese / English / Japanese / Korean / Cantonese) |
| **sherpa-onnx** — https://github.com/k2-fsa/sherpa-onnx | Dictation ONNX inference (CPU, RTF 0.04) |
| **llama.cpp** (through the node-llama-cpp bindings) | LLM inference backend (Qwen2.5-3B/7B) |
| **Ming-3.0-tts** — https://github.com/inclusionAI/Ming-3.0-tts | Low-spec TTS engine (integrated, but measured quality fell short, so it is disabled by default) |
| **Fish Speech** — https://github.com/fishaudio/fish-speech | High-spec upstream (not enough local VRAM, not installed) |
| **IndexTTS** — https://github.com/index-tts/index-tts | Spare TTS (interface slot reserved) |

## App shell and toolchain

| Project | Purpose |
| --- | --- |
| **Electron** — https://github.com/electron/electron | Desktop app shell |
| **ws** — https://github.com/websockets/ws | Local WebSocket between the engine and the UI |
| **FFmpeg** — https://github.com/FFmpeg/FFmpeg | Audio transcoding for calls and dictation |
| **node-qrcode** / **pngjs** | Phone pairing QR code (engine-side capability) |
| **Puppeteer** | Frame capture from finished video (engine-side capability) |
| **PyTorch** — https://github.com/pytorch/pytorch · **Transformers** — https://github.com/huggingface/transformers | Underlying dependencies |

Each component is licensed per its own repository.
