# Learning guide: from understanding to modifying to adding features

**English** · [中文](LEARNING.zh-CN.md)

This document is written for people who want to **read this project and then change it**. It is
organized in the order **read → modify → build**, and every stage has an explicit time box, the
files to read (with line numbers), the hands-on practice, and a one-sentence acceptance criterion.

> If you only want to run it, the "Quick Start" section of [`../README.md`](../README.md) is enough;
> if you want to change something, start at **stage 1** below.

## Document Index

- [1. Project overview](#1-project-overview)
- [2. Syntax map](#2-syntax-map)
- [3. Code map (with line numbers)](#3-code-map-with-line-numbers)
- [4. Learning path (5 stages)](#4-learning-path-5-stages)
- [5. Exercise handbook](#5-exercise-handbook)
- [6. Debugging handbook](#6-debugging-handbook)
- [7. Modification workflow](#7-modification-workflow)
- [8. Learning resources](#8-learning-resources)
- [9. Beginner pitfalls](#9-beginner-pitfalls)

## 1. Project overview

Scale (measured): JS/HTML/CSS **6,717 lines** (35 `.mjs` + 5 `.js`) · Python **1,583 lines** ·
PowerShell **390 lines** · largest single file `desktop/app.js` at 804 lines. That is a size one
person can read end to end.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ desktop/          renderer (plain JS, no framework, no build)                │
│   index.html / style.css / app.js / splash.html                              │
└──────────────┬───────────────────────────────────────────────────────────────┘
               │ WebSocket  ws://127.0.0.1:7801/ws   ← JSON, routed by the t field
┌──────────────▼───────────────────────────────────────────────────────────────┐
│ engine/server.mjs  engine service (separate process, launched by main.js)    │
│   lib/llm.mjs       node-llama-cpp + CUDA (Qwen2.5 3B / 7B)                  │
│   lib/asr.mjs       sherpa-onnx (SenseVoice, CPU)                            │
│   lib/tts.mjs       GPT-SoVITS zero-shot cloning + voice hot-swap            │
│   lib/voices.mjs    scans voices/, avatars, current-voice persistence        │
│   lib/pair.mjs      phone QR pairing (local HTTP + one-time token)           │
│   lib/render.mjs    Puppeteer video rendering                                │
│   lib/selftest.mjs  end-to-end self-check                                    │
│   py/*.py           Python sidecar: line-delimited JSON over stdin/stdout    │
└──────────────────────────────────────────────────────────────────────────────┘
```

| Layer | Main files | Language | What it uses |
| --- | --- | --- | --- |
| UI | `desktop/app.js` `style.css` `index.html` | plain JS (ES modules) | WebSocket, getUserMedia, MediaRecorder, AudioContext, AnalyserNode, canvas, requestAnimationFrame |
| Main process | `main.js` `preload.cjs` | Electron + Node | child_process, fs, frameless window, screenshot hook, IPC |
| Engine | `engine/server.mjs` `engine/lib/*.mjs` | Node (ESM) | ws, http, crypto, readline, Buffer/base64 |
| Inference | `engine/lib/llm.mjs` `asr.mjs` `tts.mjs` | Node driving native libraries/subprocesses | node-llama-cpp (CUDA), sherpa-onnx, GPT-SoVITS |
| Sidecar | `engine/py/*.py` | Python 3.11 | subprocess, sys.stdin/stdout, numpy, torch, soundfile |
| Tooling | `scripts/**` | Node + Python + PowerShell | self-check, benchmarks, avatar import, packaging, docs validation |

## 2. Syntax map

### JS (what this project actually uses; occurrence counts in parentheses)

| Syntax | Where you see it | Why it matters |
| --- | --- | --- |
| `async function` / `await` (18 / 167) | almost all I/O: loading models, calling the WS, waiting on child processes | the foundation of async across the whole project |
| Arrow functions `=>` (324) | callbacks, `const sleep = (ms) => new Promise(...)` | there are more callbacks here than `await`s |
| Template strings | logs and UI text | `` `first token ${ms}ms` `` |
| Destructuring + default parameters | `engine/lib/llm.mjs:112` `ask(question, { onChunk, onDone } = {})` | the standard shape when arguments are optional |
| Optional chaining `?.` / nullish coalescing `??` (62 / 18) | `maxTokens ?? cfg.llm.maxTokens` | config fallbacks |
| Spread `...` (40) | merging config, passing arguments through | saves a pile of assignments |
| `class` + `static` (4 / 1) | `LlmClient` in `llm.mjs`, `TtsClient` in `tts.mjs` | all three engine-side clients are classes |
| `Map` as a cache | voice hot-swapping in `engine/lib/voices.mjs` | the source of the 0–1ms on repeated switches |
| **Promise serialization** | `engine/server.mjs:38` `let chatChain = Promise.resolve()` | queues concurrent requests; this is the fix for the "first bubble spins forever" bug |
| Callback-style streaming API | `onChunk` / `onSegment` | streaming output doesn't await the whole thing, it pushes as it arrives |

### Browser APIs

`new WebSocket(...)` for bidirectional JSON · `navigator.mediaDevices.getUserMedia({ audio })` to get
the microphone · `new MediaRecorder(...)` to record webm · `AudioContext + createMediaStreamSource +
AnalyserNode` to compute loudness for VAD · `canvas + requestAnimationFrame` to draw the waveform ·
`<audio>` + `Blob`/`URL.createObjectURL` to play TTS segments · `fetch("/avatar?name=…")` to fetch
avatars.

### Node APIs

`child_process.spawn` launches the engine and Python · `execFile` calls ffmpeg · `http.createServer`
serves `/health` `/avatar` · `readline` reads child-process output line by line · `crypto.randomBytes`
generates the phone pairing token · `Buffer.from(base64)` moves audio around.

### Python

The **line-delimited JSON** protocol is the single most instructive thing here: read one line,
process it, write one line back — see `engine/py/asr_server.py` (113 lines, readable in one sitting).
The rest is `subprocess`, `numpy`, `torch`, `soundfile`, `argparse`.

### PowerShell

`param()` parameter blocks · `Start-Process` to launch in the background · `Invoke-RestMethod` to
probe `/health` · `Split-Path -Parent $PSScriptRoot` to derive the repo root from the script location
(every script in this project locates itself this way instead of hard-coding paths).

## 3. Code map (with line numbers)

### Text chain (the key to understanding the project)

```
desktop/index.html                     input box / send button / bubble container
desktop/app.js:39   onMessage()        registers the message callback
desktop/app.js:43   send()             sends {t:"chat", text}
desktop/app.js:53   connect()          new WebSocket + onmessage dispatch
engine/server.mjs:197 switch (msg.t)   protocol routing (ping/status/voices/activate/persona/stop/chat/asr)
engine/server.mjs:235 case "chat"      take the lock, enter chatChain → llm.ask()
engine/server.mjs:183 send()           replies {t:"token"} / {t:"reply"} / {t:"done"}
engine/lib/llm.mjs:112 ask()           onChunk streams tokens out
desktop/app.js:264  converse()         consumes the stream, writes bubbles, drives TTS
```

### Voice chain

```
desktop/app.js:603 startVadLoop()     AnalyserNode computes RMS → decide speaking/silence
desktop/app.js:496 callState.threshold  silence threshold 0.022 (raised to 0.055 while she talks, see :609)
desktop/app.js:627 > 700ms of silence  decides the sentence is over → endUtterance() :659
engine/lib/asr.mjs                    WS {t:"asr"} → Python asr_server.py
engine/lib/tts.mjs:183 splitSentences splits into sentences of ≤16 chars (the sooner the first one, the better)
engine/lib/tts.mjs:210 speakStream()   synthesizes sentence by sentence, onSegment callback (base64 + duration)
desktop/app.js:211 playSegment()      playback + word-by-word reveal driven by playback progress
```

### Other key points

| Location | Purpose |
| --- | --- |
| `main.js:20 engineAlive()` / `:40 ensureEngine()` | the main process probes liveness and auto-launches the engine (so a packaged build needs no manual `npm run engine`) |
| `main.js:100 buildPersona()` | assembles the persona JSON into a system prompt |
| `main.js:141 createSplash()` | frameless startup animation, fades out once the engine is ready |
| `engine/lib/llm.mjs:63 gpuLayersFor()` | computes how many 7B layers fit on the GPU within the VRAM budget (6GB is a hard constraint) |
| `engine/lib/tts.mjs:82 _spawn()` | the standard way to launch the Python TTS service |
| `engine/lib/voices.mjs` | scans `voices/`, matches avatars, persists the current voice |
| `engine/lib/pair.mjs` | phone QR pairing: local HTTP + one-time token |
| `scripts/check-docs.mjs` | 108 lines, the best template for "writing a tool script" (BOM/anchor/link validation) |

## 4. Learning path (5 stages)

### Stage 0 · Get the environment running (half a day, no code changes)

- Read "Quick Start" in `README.md` → `npm install` → `npm run check` → `npm run engine` + `npm start`
- Know how to read the logs: `logs/llm.log` (model load/inference), `tts.log` (synthesis), `asr.log`
  (dictation), `start.log` (main process)
- **Acceptance**: you can state "the engine is a background process, the UI is the front end, and the
  two talk over a WebSocket on port 7801"

### Stage 1 · Trace the text chain (1–2 days) ★ the most important

Read the files in the "Text chain" table above one by one, **looking at only one function per file** —
don't read them cover to cover. Focus on those 40 lines at `engine/server.mjs:235-280`: the complete
path one chat takes from arriving to being dispatched out.

- Learn: ESM import/export, async/await, callback-style streaming, the WS message protocol
- **Acceptance**: you can draw the 6 hops of one conversation on paper and say what problem
  `chatChain` solves

### Stage 2 · Trace the voice chain (2–3 days)

Read along the "Voice chain" table. Two things matter most:

1. **VAD is pure math**: it is not a recognition model, it just measures how long loudness stays above
   the threshold and how long the silence lasts before a sentence counts as finished
2. **The word-by-word reveal is computed from audio playback progress**: it is not a typing animation
   (see how `playSegment` takes the larger of two progresses: `audio.currentTime` and
   "characters / 12 chars per second")

- Learn: base64 audio, child-process stdin/stdout, streaming synthesis, AudioContext
- **Acceptance**: you can explain "why the text appears word by word along with the sound instead of
  arriving all at once"

### Stage 3 · Able to modify (about a week)

Do the 5 micro exercises in section 5. Principle: **change one constant at a time**, observe the
result, then change it back and compare.

- **Acceptance**: you can locate "which file and which line this number lives in" yourself and predict
  what happens when it goes up or down

### Stage 4 · Able to add features (1–2 weeks)

Four steps up: "front-end only" → "add a protocol message" → "add a back-end capability" → "add a
Python sidecar"; see the advanced exercises in section 5.

- **Acceptance**: you can add a small feature with a button, a protocol message and back-end logic from
  scratch, and write it into a PR description

### Stage 5 · Engineering (optional)

`electron-builder.config.cjs` packaging → `npm run dist` → the CI flow in `.github/workflows/docs.yml`
→ the style of `scripts/check-docs.mjs` → the commit conventions in
[`../CONTRIBUTING.md`](../CONTRIBUTING.md).

## 5. Exercise handbook

### Micro exercises (visible effect immediately, zero risk)

| # | Exercise | Where to change | Expected / observed |
| --- | --- | --- | --- |
| 1 | TTS sentence splitting 16 chars → 24 chars | `engine/lib/tts.mjs:183` | first sentence comes sooner, but there are fewer pauses between sentences and the tone is more "all in one breath" |
| 2 | More sensitive call VAD | the `0.022` at `desktop/app.js:496` | quiet speech triggers too, but noisy environments cause false positives |
| 3 | Silence detection 700ms → 400ms | `desktop/app.js:627` | she answers sooner, but a breath mid-sentence gets cut into two sentences |
| 4 | Change the theme color | the color variables at the top of `desktop/style.css` | the whole UI palette changes (including the glow on the call page) |
| 5 | Change the persona | `main.js:100 buildPersona()` and `desktop/persona/*.json` | her speaking style, forms of address and sentence length change |

Before doing an exercise run `git switch -c try/xxx`; if you break something, `git checkout .` rolls
it back in one step.

### Advanced exercises (easy to hard)

**A. Front-end only: add an "export conversation as .txt" button**
1. Add a button in `desktop/index.html`
2. Keep a `history` array in `desktop/app.js` (push `me/text/reply` every time `converse()` finishes)
3. On click, `new Blob([...], {type:"text/plain"})` + `URL.createObjectURL` + `<a download>` triggers
   the download
4. No engine changes needed → just run `npm start` to verify

**B. Add a WS message: `{t:"stats"}` returns engine state**
1. Add `case "stats"` to the `switch` at `engine/server.mjs:197`, reply
   `{t:"stats", vram, model, voice}`
2. Add a button in `desktop/app.js` that calls `send({t:"stats"})`, and handle it in `onMessage`
3. Learn to "change both ends of the protocol at once", and keep the naming style of the `t` field
   consistent

**C. Add a back-end capability: extra fields on `/health`**
1. Add fields in the `/health` handler in `engine/server.mjs` (for example the current voice, the
   loaded model tier)
2. Don't break the `ok` field that `main.js:20 engineAlive()` depends on
3. Verify with `npm run health` or `node scripts/desktop/test-engine-ws.mjs`

**D. Add a Python sidecar (the hardest)**
1. Follow `engine/py/asr_server.py` and write a script that "reads one line of JSON, writes one line of
   JSON"
2. Launch it the way `engine/lib/tts.mjs:82 _spawn()` does, and derive the `python.exe` path from the
   repo root
3. Remember to handle: restart after a crash, timeouts, and non-JSON lines in the output (copy the
   existing try/catch strategy)

## 6. Debugging handbook

| Symptom | Look here first | Command |
| --- | --- | --- |
| White screen / buttons do nothing | renderer Console | `npx electron . --dev` (opens DevTools) |
| Bubble spins forever | `logs/llm.log` + `chatChain` in `engine/server.mjs` | check whether concurrent requests are queued and stuck |
| No sound | `logs/tts.log` | tell whether synthesis or playback failed |
| Empty dictation / only a "·" | `logs/asr.log` | SenseVoice returns bare punctuation for silence, which the front end filters out |
| Engine won't start | `logs/start.log` + `logs/engine-err.log` | `npm run check` for missing resources |
| Phone can't connect | the token and LAN IP in `lib/pair.mjs` | look at `logs/pair.log` |
| Different behavior after packaging | `files` / `extraResources` in `electron-builder.config.cjs` | the packaged build has none of the `node_modules` dev dependencies |

General techniques:

```powershell
npm run check                             # resource self-check
npm run health                            # is the engine alive?
node scripts/desktop/test-engine-ws.mjs   # test the WS protocol directly, bypassing the UI
npx electron . --selftest                 # end-to-end self-check → logs/selftest.json
npm run check:docs                        # always run after touching a .md
```

Rule: **look at the logs of the layer the problem is in first**, and work outward from the layer
closest to the symptom.

## 7. Modification workflow

```powershell
git fetch origin --prune            # 1. see what's new upstream first
git switch -c feat/export-chat      # 2. open a branch (don't edit on main)
#   ……change code……
npm run check                       # 3. the resource self-check still passes
npm run check:docs                  #    run this one too if you touched docs
npm start                           # 4. manual test: your change really takes effect
git add -A && git commit -m "feat: export conversation as txt"   # 5. one commit, one thing
git push -u origin feat/export-chat # 6. push the branch
```

- Want it merged into `main`: open a PR (template in `.github/pull_request_template.md`), CI runs the
  docs validation
- Just for yourself: `git switch main && git merge feat/export-chat && git push`
- Commit message style: `feat:` / `fix:` / `docs:` / `chore:` + imperative mood, see
  `git log --oneline`

## 8. Learning resources

### Inside the project (read these first)

| Resource | What to read |
| --- | --- |
| [`../README.md`](../README.md) | capability boundaries, quick start, known limitations |
| [`IDEA.md`](IDEA.md) | how to debug with breakpoints in IDEA, how to package |
| [`install-log.md`](install-log.md) | version matrix, pitfalls hit, the mainland-mirror strategy |
| [`hardware-profile.md`](hardware-profile.md) | how the VRAM budget is computed (it explains a lot of "why is it designed this way") |
| [`../CONTRIBUTING.md`](../CONTRIBUTING.md) | code style, bilingual docs rules, rejectable content |
| `scripts/check-docs.mjs` | the 108-line template for a tool script |

### External (look up as needed, no need to read end to end)

| Topic | Resource | Suggested reading |
| --- | --- | --- |
| JS async | MDN "Promise", "async function", "Using promises" | the callback → Promise → await trio |
| Browser APIs | MDN "WebSocket", "MediaRecorder", "Web Audio API", "Canvas" | all of WebSocket; only AnalyserNode in Web Audio |
| Electron | electronjs.org's Process Model, contextIsolation, ipcMain/ipcRenderer | Process Model is required, the rest as a reference |
| WebSocket server | the `ws` repository README | the server example section |
| Node child processes | Node's `child_process` docs | the difference between `spawn` and `execFile` |
| Node streams | Node's `readline` and `stream` docs | reading child-process output line by line |
| Python | the official tutorial, chapters 3–9 + `pathlib`, `argparse`, `subprocess` | good enough is enough |
| llama.cpp bindings | `node-llama-cpp` docs | loading models, context, streaming generation |
| Speech recognition | `sherpa-onnx` docs | onnxruntime + the model directory layout |
| Speech synthesis | the GPT-SoVITS README | the zero-shot cloning input format (reference audio + text) |
| Packaging | electron-builder docs | `files`, `extraResources`, NSIS |
| CI | GitHub Actions docs | `on.push.paths`, `actions/checkout`, `setup-node` |
| License | the Apache-2.0 FAQ | the trademark and patent clause paragraphs |

## 9. Beginner pitfalls

1. **Don't edit directly on `main`** — rolling back is expensive, while `git switch -c` takes a second
2. **Don't use `require()`** — this project is all ES modules (`.mjs` / `"type": "module"`), writing
   `require` fails outright
3. **Docs must be updated in both languages** — `npm run check:docs` blocks commits that are out of
   sync, and CI goes red too
4. **`node-llama-cpp` sessions cannot `prompt` concurrently** — that is exactly why `chatChain` exists,
   don't route around it
5. **Windows path backslashes** — use `path.join` / `Path(__file__).parents` in scripts, don't
   concatenate strings
6. **Don't commit `models/`, `voices/`, `logs/`, `dist/`** — already excluded by `.gitignore`, and
   voices also involve copyright
7. **6GB of VRAM is a hard constraint** — before adding a feature ask "how much VRAM will this cost";
   `gpuLayersFor()` at `llm.mjs:63` exists for exactly that reason
8. **A protocol change touches both ends** — the `t` field is the only routing key; missing one end
   shows up as "I clicked and nothing happened"
