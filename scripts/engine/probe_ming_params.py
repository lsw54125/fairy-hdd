# -*- coding: utf-8 -*-
"""Ming 参数对照：不同参考音 / raw_text / max_length 对生成长度的影响"""
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
ENGINE = str(ROOT / "engines" / "Ming-3.0-tts")
sys.path.insert(0, ENGINE)
os.chdir(ENGINE)

from ming_tts import MingTTS

tts = MingTTS(str(ROOT / "models" / "tts" / "ming"), device="cuda:0", text_normalization=False)
TEXT = "你好，我是明。这是低配引擎的测试。"
OUT = str(ROOT / "logs" / "tmp")

cases = [
    ("lingguang+raw", "data/voice_presets/voice_audio/lingguang.wav", "诶，你今天有空吗？我们能不能聊聊这件事啊？", True, 24),
    ("lingguang+split", "data/voice_presets/voice_audio/lingguang.wav", "诶，你今天有空吗？我们能不能聊聊这件事啊？", False, 24),
    ("sapi-ref+raw", str(ROOT / "voices" / "ref.wav"), "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。", True, 24),
    ("no-ref", None, None, True, 24),
]

for name, wav, ptext, raw, maxlen in cases:
    t0 = time.time()
    try:
        out = os.path.join(OUT, f"ming-{name}.wav")
        w = tts.synthesize(
            task="TTS",
            text=TEXT,
            prompt_wav_path=wav,
            prompt_text=ptext,
            raw_text=raw,
            max_length=maxlen,
            output_path=out,
        )
        dur = w.shape[-1] / tts.sample_rate
        print(f"[{name}] dur={dur:.2f}s  cost={time.time()-t0:.1f}s  file={out}")
    except Exception as e:
        print(f"[{name}] FAIL {type(e).__name__}: {str(e)[:150]}")
