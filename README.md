# Fairy Ⅲ · H.D.D

**English** · [中文](README.zh-CN.md)

A **dual-mode local assistant** in the *Zenless Zone Zero* "Fairy" style: info mode + call mode, with all
inference running on the local machine (LLM · dictation ASR · voice-cloning TTS), wrapped in an H.D.D terminal UI.

> One project ships it all: engine service + Electron UI + model resources + packaging scripts + IDEA run configurations.

[![License: Apache 2.0](https://img.shields.io/github/license/lsw54125/fairy-hdd)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?logo=windows&logoColor=white)](#known-limitations)
[![Docs: 中 / EN](https://img.shields.io/badge/docs-%E4%B8%AD%20%2F%20EN-2ea44f)](docs/IDEA.md)
[![docs](https://github.com/lsw54125/fairy-hdd/actions/workflows/docs.yml/badge.svg)](https://github.com/lsw54125/fairy-hdd/actions/workflows/docs.yml)

```
┌────────────────────────────────────────────────────────────────────────┐
│ main.js / desktop/  Electron UI (info mode + call mode)                │
│   Info mode:        session list / bubbles / hold-to-talk              │
│   Call mode:        VAD auto turn-taking / barge-in / waveform /       │
│                     word-by-word subtitles                             │
└──────────────────────────────┬─────────────────────────────────────────┘
                               │ WebSocket  ws://127.0.0.1:7801/ws
┌──────────────────────────────▼─────────────────────────────────────────┐
│ engine/server.mjs   Engine service (standalone process, auto-launched) │
│   engine/lib/*.mjs  LLM / ASR / TTS client wrappers                    │
│   engine/py/*.py    Python sidecar (sherpa-onnx / SoVITS)              │
└──────────────────────────────┬─────────────────────────────────────────┘
                               │
                               runtime/python311 · models · engines · voices
```

![Startup splash screen: eye emblem, triple pulse rings, scanline, progress bar](docs/splash.png)

*Startup splash (Chinese UI text): “initializing inference stack…” → “loading voice library · 85 voices…” → “connecting to the local engine…”*

## Document Index

- [Quick Start](#quick-start)
- [Packaging into an EXE Installer](#packaging-into-an-exe-installer)
- [Opening in IntelliJ IDEA](#opening-in-intellij-idea)
- [Splash Animation](#splash-animation)
- [Icon](#icon)
- [Features](#features)
- [Documents](#documents)
- [Known Limitations](#known-limitations)
- [License](#license)

## Repository Layout

```
Fairy/
├─ main.js                    Electron main process (window / auto-launch engine / resource self-check / test hooks)
├─ preload.cjs                exposes the persona and the engine address
├─ desktop/                   UI
│  ├─ index.html  style.css  app.js
│  └─ persona/                Fairy-DSH persona JSON (Apache-2.0 attribution)
├─ engine/
│  ├─ server.mjs              engine service (WS + /health + /avatar)
│  ├─ lib/                    llm.mjs · asr.mjs · tts.mjs · voices.mjs · config.mjs …
│  └─ py/                     asr_server.py · tts_server.py · ming_server.py
├─ scripts/
│  ├─ engine/                 engine-side diagnostics (test tone, benchmarks, weight probing)
│  ├─ desktop/                UI-side probes (name/memory/interrupt/layout) + start.ps1
│  ├─ check-models.mjs        resource self-check
│  ├─ setup-resources.ps1     one-shot fetch of models / engines / runtime
│  └─ fetch*.sh pdl.sh …      China-mirror download helpers
├─ runtime/                   Python 3.11 (standalone, does not pollute the system)
├─ models/                    llm / asr / tts weights
├─ engines/GPT-SoVITS/        TTS source (pretrained_models symlinked to models/tts/gpt-sovits)
├─ voices/                    cloned voices (with avatars/ portraits inside)
├─ logs/ exports/ dist/       logs / renders / installers
├─ electron-builder.config.cjs
└─ .idea/runConfigurations/   IDEA run configurations (engine / UI / packaging)
```

## Quick Start

```powershell
git clone https://github.com/lsw54125/fairy-hdd.git
cd fairy-hdd           # or wherever you cloned it
npm install            # first run (electron / electron-builder / node-llama-cpp)
npm run check          # resource self-check
npm run engine         # terminal A: engine service (7801)
npm start              # terminal B: UI
```

After packaging you do **not** need to run `npm run engine` separately — the main process automatically launches the engine with Electron's built-in Node.

> **The repository contains code and docs only** (~1.5MB). `models/` `engines/` `runtime/` `voices/` are not committed because of size and copyright:
> fetch the models with `npm run setup`, and put the voices back yourself as `voices/<character name>.wav` + `<character name>.txt`.

## Packaging into an EXE Installer

```powershell
# program only (~380MB installer, the target machine needs models on first run)
npm run dist

# with models (~18GB, a complete offline installer, takes a long time)
npm run dist:full

# portable build (no install directory)
npm run dist:dir
```

Output: `dist\FairyHDD-1.0.0-x64.exe` (NSIS installer, install directory selectable, desktop shortcut created).

| Mode | What it contains | What the target machine needs |
| --- | --- | --- |
| `dist` | program + engine + Python runtime | models (`npm run setup` download, ~3.5GB) |
| `dist:full` | everything (models / engines / voices) | nothing (works offline) |

## Opening in IntelliJ IDEA

See [`docs/IDEA.md`](docs/IDEA.md). 3 run configurations are built in:

| Configuration | What it does |
| --- | --- |
| **Fairy Engine Service (7801)** | runs `engine/server.mjs` directly |
| **Fairy UI (Electron)** | `npm run start` |
| **Fairy Package EXE Installer** | `npm run dist` |

## Splash Animation

At startup a frameless H.D.D panel pops up first: eye emblem + triple pulse rings + scanline + progress bar + line-by-line boot text
("Initializing inference stack…" → "Loading voice library · 85 voices…" → "Connecting to the local engine…"),
for at least 2.2 seconds, then waits for the engine to be ready (max 6 seconds) and **fades out** before showing the main window.

| Need | Command |
| --- | --- |
| Normal start (with the animation) | `npm start` |
| Skip the animation | `npm start -- --no-splash` |
| Capture the animation only | `npx electron . --shot-splash` → `logs/splash.png` |

Source file: `desktop/splash.html` (pure HTML/CSS, no dependencies; `window.fadeOut()` is called by the main process).

## Icon

Both the installer and the app exe use the Fairy eye emblem (H.D.D style: dark blue rounded square + cyan eye shape + scanline + outer glow).

```
build/icon.svg      source file (vector; edit colors/shapes directly)
build/icon.ico      multi-size ICO (256/128/64/48/32/16)
npm run icon        regenerate (Electron render → ffmpeg resize → pack ICO)
```

At packaging time `afterPack` writes the icon into `Fairy HDD.exe` with rcedit (`signAndEditExecutable: false`
works around winCodeSign's symlink permission problem, which is why the icon is burned in separately); the NSIS installer icon is set by `nsis.installerIcon`.

## Features

- **Info mode**: session list / bubbles / hold-to-talk / voice library (85 voices) / avatar follows the voice / name follows the voice
- **Call mode**: energy VAD auto segmentation (700ms of silence), barge-in, realtime waveform, two-line subtitles, call timer
- **Speech and text in sync**: sentence-by-sentence streaming synthesis; text appears **word-by-word** following audio progress (never rewinds)
- **Voice**: GPT-SoVITS zero-shot cloning + hot-swapping Honkai: Star Rail / Zenless Zone Zero fine-tuned weights (LRU cache, repeated switches 0–1ms)
- **Mobile**: QR-code pairing; type or use hold-to-talk directly in a phone browser

Measured (RTX 3060 Laptop 6GB): LLM first token 45ms, dictation RTF 0.04, TTS first sentence ≈2.3s, call first sound 1.5–3s.

## Documents

- [`docs/LEARNING.md`](docs/LEARNING.md) — learning guide: from reading the code to modifying and extending it
- [`docs/IDEA.md`](docs/IDEA.md) — opening / running / packaging in IDEA
- [`docs/install-log.md`](docs/install-log.md) — install log, version matrix, pitfalls and fixes
- [`docs/hardware-profile.md`](docs/hardware-profile.md) — hardware profile and selection rationale
- [`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md) — open-source acknowledgements (Fairy-DSH persona, Apache-2.0 attribution)
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — dev setup, style rules, bilingual docs requirement
- [`README-desktop.md`](README-desktop.md) — early UI-side notes (historical document)

Each of these docs has a Chinese counterpart named `*.zh-CN.md`.

## Known Limitations

- Call mode uses **half-duplex barge-in** (threshold based); use headphones when playing loudly through speakers; WebRTC AEC is not wired in
- With 6GB of VRAM the LLM + TTS resident set is ~4.3GB, so only one front end is recommended at a time
- The installer is unsigned (no certificate), so Windows may warn about an "unknown publisher"

## License

The code is released under the **Apache License 2.0**; the full text is in [`LICENSE`](LICENSE), copyright notices are in [`NOTICE`](NOTICE).
A non-normative Chinese reference translation is provided in [`LICENSE.zh-CN.md`](LICENSE.zh-CN.md) — where the two differ, the English text prevails.

| Scope | License |
| --- | --- |
| Code and docs in this repository | Apache-2.0 |
| `desktop/persona/` persona assets (from Fairy-DSH) | Apache-2.0 (Chengzhibense, see `desktop/persona/NOTICE-Fairy-DSH.txt`) |
| Names such as "Fairy" and "Zenless Zone Zero" and character likenesses | owned by miHoYo / HoYoverse, **not** covered by this license |

The repository does not include original game assets, model weights, inference runtimes or voice reference audio; see [`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md).
