# -*- coding: utf-8 -*-
"""重建崩铁角色清单（从仓库实时获取），并统计已装/待装"""
import json
import os
import sys
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REPO = "baicai1145/GPT-SoVITS-STAR"
HF = "https://hf-mirror.com"
LIST = os.path.join(ROOT, "logs", "star-all.txt")
MV = os.path.join(ROOT, "models", "voices")

j = json.loads(urllib.request.urlopen(f"{HF}/api/models/{REPO}/tree/main", timeout=60).read())
names = sorted(os.path.basename(x["path"])[:-4] for x in j if x["path"].endswith(".zip"))
with open(LIST, "w", encoding="utf-8") as f:
    f.write("\n".join(names) + "\n")

installed = set()
if os.path.isdir(MV):
    for d in os.listdir(MV):
        if d.startswith("星铁-") and os.path.exists(os.path.join(MV, d, "s1.ckpt")):
            installed.add(d[3:])

have = [n for n in names if n in installed]
todo = [n for n in names if n not in installed]
print(f"仓库共 {len(names)} 个角色 | 已装 {len(have)} | 待装 {len(todo)}")
print("已装:", "  ".join(have) if have else "(无)")
print("待装:", "  ".join(todo) if todo else "(无)")

# 重新分片
shards = [[], [], []]
for i, n in enumerate(todo):
    shards[i % 3].append(n)
for i, s in enumerate(shards, 1):
    with open(os.path.join(ROOT, "logs", f"star-shard{i}.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(s) + ("\n" if s else ""))
print("分片:", " / ".join(str(len(s)) for s in shards))
