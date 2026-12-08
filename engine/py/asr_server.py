#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Fairy ASR sidecar — sherpa-onnx + SenseVoice (int8, CPU)

协议：stdin/stdout 每行一个 JSON
  请求  {"id":1,"wav":"C:/path/a.wav"}
  响应  {"id":1,"ok":true,"text":"...","lang":"zh","dur":1.23,"ms":180}
"""
import io
import json
import os
import sys
import time
import wave

import numpy as np
import sherpa_onnx

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MODEL_DIR = os.environ.get("FAIRY_ASR_DIR") or os.path.join(BASE, "models", "asr", "sensevoice")
NUM_THREADS = int(os.environ.get("FAIRY_ASR_THREADS", "4"))


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def build_recognizer():
    model = os.path.join(MODEL_DIR, "model.int8.onnx")
    if not os.path.exists(model):
        model = os.path.join(MODEL_DIR, "model.onnx")
    tokens = os.path.join(MODEL_DIR, "tokens.txt")
    if not os.path.exists(model):
        raise SystemExit(f"SenseVoice 模型缺失: {MODEL_DIR}")
    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=model,
        tokens=tokens,
        num_threads=NUM_THREADS,
        use_itn=True,
        language="auto",
        debug=False,
    )


def read_wav(path):
    """返回 (float32 mono, sample_rate)。非 16k 由调用方先经 ffmpeg 统一。"""
    with wave.open(path, "rb") as f:
        sr = f.getframerate()
        ch = f.getnchannels()
        width = f.getsampwidth()
        raw = f.readframes(f.getnframes())
    if width == 2:
        x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif width == 4:
        x = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        x = np.frombuffer(raw, dtype=np.uint8).astype(np.float32)
        x = (x - 128.0) / 128.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def transcribe(rec, path):
    samples, sr = read_wav(path)
    if sr != 16000:
        # sherpa 期望 16k；简单线性重采样兜底（主流程会先用 ffmpeg 转好）
        n = int(len(samples) * 16000 / sr)
        samples = np.interp(np.linspace(0, len(samples) - 1, n), np.arange(len(samples)), samples).astype(np.float32)
    dur = len(samples) / 16000.0
    st = rec.create_stream()
    st.accept_waveform(16000, samples)
    rec.decode_stream(st)
    r = st.result
    return {
        "text": (r.text or "").strip(),
        "lang": getattr(r, "lang", "") or "",
        "emotion": getattr(r, "emotion", "") or "",
        "dur": round(dur, 3),
    }


def main():
    t0 = time.time()
    rec = build_recognizer()
    log(f"[asr] SenseVoice ready in {time.time()-t0:.1f}s  ({MODEL_DIR})")
    print(json.dumps({"ready": True, "engine": "sherpa-onnx/sensevoice"}), flush=True)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as e:
            print(json.dumps({"ok": False, "error": f"bad json: {e}"}), flush=True)
            continue
        rid = req.get("id")
        if req.get("cmd") == "quit":
            break
        wav = req.get("wav")
        st = time.time()
        try:
            out = transcribe(rec, wav)
            out.update({"id": rid, "ok": True, "ms": int((time.time() - st) * 1000)})
        except Exception as e:
            out = {"id": rid, "ok": False, "error": repr(e)}
        print(json.dumps(out, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", line_buffering=True)
    main()
