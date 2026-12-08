# Fairy Ⅲ · H.D.D — Info + Call dual-mode local assistant

**English** · [中文](README-desktop.zh-CN.md)

> **Historical document.** `FairyCall` was the author's earlier UI-only repository; `E:\Game\Fairy` below
> is the local checkout of *this* repository (the engine). Both paths are the author's machine layout —
> adapt them to wherever you cloned things.

A dual-mode desktop assistant in the style of Zenless Zone Zero's "Fairy", with **all inference running on this machine** (LLM + dictation + voice-cloned speech).
The UI follows the H.D.D terminal style (deep blue / scanlines / breathing eye-emblem glow), and the persona comes from `Chengzhibense/Fairy-DSH` (Apache-2.0, attributed).

```
┌──────────────────────────────────────────────────────────────────────┐
│ FairyCall (this repo, UI only)                                       │
│   Info mode: session list + bubbles + hold-to-talk                   │
│   Call mode: fullscreen call + VAD auto-turn + barge-in              │
└───────────────┬──────────────────────────────────────────────────────┘
                │ WebSocket ws://127.0.0.1:7801/ws
┌───────────────▼──────────────────────────────────────────────────────┐
│ Engine service  E:\Game\Fairy\engine-server.mjs                      │
│   LLM  Qwen2.5-3B/7B (llama.cpp + CUDA)                              │
│   ASR  SenseVoice int8 (sherpa-onnx, CPU)                            │
│   TTS  GPT-SoVITS v2 + 85 voices (Honkai: Star Rail / ZZZ)           │
└──────────────────────────────────────────────────────────────────────┘
```

**Why no model reinstall**: the engine already lives in `E:\Game\Fairy` (17GB inference stack + 85 voices) and this repo only provides the UI.
Changing voices, changing model tiers and word-by-word reveal all reuse the same service, so VRAM is never split between two apps.

## Document Index

- [Getting started](#getting-started)
- [Two modes](#two-modes)
  - [Info mode](#info-mode)
  - [Call mode](#call-mode)
- [Measured latency (RTX 3060 Laptop 6GB)](#measured-latency-rtx-3060-laptop-6gb)
- [Persona](#persona)
- [Voice avatars](#voice-avatars)
- [Known issues and fix log](#known-issues-and-fix-log)
- [Known limitations](#known-limitations)

## Getting started

```powershell
cd E:\Game\FairyCall
.\scripts\start.ps1          # check/launch the engine automatically, then open the UI
```

Or start the two halves separately:

```powershell
node E:\Game\Fairy\engine-server.mjs 7801   # terminal 1: engine
cd E:\Game\FairyCall; .\node_modules\electron\dist\electron.exe .   # terminal 2: UI
```

Engine health check: `curl http://127.0.0.1:7801/health`

## Two modes

### Info mode
- Session list on the left (Fairy Ⅲ / voice call entry / status panel / voice library)
- Send a message → the model streams tokens → **bubble text appears word by word along with the speech** (the full text is not dumped at once)
- Hold the mic to talk → SenseVoice dictation → sent automatically

### Call mode
- Tap "Start call" to enter the fullscreen call page: breathing eye-emblem glow + call timer + live waveform + two-line subtitles
- **Automatic segmentation**: energy VAD — recording starts when you speak, and 700ms of silence marks the end of an utterance
- **Barge-in**: if you start speaking (sustained 350ms) while she is talking → playback stops immediately and she listens
- Mute / hang up (hanging up returns to Info mode and writes a call record)
- While her own voice is playing the threshold is raised 2.2× to reduce false triggers from speaker echo

## Measured latency (RTX 3060 Laptop 6GB)

| Stage | Time |
| --- | --- |
| LLM first token (warm) | **45ms**, 136ms for the whole sentence |
| Dictation | 8 seconds of audio → 340ms (RTF 0.04, CPU) |
| TTS first sentence (25 characters) | ≈3.2s (cold) / faster with a cached voice |
| First call audio | about 1.5–4 seconds (depends on sentence length and on whether the voice is loaded for the first time) |

## Persona

`persona/` holds the Fairy-DSH persona assets, and `main.js` assembles them into the system prompt (calls the user "Proxy",
calm and pragmatic, about 25 characters per sentence, conclusion before details, no cutesy act, no invention). To change the persona, edit `buildPersona()` in `main.js`.

## Voice avatars

Every voice has an avatar, shown in the **voice library list, chat bubbles and the centre of the call-page glow**:

| Case | Behaviour |
| --- | --- |
| `E:\Game\Fairy\voices\avatars\<character>.<png/jpg/webp/gif>` exists | Use that image directly (`GET /avatar?name=…`, cached for 1 day) |
| No image | Derive a **deterministic gradient + first character** from the name hash (same character, same colour every time, no flicker) |

Two filename styles are accepted (the engine strips the `星铁-` / `绝区零-` / `sapi-` prefixes automatically when matching):

```
voices/avatars/希儿.png          ← recommended
voices/avatars/星铁-希儿.png     ← also accepted
```

Batch import:

```powershell
.\scripts\import-avatars.ps1 -From "D:\图片\米哈游"   # images named after the character
.\scripts\import-avatars.ps1 -List                    # list existing avatars
```

The repo already ships one `11号.png` (a generated placeholder), so in the voice library you can see "11号" using an image while other characters use the gradient plus first character.

## Repository layout

```
FairyCall
├─ main.js                 Electron main process (persona assembly / window / screenshot and demo hooks)
├─ preload.cjs             exposes the persona and the engine address
├─ app\renderer\           Info mode + Call mode (index.html / style.css / app.js)
├─ persona\                Fairy-DSH persona JSON + LICENSE/NOTICE (Apache-2.0)
├─ scripts\start.ps1       one-shot launcher (engine + UI)
├─ scripts\test-*.mjs      engine WebSocket end-to-end / latency tests
└─ logs\                   runtime logs and screenshots
```

## Known issues and fix log

| Symptom | Root cause | Fix |
| --- | --- | --- |
| When speech is not recognised, the log shows "🎤 ·" and a bubble holding a single "·" | SenseVoice returns pure punctuation for silence and the front end sent it out as valid text | The engine filters on `\p{L}\p{N}`, so pure punctuation/whitespace → empty string; the front end blocks it once more in `meaningfulText()` and only hints "Didn't catch that, please say it again?" |
| Sending a second message leaves **the first bubble spinning forever** ("Fairy is thinking…") | ① node-llama-cpp sessions cannot `prompt` concurrently, so the second request hangs the first; ② once the first request is superseded by the new message nobody fills in its text | ① Serialise every chat through `chatChain` in the engine, and have a new message invalidate the old sid first (interrupting the old reading); ② add `finish()` to `converse` on the renderer side so that on interrupt/timeout/error the reply received so far is appended to the bubble and the cursor cleared; plus a 45-second watchdog |
| Word-by-word reveal sometimes freezes | For some wav files `audio.duration` is `Infinity`, so `currentTime/duration` stays 0 | `playSegment` gains a time fallback: derive progress from "characters / 12 per second" and take the larger of the two; a second fallback forces the reveal to finish at 1.6× the duration |
| The whole text appears first, then a moment later reveals from 0 again (looks like a replay) | When `reply` arrived I pre-filled the whole text to avoid a blank bubble, and later `drain` started revealing from 0 again once the first audio segment arrived | Removed the pre-fill in the `reply` stage; before the first sentence's audio arrives only the spinner cursor is shown plus the hint "Synthesising speech… 1.2s (word-by-word reveal starts as soon as the first sentence is ready)", and after it arrives the reveal grows monotonically from 0 |
| The bubble stays empty during the seconds spent synthesising | Text is only written once playback starts | The hint area now reads "Synthesising speech… (word-by-word reveal appears during playback)" → after playback starts, "Reading aloud… (the rest is synthesised as it is read)" |
| Empty subtitles on the call page leave two isolated dark little squares | Empty `<div class="line">` elements still take space and carry a background | `.subs .line:empty{display:none}` |
| The hang-up button is a white blob | The hand-drawn SVG path was computed wrong | Replaced with the standard phone-off outline (`M22 16.92v3a2 2…`) |
| The last row of the voice library is covered by the "Close" button / the selected model voice does not show "in use" | The list has no bottom padding; the badge was either-or | Added `padding-bottom:8px` + `scrollbar-gutter:stable`; the badge now shows both at once |

The sentence-splitting granularity was also changed from ≤30 characters to **≤16 characters** (`TtsClient.splitSentences`), cutting first-sentence synthesis from 4.7 seconds to **2.3 seconds**;
pauses between sentences are slightly longer but closer to real breathing. The `--flash` hook samples the bubble text length every 100ms and asserts that it **grows monotonically** (it must never go back).

Regression scripts: `node scripts/test-interrupt.mjs` (sends two messages in a row and verifies serialisation and interruption),
`node scripts/test-oneturn.mjs` (single-turn end-to-end timing), `npx electron . --shot --interrupt` (UI-level assertions that the bubble is non-empty and shows no spinner).

## Known limitations

- Call mode is currently **half-duplex barge-in** (decided by a threshold); there is no true echo-cancellation reference signal, so headphones are recommended when the speaker is loud
- VAD is an energy-threshold method and can false-trigger in noisy environments; tune the `base` threshold in `app.js`
- Only one front end should run at a time (single engine instance, 4.3GB / 6GB VRAM)
