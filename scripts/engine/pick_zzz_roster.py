# -*- coding: utf-8 -*-
"""筛出绝区零的主要角色（按语音包体积，排除 NPC/杂兵），输出待安装清单"""
import json
import os
import re
import urllib.request

HF = "https://hf-mirror.com"
REPO = "simon3000/zenless-voice"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "logs", "zzz-install-list.txt")

# 杂兵/系统/NPC 关键词（出现在名字里就排除）
NPC = re.compile(
    r"boo$|boo[A-Z]|^bangboo|npc|guard|soldier|staff|worker|citizen|thug|raider|"
    r"passer|merchant|vendor|receptionist|reporter|operator|sentry|trooper|"
    r"cultivator|supplication|hollow|machine|mecha|system|announce|advert|"
    r"presenter|broadcast|intercom|radio|voice|male|female|man$|woman$|"
    r"^32|^21|^06|^AAD|^HIA|^HDD|^Eous|^Reverb|^Ether|^Wanted|^Unknown|"
    r"^old|^young|^little|^big|^dr|^doctor|^mr|^mrs|^ms",
    re.I,
)

names = {}
for g in ("11-500", "1-10"):
    u = f"{HF}/api/datasets/{REPO}/tree/main/speaker-archives/Chinese/{g}"
    try:
        j = json.loads(urllib.request.urlopen(u, timeout=60).read())
        for x in j:
            if not x["path"].endswith(".zip"):
                continue
            n = os.path.basename(x["path"])[:-4]
            sz = x.get("size", 0)
            if sz >= 8 * 1024 * 1024 and not NPC.search(n):
                # 同名取更大的那个分组
                if n not in names or sz > names[n][1]:
                    names[n] = (g, sz)
    except Exception as e:
        print("ERR", g, e)

rows = sorted(names.items(), key=lambda kv: -kv[1][1])
with open(OUT, "w", encoding="utf-8") as f:
    f.write("\n".join(n for n, _ in rows))

print(f"候选主要角色 {len(rows)} 个（按台词量降序）：")
for n, (g, sz) in rows:
    print(f"  {n:20s} {sz // 1048576:4d}MB  [{g}]")
print("\n清单已写入:", OUT)
