# -*- coding: utf-8 -*-
"""探测 GPT-SoVITS 输出的数值范围（决定 wav 归一化策略）"""
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
ENGINE = str(ROOT / "engines" / "GPT-SoVITS")
sys.path.insert(0, ENGINE)
sys.path.insert(0, os.path.join(ENGINE, "GPT_SoVITS"))
os.chdir(ENGINE)
os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")
os.environ.setdefault("NLTK_DATA", str(ROOT / "runtime" / "nltk_data"))

from GPT_SoVITS.TTS_infer_pack.TTS import TTS, TTS_Config

cfg = TTS_Config({"custom": {"device": "cuda", "is_half": True, "version": "v2"}})
tts = TTS(cfg)
req = {
    "text": "测试一下音量范围，看看输出是浮点还是整数刻度。",
    "text_lang": "zh",
    "ref_audio_path": str(ROOT / "voices" / "ref.wav"),
    "prompt_text": "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。",
    "prompt_lang": "zh",
    "top_k": 15,
    "top_p": 1.0,
    "temperature": 1.0,
    "text_split_method": "cut5",
    "batch_size": 1,
    "speed_factor": 1.0,
    "fragment_interval": 0.3,
    "seed": -1,
    "parallel_infer": True,
    "repetition_penalty": 1.35,
    "return_fragment": False,
    "streaming_mode": False,
}
for sr, a in tts.run(req):
    x = np.asarray(a, dtype="float32").reshape(-1)
    print(
        "sr=%d len=%d dtype=%s min=%.4f max=%.4f rms=%.4f p1=%.4f p99=%.4f"
        % (sr, len(x), x.dtype, x.min(), x.max(), float(np.sqrt((x**2).mean())), np.percentile(x, 1), np.percentile(x, 99))
    )
