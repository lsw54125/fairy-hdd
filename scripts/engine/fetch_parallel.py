# -*- coding: utf-8 -*-
"""多线程分块下载器（HF 镜像单流很慢，用 Range 并发能快 10 倍以上）

用法：python fetch_parallel.py <url> <out> [线程数]
"""
import concurrent.futures as cf
import os
import sys
import time
import urllib.request


def head_size(url):
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "fairy-installer/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return int(r.headers.get("content-length") or 0), "bytes" in (r.headers.get("accept-ranges") or "")


def fetch_range(url, start, end, path, retries=4):
    for i in range(retries):
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent": "fairy-installer/1.0", "Range": f"bytes={start}-{end}"}
            )
            with urllib.request.urlopen(req, timeout=600) as r, open(path, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
            if os.path.getsize(path) >= (end - start + 1) * 0.999:
                return True
        except Exception:
            time.sleep(1 + i)
    return False


def fetch(url, out, chunks=8):
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    total, ranges = head_size(url)
    if not total or not ranges or total < 8 * 1024 * 1024:
        # 单流兜底
        req = urllib.request.Request(url, headers={"User-Agent": "fairy-installer/1.0"})
        with urllib.request.urlopen(req, timeout=1800) as r, open(out, "wb") as f:
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                f.write(b)
        return out

    size = (total + chunks - 1) // chunks
    parts = [f"{out}.p{i}" for i in range(chunks)]
    jobs = []
    with cf.ThreadPoolExecutor(max_workers=chunks) as ex:
        for i in range(chunks):
            a = i * size
            b = min(total - 1, a + size - 1)
            if a > b:
                break
            jobs.append(ex.submit(fetch_range, url, a, b, parts[i]))
        ok = all(f.result() for f in jobs)
    if not ok:
        raise IOError("分块下载失败：" + out)
    with open(out, "wb") as w:
        for p in parts:
            with open(p, "rb") as r:
                while True:
                    b = r.read(1 << 22)
                    if not b:
                        break
                    w.write(b)
            os.remove(p)
    return out


if __name__ == "__main__":
    url, out = sys.argv[1], sys.argv[2]
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 8
    t0 = time.time()
    fetch(url, out, n)
    mb = os.path.getsize(out) / 1048576
    print(f"OK {out} {mb:.0f}MB {mb / max(time.time() - t0, 0.1):.1f}MB/s")
