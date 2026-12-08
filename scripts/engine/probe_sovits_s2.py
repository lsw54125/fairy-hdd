# -*- coding: utf-8 -*-
"""用 GPT-SoVITS 自己的加载器探测社区 s2(VITS) 权重：版本 + 兼容性"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 仓库根：scripts/engine/<file> → repo
ENGINE = str(ROOT / "engines" / "GPT-SoVITS")
sys.path.insert(0, ENGINE)
sys.path.insert(0, os.path.join(ENGINE, "GPT_SoVITS"))
os.chdir(ENGINE)

from process_ckpt import get_sovits_version_from_path_fast, load_sovits_new

for path in sys.argv[1:]:
    print("=" * 20, path)
    try:
        ver = get_sovits_version_from_path_fast(path)
        print("  detected version:", ver)
    except Exception as e:
        print("  version detect failed:", e)
    try:
        d = load_sovits_new(path)
        print("  keys:", list(d.keys())[:8])
        for k in ["config", "info", "version", "weight"]:
            if k in d:
                v = d[k]
                print(f"  {k}:", (str(v)[:200] if not isinstance(v, dict) else list(v.keys())[:10]))
        if "config" in d and isinstance(d["config"], dict) and "model" in d["config"]:
            print("  model args:", d["config"]["model"])
    except Exception as e:
        print("  load failed:", repr(e)[:200])
