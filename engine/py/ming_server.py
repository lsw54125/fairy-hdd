#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Fairy TTS sidecar — Ming-3.0-tts 0.5B（低配本地 TTS，显存约 1.5GB）

协议与 tts_server.py（GPT-SoVITS）完全一致，主进程可无缝切换引擎：
  请求  {"id":1,"text":"你好","out":"C:/x.wav","text_lang":"zh","speed":1.0,
         "ref_audio":"voices/ref.wav","prompt_text":"参考音频的原话"}
  响应  {"id":1,"ok":true,"out":"C:/x.wav","ms":1200,"dur":2.31}
"""
import io
import json
import os
import sys
import time
import wave

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENGINE = os.environ.get("FAIRY_MING_ENGINE") or os.path.join(BASE, "engines", "Ming-3.0-tts")
MODEL_DIR = os.environ.get("FAIRY_MING_DIR") or os.path.join(BASE, "models", "tts", "ming")
DEVICE = os.environ.get("FAIRY_MING_DEVICE", "cuda:0")
REF_AUDIO = os.environ.get("FAIRY_TTS_REF", "")
PROMPT_TEXT = os.environ.get("FAIRY_TTS_PROMPT_TEXT", "")

sys.path.insert(0, ENGINE)
os.chdir(ENGINE)


def log(*a):
    print("[ming]", *a, file=sys.stderr, flush=True)


def write_wav(path, samples, sr, gain=1.0):
    import numpy as np

    x = np.asarray(samples, dtype="float32").reshape(-1)
    peak = float(np.abs(x).max()) if x.size else 0.0
    if peak > 1.5:  # 万一给的是 int16 刻度
        x = x / 32768.0
        peak = peak / 32768.0
    if peak > 0:
        x = x * (0.89 / peak) * float(gain or 1.0)
    x = np.clip(x, -1.0, 1.0)
    pcm = (x * 32767.0).astype("<i2")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(int(sr))
        f.writeframes(pcm.tobytes())


def build():
    from ming_tts import MingTTS

    t = time.time()
    # 文本正则化依赖 pynini（Windows 无官方轮子），这里关掉，用模型自带分词即可
    tts = MingTTS(MODEL_DIR, device=DEVICE, text_normalization=False)
    log(f"Ming-3.0-tts 0.5B 就绪 {time.time()-t:.1f}s device={DEVICE} sr={tts.sample_rate}")
    return tts


def estimate_steps(text, max_length=24):
    """按文本长度估一个长度上限（本机 0.5B 的 stop 头不收敛，会一路生成到上限）。

    实测 12.5 步/秒；文本会被按 max_length 分成多个片，每片各自跑一份 max_decode_steps，
    所以要把总时长按片数平摊，否则会成倍拉长。
    """
    zh = sum(1 for ch in text if "\u4e00" <= ch <= "\u9fff")
    other = max(0, len(text) - zh)
    sec = zh / 4.5 + other / 13.0 + 0.5
    frags = max(1, int((len(text) + max_length - 1) // max_length))
    return max(16, int(sec * 12.5 / frags) + 6)


def synthesize(tts, req):
    import numpy as np
    import torch

    text = (req.get("text") or "").strip()
    if not text:
        raise ValueError("empty text")
    ref = req.get("ref_audio") or REF_AUDIO
    prompt_text = req.get("prompt_text") or PROMPT_TEXT
    kwargs = {
        "task": "TTS",
        "text": text,
        "prompt_wav_path": ref if ref and os.path.exists(ref) else None,
        "prompt_text": prompt_text or None,
        "temperature": 0.0,
        "trim_silence": True,
        "max_decode_steps": estimate_steps(text),
    }
    controls = {}
    speed = float(req.get("speed", 1.0) or 1.0)
    if speed <= 0.85:
        controls["speed"] = "慢速"
    elif speed >= 1.15:
        controls["speed"] = "快速"
    if controls:
        kwargs["controls"] = controls
    out = req["out"]
    wav = tts.synthesize(output_path=out, **kwargs)
    if not os.path.exists(out):  # 兜底：自己写
        data = wav.detach().cpu().numpy() if isinstance(wav, torch.Tensor) else np.asarray(wav)
        write_wav(out, np.asarray(data).reshape(-1), tts.sample_rate)
    try:
        dur = round(float(wav.shape[-1]) / tts.sample_rate, 2)
    except Exception:
        dur = 0.0
    return out, tts.sample_rate, dur


def main():
    try:
        tts = build()
    except Exception as e:
        import traceback

        traceback.print_exc()
        print(json.dumps({"ready": False, "error": repr(e)}), flush=True)
        return
    print(json.dumps({"ready": True, "engine": "ming", "device": DEVICE}), flush=True)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as e:
            print(json.dumps({"ok": False, "error": "bad json: %s" % e}), flush=True)
            continue
        if req.get("cmd") == "quit":
            break
        if req.get("cmd") == "set_model":
            # Ming 只有单一模型，切音色靠参考音频，这里直接回 OK
            print(json.dumps({"id": req.get("id"), "ok": True, "version": "ming-0.5b"}), flush=True)
            continue
        rid = req.get("id")
        t0 = time.time()
        try:
            out, sr, dur = synthesize(tts, req)
            res = {"id": rid, "ok": True, "out": out, "sr": sr, "dur": dur, "ms": int((time.time() - t0) * 1000)}
        except Exception as e:
            import traceback

            traceback.print_exc()
            res = {"id": rid, "ok": False, "error": str(e)}
        print(json.dumps(res, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    # stdin 必须也换成 UTF-8：Windows 下默认是 cp936，中文 JSON 会变乱码
    sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8", errors="replace")
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", line_buffering=True)
    main()
