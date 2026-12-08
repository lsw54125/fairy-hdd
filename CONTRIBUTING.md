# Contributing to Fairy Ⅲ · H.D.D

**English** · [中文](CONTRIBUTING.zh-CN.md)

Thanks for taking the time to contribute. This is a hobby project for a fully offline
local assistant, so the most valuable contributions are **reproducible bug reports**,
**performance numbers on other hardware**, and **small, focused patches**.

## Before you start

- Read [`README.md`](README.md) and [`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md) first.
- `models/` `engines/` `runtime/` `voices/` are **not** in the repository (size + copyright).
  Fetch models with `npm run setup`; voice files are your own responsibility — **do not**
  submit voice reference audio or cloned output of copyrighted characters.
- This project is Apache-2.0. By contributing you agree your contribution is licensed under it.

## Reporting an issue

Open an issue with the **Bug report** template. Please include:

- What you did, what you expected, what actually happened
- `npm run check` output and the relevant lines from `logs/`
- GPU model, VRAM, driver version, Node version, Windows version
- Whether `npm run engine` alone reproduces it

Logs often contain machine paths — **redact anything personal** before pasting.

## Development setup

```powershell
npm install          # electron / electron-builder / node-llama-cpp
npm run check        # resource self-check: models, engines, runtime
npm run engine       # terminal A: engine service on 7801
npm start            # terminal B: UI
```

Useful checks before sending a PR:

```powershell
npm run check:docs   # bilingual docs: BOM, anchors, relative links, switch links
node scripts/check-models.mjs
```

## Code layout

| Path | Responsibility |
| --- | --- |
| `main.js` / `preload.cjs` | Electron main process, auto-launching the engine, resource self-check, test hooks |
| `desktop/` | renderer: info mode + call mode (`index.html` / `style.css` / `app.js`), splash, persona JSON |
| `engine/server.mjs` | engine service: WebSocket, `/health`, `/avatar` |
| `engine/lib/` | LLM / ASR / TTS clients, config, voices, pairing, rendering |
| `engine/py/` | Python sidecars (sherpa-onnx, GPT-SoVITS, Ming) |
| `scripts/` | self-check, benchmark and end-to-end probes |
| `docs/` | detail docs (bilingual) |

## Style rules

- **Match the surrounding code** — this repo uses 2-space indentation, ES modules (`.mjs`), no build step.
- Keep the renderer dependency-free: no bundler, no framework.
- Comments in Chinese or English are both fine; keep them short and about *why*.
- Do not reformat unrelated code in the same PR; keep diffs reviewable.

## Docs are bilingual

Every doc exists twice: `NAME.md` (English, default) and `NAME.zh-CN.md` (Chinese).
When you change a doc:

1. Update **both** files, keeping structure, tables and code blocks in sync.
2. Keep the `**English** · 中文` switch line under the H1 (as a link to `NAME.zh-CN.md`, and the reverse link in the Chinese file).
3. Run `npm run check:docs` — it verifies BOM, code fences, GitHub anchors,
   relative links and that the two language versions link to each other.

## Commits and pull requests

- One logical change per commit; imperatives in the subject line
  (`fix: stop the first bubble spinning forever`).
- Mention what you measured, not just what you changed, when it affects latency or VRAM.
- Screenshots help for UI changes; crop out window titles and file paths.
- Do not bump dependency versions as a drive-by change — open an issue first.

## What gets rejected

- Bundling model weights, voice samples, game assets, or anything under the miHoYo / HoYoverse
  names described in [`NOTICE`](NOTICE).
- Generated files (`dist/`, `logs/`, `exports/`) and reformat-only diffs.
- Patches that only translate docs without keeping the other language in sync.
