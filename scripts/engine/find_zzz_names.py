# -*- coding: utf-8 -*-
"""在绝区零语音包全量名单里模糊匹配可玩角色（找内部英文名）"""
import json
import os
import urllib.request

HF = "https://hf-mirror.com"
REPO = "simon3000/zenless-voice"

names = set()
for g in ("11-500", "1-10"):
    try:
        j = json.loads(
            urllib.request.urlopen(f"{HF}/api/datasets/{REPO}/tree/main/speaker-archives/Chinese/{g}", timeout=60).read()
        )
        names |= {os.path.basename(x["path"])[:-4] for x in j if x["path"].endswith(".zip")}
    except Exception as e:
        print("ERR", g, e)

print("说话人总数:", len(names))

WANT = [
    "nicole", "zhuyuan", "qingyi", "rina", "lycaon", "koleda", "yanagi", "lighter",
    "harumasa", "astra", "evelyn", "vivian", "hugo", "yixuan", "trigger", "nekomata",
    "caesar", "soukaku", "billy", "ben", "pulchra", "piper", "lucy", "anby", "ellen",
    "corin", "seth", "jane", "miyabi", "anton", "grace", "soldier", "zoe", "alice",
    "yuzuha", "orphie", "seed", "sigrid", "spookysweet", "yumemi", "ju", "fufu",
]
for w in WANT:
    hit = sorted(n for n in names if w in n.lower())
    print(f"{w:12s} -> {', '.join(hit[:8]) if hit else '(none)'}")
