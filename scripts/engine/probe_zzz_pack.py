# -*- coding: utf-8 -*-
"""看某个绝区零说话人包里语音的时长/字幕分布，定位为什么挑不出参考音"""
import json
import os
import sys
import wave
import zipfile

path = sys.argv[1]
rows = []
with zipfile.ZipFile(path) as z:
    for info in z.infolist():
        if not info.filename.endswith(".json"):
            continue
        jp = info.filename
        wp = jp[:-5] + ".wav"
        try:
            meta = json.loads(z.read(jp).decode("utf-8"))
        except Exception:
            continue
        try:
            with z.open(wp) as f, wave.open(f, "rb") as w:
                dur = w.getnframes() / float(w.getframerate())
        except Exception:
            dur = -1
        rows.append((dur, (meta.get("transcription") or "").strip(), meta.get("voiceType", "")))

rows.sort(reverse=True)
print("总条目:", len(rows))
for dur, text, vt in rows[:12]:
    print(f"  {dur:6.2f}s [{vt:8s}] {text[:40]}")
print("≥3 秒的条目:", sum(1 for r in rows if r[0] >= 3))
print("有字幕(≥6字)且≥3秒:", sum(1 for r in rows if r[0] >= 3 and len(r[1]) >= 6))
