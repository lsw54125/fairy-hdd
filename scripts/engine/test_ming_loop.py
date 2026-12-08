# -*- coding: utf-8 -*-
"""闭环校验：Ming 合成 -> SenseVoice 回听 -> 对比文本（客观衡量可懂度）"""
import difflib
import json
import os
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
PY = os.path.join(ROOT, "runtime", "ming-venv", "Scripts", "python.exe")
TMP = os.path.join(ROOT, "logs", "tmp")

TEXT = "你好，我是明。这是低配引擎的语音测试，听起来应该还算自然。"

# 1) Ming 合成
req = {
    "id": 1,
    "text": TEXT,
    "out": os.path.join(TMP, "ming-loop.wav").replace("\\", "/"),
    "text_lang": "zh",
    "ref_audio": os.path.join(ROOT, "voices", "ref.wav").replace("\\", "/"),
    "prompt_text": "你好，我是你的本地助手。这段声音用来做参考音色，你可以随时换成自己的。",
}
t0 = time.time()
p = subprocess.run(
    [PY, os.path.join(ROOT, "engine", "py", "ming_server.py")],
    input=json.dumps(req, ensure_ascii=False) + "\n" + json.dumps({"cmd": "quit"}) + "\n",
    capture_output=True,
    text=True,
    encoding="utf-8",
    errors="replace",
)
res = [l for l in (p.stdout or "").splitlines() if l.startswith("{") and '"id"' in l]
print("合成结果:", res[-1] if res else "(无)", f"耗时 {time.time()-t0:.1f}s")

# 2) 转 16k 单声道，喂 SenseVoice
wav = os.path.join(TMP, "ming-loop.wav")
wav16 = os.path.join(TMP, "ming-loop16k.wav")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "16000", wav16], check=True)
p2 = subprocess.run(
    [PY, os.path.join(ROOT, "engine", "py", "asr_server.py")],
    input=json.dumps({"id": 1, "wav": wav16.replace("\\", "/")}, ensure_ascii=False) + "\n",
    capture_output=True,
    text=True,
    encoding="utf-8",
    errors="replace",
)
heard = ""
for line in (p2.stdout or "").splitlines():
    if line.startswith("{") and '"text"' in line:
        heard = json.loads(line)["text"]
        break
print("回听:", heard)
same = difflib.SequenceMatcher(None, TEXT, heard).ratio()
print("文本相似度: %.2f" % same)
