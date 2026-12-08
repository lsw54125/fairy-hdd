# -*- coding: utf-8 -*-
"""定位 Ming 合成时 tokenizer 收到的非字符串参数"""
import os
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
ENGINE = str(ROOT / "engines" / "Ming-3.0-tts")
sys.path.insert(0, ENGINE)
os.chdir(ENGINE)

from ming_tts import MingTTS

tts = MingTTS(str(ROOT / "models" / "tts" / "ming"), device="cuda:0", text_normalization=False)

orig = tts.model.tokenizer.encode
calls = {"n": 0}


def patched(value, *a, **kw):
    calls["n"] += 1
    if not isinstance(value, str):
        print(f"[BAD CALL #{calls['n']}] type={type(value).__name__} value={str(value)[:120]}")
        raise RuntimeError(f"non-str encode: {type(value).__name__}")
    return orig(value, *a, **kw)


tts.model.tokenizer.encode = patched

try:
    wav = tts.synthesize(
        task="TTS",
        text="你好，我是明。这是低配引擎的测试。",
        prompt_wav_path=str(ROOT / "voices" / "ref.wav"),
        prompt_text="你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。",
        output_path=str(ROOT / "logs" / "tmp" / "ming-probe.wav"),
    )
    print("OK shape:", tuple(wav.shape))
except Exception as e:
    print("FAIL:", type(e).__name__, str(e)[:200])
    traceback.print_exc(limit=6)
