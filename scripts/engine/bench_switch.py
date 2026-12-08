# -*- coding: utf-8 -*-
"""测量模型音色切换耗时：冷加载 vs 缓存命中"""
import json
import os
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
PY = os.path.join(ROOT, "runtime", "python311", "python.exe")
SRV = os.path.join(ROOT, "engine", "py", "tts_server.py")
MV = os.path.join(ROOT, "models", "voices")

voices = sorted(d for d in os.listdir(MV) if d.startswith("星铁-") and os.path.exists(os.path.join(MV, d, "s1.ckpt")))
if len(voices) < 2:
    raise SystemExit("模型音色不足")
a, b = voices[0], voices[1]
print("测试角色:", a, "/", b)


def path_of(name, f):
    return os.path.join(MV, name, f)


steps = [
    ("切换到 A（冷）", path_of(a, "s1.ckpt"), path_of(a, "s2.pth")),
    ("切换到 B（冷）", path_of(b, "s1.ckpt"), path_of(b, "s2.pth")),
    ("切回 A（缓存）", path_of(a, "s1.ckpt"), path_of(a, "s2.pth")),
    ("切回 B（缓存）", path_of(b, "s1.ckpt"), path_of(b, "s2.pth")),
    ("切回底模（缓存）", None, None),
]

payload = []
for i, (_, s1, s2) in enumerate(steps, 1):
    payload.append({"cmd": "set_model", "id": i, "s1": s1, "s2": s2})
payload.append({"cmd": "quit"})

t0 = time.time()
proc = subprocess.Popen(
    [PY, SRV],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=open(os.path.join(ROOT, "logs", "bench-tts.log"), "wb"),
    bufsize=0,
)
# 等到 ready
for line in iter(proc.stdout.readline, b""):
    if b"ready" in line:
        print(f"服务就绪 {time.time() - t0:.1f}s")
        break

for i, (label, s1, s2) in enumerate(steps, 1):
    t = time.time()
    proc.stdin.write(json.dumps({"cmd": "set_model", "id": i, "s1": s1, "s2": s2}, ensure_ascii=False) + "\n")
    proc.stdin.flush()
    while True:
        line = proc.stdout.readline()
        if not line:
            break
        try:
            msg = json.loads(line.decode("utf-8", "replace"))
        except Exception:
            continue
        if msg.get("id") == i:
            ver = msg.get("version", "")
            print(f"  {label:18s} {(time.time() - t) * 1000:6.0f}ms  {ver}  {'OK' if msg.get('ok') else msg.get('error')}")
            break

proc.stdin.write('{"cmd":"quit"}\n')
proc.stdin.flush()
proc.wait(timeout=30)
