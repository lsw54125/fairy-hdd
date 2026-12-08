# -*- coding: utf-8 -*-
"""探测社区 GPT-SoVITS 权重：版本、键名、与 v2 底模的兼容性"""
import sys
import torch

for path in sys.argv[1:]:
    print("=" * 20, path)
    ck = torch.load(path, map_location="cpu", weights_only=False)
    if isinstance(ck, dict):
        keys = list(ck.keys())
        print("  top keys:", keys[:8], "..." if len(keys) > 8 else "")
        # s1(GPT) 通常有 config/weight/model；s2(SoVITS) 有 weight/model
        for k in ["config", "weight", "model", "hp", "version", "info", "iteration", "epoch"]:
            if k in ck:
                v = ck[k]
                if isinstance(v, dict):
                    print(f"  {k}: dict keys={list(v.keys())[:8]}")
                    if k == "config" and "model" in v:
                        print("   model args:", str(v["model"])[:200])
                    if k == "version":
                        print("   version:", v)
                elif isinstance(v, str):
                    print(f"  {k}: {v[:120]}")
                else:
                    print(f"  {k}: {type(v).__name__} {str(v)[:80]}")
    else:
        print("  not a dict:", type(ck))
