# -*- coding: utf-8 -*-
"""Fairy 音色包导入器

两种来源：
  star  —— 崩坏：星穹铁道 社区 fine-tuned 模型音色（s1.ckpt + s2.pth + 参考音频）
           https://hf-mirror.com/baicai1145/GPT-SoVITS-STAR
           落地：models/voices/星铁-<角色>/  （音色库标记「模型」）

  zzz   —— 绝区零 游戏内语音（零样本克隆用参考音）
           https://hf-mirror.com/datasets/simon3000/zenless-voice
           落地：voices/绝区零-<角色>.wav + .txt  （音色库标记「克隆」）

用法：
  python app/scripts/install_voice.py list star
  python app/scripts/install_voice.py list zzz [--group 11-500]
  python app/scripts/install_voice.py star 三月七 流萤 银狼
  python app/scripts/install_voice.py zzz Anby Ellen Miyabi
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import wave
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PACKS = os.path.join(ROOT, "logs", "packs")
MODEL_VOICES = os.path.join(ROOT, "models", "voices")
CLONE_VOICES = os.path.join(ROOT, "voices")
FFMPEG = os.environ.get("FAIRY_FFMPEG", "ffmpeg")

STAR_REPO = "baicai1145/GPT-SoVITS-STAR"
ZZZ_REPO = "simon3000/zenless-voice"
HF = "https://hf-mirror.com"

# 常用角色中文名（没写的就用英文名）
ZZZ_ZH = {
    "Anby": "安比",
    "Ellen": "艾莲",
    "Miyabi": "雅",
    "ZhuYuan": "朱鸢",
    "Nicole": "妮可",
    "Jane": "简",
    "janedoe": "简",
    "Burnice": "柏妮思",
    "Caesar": "凯撒",
    "Qingyi": "青衣",
    "Rina": "丽娜",
    "Lycaon": "莱卡恩",
    "Koleda": "珂蕾妲",
    "Grace": "格莉丝",
    "Anton": "安东",
    "Corin": "可琳",
    "Soukaku": "苍角",
    "Lucy": "露西",
    "Piper": "派派",
    "Seth": "赛斯",
    "Yanagi": "柳",
    "Lighter": "莱特",
    "Astra": "耀嘉音",
    "Evelyn": "伊芙琳",
    "Vivian": "薇薇安",
    "Hugo": "雨果",
    "Yixuan": "仪玄",
    "Trigger": "扳机",
    "Soldier11": "11号",
    "Harumasa": "悠真",
    "Nekomata": "猫又",
    "Ben": "本",
    "Acheron": "黄泉",
}


def log(*a):
    print(*a, flush=True)


def http_get(url, dst=None, timeout=1800, retries=3):
    if dst is not None:
        # 大文件走多线程分块（HF 镜像单流只有 0.3MB/s，8 线程能到 2MB/s 以上）
        try:
            from fetch_parallel import fetch as parallel_fetch

            need = True
            if os.path.exists(dst) and os.path.getsize(dst) > 100 * 1024:
                need = False
            if need:
                parallel_fetch(url, dst, 16)
                return dst
        except Exception as e:
            log(f"   并行下载不可用（{type(e).__name__}），回退单流")
        for attempt in range(1, retries + 1):
            try:
                return _download(url, dst, timeout)
            except Exception as e:
                size = os.path.getsize(dst) if os.path.exists(dst) else 0
                log(f"   �����жϣ�{attempt}/{retries}���� {size // 1048576}MB����{type(e).__name__}")
                if attempt == retries:
                    raise
                time.sleep(2)
    return _download(url, None, timeout)


def _download(url, dst, timeout=1800):
    have = os.path.getsize(dst) if (dst and os.path.exists(dst)) else 0
    headers = {"User-Agent": "fairy-installer/1.0"}
    if have:
        headers["Range"] = f"bytes={have}-"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        if dst is None:
            return r.read()
        total = int(r.headers.get("content-length") or 0) + have
        done = have
        mode = "ab" if have and getattr(r, "status", 200) == 206 else "wb"
        if mode == "wb":
            done = 0
        with open(dst, mode) as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
                done += len(chunk)
                if total:
                    pct = done * 100 // total
                    print(f"\r   {os.path.basename(dst)} {done//1048576}/{total//1048576}MB {pct}%", end="", flush=True)
        print()
    return dst


def tree(repo, kind="models", path=""):
    url = f"{HF}/api/{kind}/{repo}/tree/main" + (f"/{urllib.parse.quote(path)}" if path else "")
    return json.loads(http_get(url))


def fix_name(name: str) -> str:
    """zip 里的中文名常是 GBK 被当 cp437 解出来的乱码，回滚一次"""
    try:
        return name.encode("cp437").decode("gbk")
    except Exception:
        return name


def wav_duration(path: str) -> float:
    try:
        with wave.open(path, "rb") as w:
            return w.getnframes() / float(w.getframerate())
    except Exception:
        return 0.0


def to_wav32k(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", "32000", dst], check=True)


def transcribe_ref(wav_path):
    """调本机 SenseVoice 给参考音写字幕（16k 单声道）"""
    py = os.path.join(ROOT, "runtime", "python311", "python.exe")
    script = os.path.join(ROOT, "app", "py", "asr_server.py")
    tmp16 = wav_path + ".16k.wav"
    try:
        subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", wav_path, "-ac", "1", "-ar", "16000", tmp16], check=True)
        p = subprocess.run(
            [py, script],
            input=json.dumps({"id": 1, "wav": tmp16.replace("\\", "/")}, ensure_ascii=False) + "\n",
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=300,
        )
        for line in (p.stdout or "").splitlines():
            if line.startswith("{") and '"text"' in line:
                return json.loads(line)["text"].strip()
    except Exception as e:
        log(f"   听写失败：{e}")
    finally:
        try:
            os.remove(tmp16)
        except OSError:
            pass
    return ""


# ---------------------------------------------------------------- 崩铁
def list_star():
    files = [f["path"] for f in tree(STAR_REPO) if f["path"].endswith(".zip")]
    log("崩铁角色包（%d）：" % len(files))
    log("  " + "  ".join(os.path.basename(f)[:-4] for f in files))


def install_star(name: str):
    os.makedirs(PACKS, exist_ok=True)
    zpath = os.path.join(PACKS, name + ".zip")
    url = f"{HF}/{STAR_REPO}/resolve/main/{urllib.parse.quote(name)}.zip"
    if not os.path.exists(zpath) or os.path.getsize(zpath) < 1024 * 1024:
        log(f"[star] 下载 {name}.zip")
        http_get(url, zpath)

    out = os.path.join(MODEL_VOICES, "星铁-" + name)
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        with zipfile.ZipFile(zpath) as z:
            for info in z.infolist():
                if info.is_dir():
                    continue
                real = fix_name(info.filename)
                info.filename = real
                z.extract(info, td)
        s1 = s2 = ref = None
        prompt = ""
        for dirpath, _, files in os.walk(td):
            for f in files:
                p = os.path.join(dirpath, f)
                low = f.lower()
                if low.endswith(".ckpt"):
                    s1 = p
                elif low.endswith(".pth"):
                    s2 = p
                elif low.endswith(".wav") and ref is None:
                    ref = p
                    prompt = os.path.splitext(os.path.basename(f))[0]
                    prompt = prompt.split("-", 1)[-1] if prompt.startswith("说话-") else prompt
        if not (s1 and s2):
            raise SystemExit(f"[star] {name} 包里没有 ckpt/pth，跳过")
        shutil.copy2(s1, os.path.join(out, "s1.ckpt"))
        shutil.copy2(s2, os.path.join(out, "s2.pth"))
        if ref:
            to_wav32k(ref, os.path.join(out, "ref.wav"))
            with open(os.path.join(out, "ref.txt"), "w", encoding="utf-8") as f:
                f.write(prompt)
    meta = {"source": f"{STAR_REPO}/{name}.zip", "kind": "model", "note": "崩坏：星穹铁道"}
    with open(os.path.join(out, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    log(f"[star] 完成 → models\\voices\\星铁-{name}  （参考文本：{prompt[:30]}…）" if prompt else f"[star] 完成 → {out}")


# ---------------------------------------------------------------- 绝区零
def zzz_archives(group=None):
    groups = [group] if group else ["11-500"]
    out = []
    for g in groups:
        try:
            out += [f["path"] for f in tree(ZZZ_REPO, "datasets", f"speaker-archives/Chinese/{g}") if f["path"].endswith(".zip")]
        except Exception as e:
            log(f"  （{g} 列目录失败：{e}）")
    return out


def list_zzz(group=None):
    files = zzz_archives(group)
    log("绝区零语音包（%d）：" % len(files))
    names = sorted(os.path.basename(f)[:-4] for f in files)
    for i in range(0, len(names), 8):
        log("  " + "  ".join(names[i : i + 8]))


def resolve_zzz(speaker: str):
    """按名字在两个分组里找真实路径（大小写不敏感）"""
    cands = []
    for g in ("11-500", "1-10"):
        try:
            for f in tree(ZZZ_REPO, "datasets", f"speaker-archives/Chinese/{g}"):
                if f["path"].endswith(".zip"):
                    cands.append((os.path.basename(f["path"])[:-4], f["path"]))
        except Exception:
            pass
    for n, p in cands:
        if n == speaker:
            return n, p
    for n, p in cands:
        if n.lower() == speaker.lower():
            return n, p
    return None, None


def install_zzz(speaker: str, group: str = "11-500", zh: str | None = None):
    real, relpath = resolve_zzz(speaker)
    if not relpath:
        raise SystemExit(f"[zzz] 未找到角色语音包：{speaker}（用 list zzz 看完整列表）")
    os.makedirs(PACKS, exist_ok=True)
    zpath = os.path.join(PACKS, "zzz-" + real + ".zip")
    legacy = os.path.join(PACKS, real + ".zip")
    if not os.path.exists(zpath) and os.path.exists(legacy):
        zpath = legacy
    url = f"{HF}/datasets/{ZZZ_REPO}/resolve/main/{urllib.parse.quote(relpath)}"
    ok = os.path.exists(zpath) and os.path.getsize(zpath) > 100 * 1024
    for attempt in range(1, 4):
        if ok:
            try:
                zipfile.ZipFile(zpath).testzip()
                break
            except Exception:
                log(f"   {real}.zip 校验失败，重下（{attempt}/3）")
                try:
                    os.remove(zpath)
                except OSError:
                    pass
                ok = False
        log(f"[zzz] 下载 {real}.zip")
        http_get(url, zpath)
        ok = True
    if not ok:
        raise SystemExit(f"[zzz] {real}.zip 下载失败，跳过")

    best = None  # (score, wav_path, text)
    with tempfile.TemporaryDirectory() as td:
        with zipfile.ZipFile(zpath) as z:
            z.extractall(td)
        for dirpath, _, files in os.walk(td):
            for f in files:
                if not f.endswith(".json"):
                    continue
                jp = os.path.join(dirpath, f)
                wp = jp[:-5] + ".wav"
                if not os.path.exists(wp):
                    continue
                try:
                    meta = json.loads(open(jp, encoding="utf-8").read())
                except Exception:
                    continue
                text = (meta.get("transcription") or "").strip()
                dur = wav_duration(wp)
                if not (3.0 <= dur <= 10.0):
                    continue
                # 优先剧情/闲聊，其次战斗；越接近 6 秒越好；有字幕的优先
                pref = 2 if meta.get("voiceType") in ("Level", "Chat", "Story", "Idle", "Daily") else 1
                score = pref * 10 + (6 if len(text) >= 8 else 0) + len(text) / 10 - abs(dur - 6.0)
                if best is None or score > best[0]:
                    best = (score, wp, text, dur)
        if best is None:
            # 没有单条合格的：拿最长的几条拼成 3~9.5 秒
            clips = []
            for dirpath, _, files in os.walk(td):
                for f in files:
                    if not f.endswith(".json"):
                        continue
                    jp = os.path.join(dirpath, f)
                    wp2 = jp[:-5] + ".wav"
                    if not os.path.exists(wp2):
                        continue
                    try:
                        meta = json.loads(open(jp, encoding="utf-8").read())
                    except Exception:
                        continue
                    text2 = (meta.get("transcription") or "").strip()
                    clips.append((wav_duration(wp2), wp2, text2))
            clips.sort(reverse=True)
            picked, total, texts = [], 0.0, []
            for d2, wp2, text2 in clips:
                if d2 <= 0 or total + d2 > 9.2:
                    continue
                picked.append(wp2)
                texts.append(text2)
                total += d2 + 0.25
                if total >= 3.2:
                    break
            if not picked:
                raise SystemExit(f"[zzz] {real} 没有可用的 3-10 秒语音，跳过")
            merged = os.path.join(td, "_merged.wav")
            args = [FFMPEG, "-y", "-loglevel", "error"]
            for wp2 in picked:
                args += ["-i", wp2]
            filt = "".join(f"[{i}:a]" for i in range(len(picked))) + f"concat=n={len(picked)}:v=0:a=1[out]"
            args += ["-filter_complex", filt, "-map", "[out]", merged]
            subprocess.run(args, check=True)
            best = (0, merged, "；".join(texts), total)
        _, wp, text, dur = best
        if not text:
            # 包里没有字幕：用本机 SenseVoice 自己听写一段
            log(f"   {real} 缺字幕，用 SenseVoice 自动听写…")
            text = transcribe_ref(wp) or ""
        label = zh or ZZZ_ZH.get(real) or ZZZ_ZH.get(real.capitalize()) or real
        dst = os.path.join(CLONE_VOICES, f"绝区零-{label}.wav")
        to_wav32k(wp, dst)
    with open(os.path.join(CLONE_VOICES, f"绝区零-{label}.txt"), "w", encoding="utf-8") as f:
        f.write(text)
    log(f"[zzz] 完成 → voices\\绝区零-{label}.wav  （{dur:.1f}s，参考文本：{text[:24]}…）")


def main():
    ap = argparse.ArgumentParser(description="Fairy 音色包导入器")
    ap.add_argument("mode", choices=["list", "star", "zzz"])
    ap.add_argument("names", nargs="*")
    ap.add_argument("--group", default="11-500", help="绝区零语音包分组（默认 11-500）")
    ap.add_argument("--file", help="从文件读角色名（一行一个，便于批量）")
    args = ap.parse_args()

    os.makedirs(MODEL_VOICES, exist_ok=True)
    os.makedirs(CLONE_VOICES, exist_ok=True)

    if args.mode == "list":
        what = args.names[0] if args.names else "star"
        list_star() if what == "star" else list_zzz(args.group)
        return
    if args.file:
        with open(args.file, encoding="utf-8") as f:
            args.names += [l.strip() for l in f if l.strip() and not l.startswith("#")]
    if not args.names:
        raise SystemExit("请给出角色名，例如：star 三月七 / zzz Anby")
    for n in args.names:
        try:
            install_star(n) if args.mode == "star" else install_zzz(n, args.group)
        except SystemExit as e:
            log(str(e))
        except Exception as e:
            log(f"[{args.mode}] {n} 失败：{type(e).__name__}: {e}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
