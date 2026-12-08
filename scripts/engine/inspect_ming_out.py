# -*- coding: utf-8 -*-
"""按秒看 Ming 输出的 RMS，判断是超长静音还是内容重复"""
import os
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo

for f in ["ming-sapi-ref+raw.wav", "ming-lingguang+raw.wav", "ming2.wav"]:
    p = os.path.join(ROOT, "logs", "tmp", f)
    if not os.path.exists(p):
        print(f, "missing")
        continue
    d, sr = sf.read(p)
    d = np.asarray(d).reshape(-1)
    sec = int(len(d) / sr)
    rms = [float(np.sqrt((d[i * sr : (i + 1) * sr] ** 2).mean())) for i in range(sec)]
    loud = [i for i, r in enumerate(rms) if r > 0.02]
    print(f, "sr=%d dur=%.1fs 有声秒=%d/%d" % (sr, len(d) / sr, len(loud), sec))
    print("   RMS:", " ".join(("%.3f" % r) for r in rms[:40]))
