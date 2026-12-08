#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Fairy TTS sidecar — GPT-SoVITS v2 音色克隆

协议：stdin/stdout 每行一个 JSON
  请求  {"id":1,"text":"你好","out":"C:/x.wav","text_lang":"zh","speed":1.0,
         "ref_audio":"voices/ref.wav","prompt_text":"参考音色文本"}
  响应  {"id":1,"ok":true,"out":"C:/x.wav","ms":1200,"dur":2.31}
"""
import json
import os
import io
import sys
import time
import wave

ENGINE = os.environ.get("FAIRY_TTS_DIR") or os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "engines", "GPT-SoVITS")
DEVICE = os.environ.get("FAIRY_TTS_DEVICE", "cuda")
REF_AUDIO = os.environ.get("FAIRY_TTS_REF", "")
PROMPT_TEXT = os.environ.get("FAIRY_TTS_PROMPT_TEXT", "")
PROMPT_LANG = os.environ.get("FAIRY_TTS_PROMPT_LANG", "zh")
VERSION = os.environ.get("FAIRY_TTS_VERSION", "v2")

sys.path.insert(0, ENGINE)
sys.path.insert(0, os.path.join(ENGINE, "GPT_SoVITS"))
os.chdir(ENGINE)

# 国内直连 HuggingFace 不通，统一走镜像；并预建 fast_langdetect 缓存目录
os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")
# g2p_en 依赖的 NLTK 数据：随项目放在 runtime/nltk_data（首次安装时从镜像拉取）
_NLTK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "runtime", "nltk_data")
if os.path.isdir(_NLTK):
    os.environ.setdefault("NLTK_DATA", _NLTK)
os.makedirs(os.path.join(ENGINE, "GPT_SoVITS", "pretrained_models", "fast_langdetect"), exist_ok=True)


def log(*a):
    print("[tts]", *a, file=sys.stderr, flush=True)


def write_wav(path, samples, sr, gain=1.0):
    """写 16bit PCM。GPT-SoVITS 的波形是 int16 量级的 float32（非 ±1），
    按峰值归一化到 -1dBFS 附近，否则笔记本扬声器上会显得“没声音”。"""
    import numpy as np

    x = np.asarray(samples, dtype="float32").reshape(-1)
    peak = float(np.abs(x).max()) if x.size else 0.0
    if peak > 1.5:  # int16 刻度
        x = x / 32768.0
        peak = peak / 32768.0
    if peak > 0:
        x = x * (0.89 / peak) * float(gain or 1.0)
    x = np.clip(x, -1.0, 1.0)
    pcm = (x * 32767.0).astype("<i2")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(int(sr))
        f.writeframes(pcm.tobytes())


def build():
    from GPT_SoVITS.TTS_infer_pack.TTS import TTS, TTS_Config

    cfg = {
        "custom": {
            "device": DEVICE,
            "is_half": DEVICE == "cuda",
            "version": VERSION,
            # 相对 pretrained_models 的默认路径由 mklink 指向 models/tts/gpt-sovits
        }
    }
    t = time.time()
    config = TTS_Config(cfg)
    tts = TTS(config)
    # 记住底模，便于切回
    BASE.update(
        s1=getattr(config, "t2s_weights_path", None),
        s2=getattr(config, "vits_weights_path", None),
        version=getattr(config, "version", VERSION),
    )
    # 底模也入缓存，这样从角色音色切回克隆时也是秒切
    try:
        if BASE["s1"] and BASE["s2"]:
            MODEL_CACHE[(BASE["s1"], BASE["s2"])] = (tts.t2s_model, tts.vits_model, snapshot_state(tts))
            CURRENT["key"] = (BASE["s1"], BASE["s2"])
            CURRENT.update(s1=BASE["s1"], s2=BASE["s2"])
    except Exception as e:
        log("底模入缓存失败:", e)
    log(f"GPT-SoVITS {VERSION} 就绪 {time.time()-t:.1f}s device={config.device} half={config.is_half}")
    return tts


BASE = {"s1": None, "s2": None, "version": VERSION}
CURRENT = {"s1": None, "s2": None}
# 已加载的权重缓存：key=(s1,s2) -> (t2s_model, vits_model, configs快照)
# 单个角色的 s1+s2 在显存里只有 ~100-200MB，缓存 8 个大约 1GB，换来秒级切换
MODEL_CACHE = {}
CACHE_LIMIT = int(os.environ.get("FAIRY_TTS_CACHE", "8"))


def reset_prompt_cache(tts):
    """换学模型后必须清掉参考音缓存，否则会用旧模型的语义特征。"""
    try:
        pc = getattr(tts, "prompt_cache", None)
        if isinstance(pc, dict):
            pc["ref_audio_path"] = None
            pc["prompt_semantic"] = None
            pc["refer_spec"] = []
            pc["aux_ref_audio_paths"] = []
    except Exception as e:
        log("reset prompt cache failed:", e)


def snapshot_state(tts):
    """只快照标量配置（configs 里混了张量，不能 deepcopy）"""
    cfg = tts.configs
    keys = [
        "version", "filter_length", "segment_size", "sampling_rate", "hop_length",
        "win_length", "n_speakers", "semantic_frame_rate", "use_vocoder",
        "t2s_weights_path", "vits_weights_path", "hz", "max_sec", "languages",
    ]
    snap = {k: getattr(cfg, k, None) for k in keys}
    snap["_is_v2pro"] = getattr(tts, "is_v2pro", False)
    return snap


def restore_state(tts, snap):
    cfg = tts.configs
    for k, v in snap.items():
        if k.startswith("_"):
            continue
        setattr(cfg, k, v)
    tts.is_v2pro = snap.get("_is_v2pro", False)


def ensure_model(tts, s1=None, s2=None):
    """按需切换模型音色；命中缓存则直接换指针（~几十毫秒）。"""
    s1 = s1 or BASE["s1"]
    s2 = s2 or BASE["s2"]
    if not s1 or not s2:
        return BASE["version"]
    key = (s1, s2)
    if CURRENT.get("key") == key:
        return tts.configs.version

    hit = MODEL_CACHE.get(key)
    if hit is not None:
        t2s, vits, snap = hit
        tts.t2s_model = t2s
        tts.vits_model = vits
        restore_state(tts, snap)
        CURRENT["key"] = key
        CURRENT.update(s1=s1, s2=s2)
        reset_prompt_cache(tts)
        log(f"缓存命中 {os.path.basename(s2)} -> {snap.get('version')}（秒切）")
        return snap.get("version")

    t = time.time()
    tts.init_vits_weights(s2)
    tts.init_t2s_weights(s1)
    MODEL_CACHE[key] = (tts.t2s_model, tts.vits_model, snapshot_state(tts))
    if len(MODEL_CACHE) > CACHE_LIMIT:
        old = next(iter(MODEL_CACHE))
        MODEL_CACHE.pop(old, None)
        try:
            import torch

            torch.cuda.empty_cache()
        except Exception:
            pass
    CURRENT["key"] = key
    CURRENT.update(s1=s1, s2=s2)
    reset_prompt_cache(tts)
    log(
        f"切换模型音色 {os.path.basename(s2)} -> {tts.configs.version} ({time.time()-t:.1f}s)"
        f" 缓存={len(MODEL_CACHE)}/{CACHE_LIMIT}"
    )
    return tts.configs.version


def synthesize(tts, req):
    text = (req.get("text") or "").strip()
    if not text:
        raise ValueError("empty text")
    version = ensure_model(tts, req.get("s1"), req.get("s2"))
    ref = req.get("ref_audio") or REF_AUDIO
    if not ref or not os.path.exists(ref):
        raise FileNotFoundError(f"缺少参考音色：{ref}（在界面里点「更换音色」录 3-10 秒）")
    prompt_text = req.get("prompt_text") or PROMPT_TEXT
    inputs = {
        "text": text,
        "text_lang": req.get("text_lang") or "zh",
        "ref_audio_path": ref,
        "prompt_text": prompt_text,
        "prompt_lang": req.get("prompt_lang") or PROMPT_LANG,
        "top_k": req.get("top_k", 15),
        "top_p": req.get("top_p", 1.0),
        "temperature": req.get("temperature", 1.0),
        "text_split_method": req.get("text_split_method", "cut5"),
        "batch_size": req.get("batch_size", 1),
        "speed_factor": float(req.get("speed", 1.0)),
        "fragment_interval": 0.3,
        "seed": req.get("seed", -1),
        "parallel_infer": True,
        "repetition_penalty": 1.35,
        "return_fragment": False,
        "streaming_mode": False,
    }
    import numpy as np

    chunks = []
    sr = 32000
    for sr_, audio in tts.run(inputs):
        sr = sr_
        chunks.append(np.asarray(audio, dtype="float32").reshape(-1))
    if not chunks:
        raise RuntimeError("没有合成出音频")
    data = np.concatenate(chunks)
    out = req["out"]
    write_wav(out, data, sr, gain=float(os.environ.get("FAIRY_TTS_GAIN", "1.0")))
    return out, sr, len(data) / float(sr), version


def main():
    try:
        tts = build()
    except Exception as e:
        import traceback

        traceback.print_exc()
        print(json.dumps({"ready": False, "error": repr(e)}), flush=True)
        return
    print(json.dumps({"ready": True, "engine": "gpt-sovits", "device": DEVICE, "version": VERSION}), flush=True)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as e:
            print(json.dumps({"ok": False, "error": f"bad json: {e}"}), flush=True)
            continue
        if req.get("cmd") == "quit":
            break
        if req.get("cmd") == "set_model":
            rid = req.get("id")
            try:
                v = ensure_model(tts, req.get("s1"), req.get("s2"))
                print(json.dumps({"id": rid, "ok": True, "version": v}, ensure_ascii=False), flush=True)
            except Exception as e:
                import traceback

                traceback.print_exc()
                print(json.dumps({"id": rid, "ok": False, "error": str(e)}, ensure_ascii=False), flush=True)
            continue
        rid = req.get("id")
        t0 = time.time()
        try:
            out, sr, dur, version = synthesize(tts, req)
            res = {
                "id": rid,
                "ok": True,
                "out": out,
                "sr": sr,
                "dur": round(dur, 2),
                "version": version,
                "ms": int((time.time() - t0) * 1000),
            }
        except Exception as e:
            import traceback

            traceback.print_exc()
            res = {"id": rid, "ok": False, "error": str(e)}
        print(json.dumps(res, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", line_buffering=True)
    main()
