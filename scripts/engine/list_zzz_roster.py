# -*- coding: utf-8 -*-
"""列出绝区零语音包里可玩角色的命中的包（名字/分组/大小）"""
import json
import os
import urllib.request

HF = "https://hf-mirror.com"
REPO = "simon3000/zenless-voice"

PLAYABLE = """
Anby Nicole Billy Nekomata Koleda Ben Anton Corin Soukaku Lycaon Rina Ellen
Qingyi ZhuYuan Jane Seth Caesar Burnice Yanagi Lighter Miyabi Harumasa
Astra Evelyn Pulchra Trigger Vivian Hugo Yixuan Soldier11 Grace Piper Lucy
Belle Wise Alice Yuzuha Ju Fufu Orphie Seed Yumemi Spookysweet Sigrid
""".split()

names = []
for g in ("11-500", "1-10"):
    u = f"{HF}/api/datasets/{REPO}/tree/main/speaker-archives/Chinese/{g}"
    try:
        j = json.loads(urllib.request.urlopen(u, timeout=60).read())
        names += [(os.path.basename(x["path"])[:-4], g, x.get("size", 0)) for x in j if x["path"].endswith(".zip")]
    except Exception as e:
        print("ERR", g, e)

low = {p.lower(): p for p in PLAYABLE}
seen = set()
hits = []
for n, g, sz in sorted(names, key=lambda x: -x[2]):
    k = n.lower()
    if k in low and k not in seen:
        seen.add(k)
        hits.append((low[k], n, g, sz))

print("可玩角色命中:", len(hits))
for _, n, g, sz in hits:
    print(f"  {n:16s} {g:8s} {sz // 1024:6d}KB")
missing = [p for p in PLAYABLE if p.lower() not in seen]
print("数据集里没有的:", ", ".join(missing) if missing else "(无)")
