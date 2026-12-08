# 下载/补齐运行资源（模型 + 引擎源码 + 音色）
# 用法： npm run setup   或   .\scripts\setup-resources.ps1 [-Voices]
param(
  [switch]$Voices,   # 额外安装崩铁/绝区零角色音色（约 12GB）
  [switch]$SkipEngine
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $root "runtime\python311\python.exe"
$ms = "https://modelscope.cn/api/v1/models"

function Need($p) { -not (Test-Path (Join-Path $root $p)) }

function Fetch($repo, $file, $out) {
  $dst = Join-Path $root $out
  if (Test-Path $dst) { Write-Host "  跳过（已存在）$out" -ForegroundColor DarkGray; return }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  $url = "$ms/$repo/repo?Revision=master&FilePath=$file"
  Write-Host "  ↓ $out" -ForegroundColor Cyan
  & curl.exe -sL --retry 4 -o $dst $url
  if (-not (Test-Path $dst)) { throw "下载失败：$file" }
}

Write-Host "`n  Fairy Ⅲ · H.D.D 资源安装`n" -ForegroundColor Cyan

# 1) Python 运行时（若安装包未自带）
if (Need "runtime\python311\python.exe") {
  Write-Host "[1/4] 安装 Python 3.11 运行时" -ForegroundColor Yellow
  $zip = Join-Path $env:TEMP "python-3.11.9-amd64.exe"
  & curl.exe -sL -o $zip "https://registry.npmmirror.com/-/binary/python/3.11.9/python-3.11.9-amd64.exe"
  & $zip /quiet TargetDir="$root\runtime\python311" Include_pip=1 Include_launcher=0 Include_test=0 InstallAllUsers=0 PrependPath=0 Shortcuts=0 AssociateFiles=0
  Start-Sleep -Seconds 3
  & $py -m pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple | Out-Null
  Write-Host "  基础依赖（torch 等，约 6GB，走南大镜像）" -ForegroundColor DarkGray
  & $py -m pip install --proxy "" -q "numpy<2.0" scipy soundfile librosa==0.10.2 transformers "pytorch-lightning>=2.4" cn2an pypinyin g2p_en jieba jieba_fast wordsegment split-lang fast_langdetect rotary_embedding_torch ToJyutping x_transformers "torchmetrics<=1.5" "pydantic<=2.10.6" "peft<0.18.0" ffmpeg-python PyYAML chardet psutil tqdm opencc-python-reimplemented g2pk2 ko_pron matplotlib nltk inflect unidecode num2words resampy onnxruntime sherpa-onnx
  & $py -m pip install --proxy "" -q --no-deps torch==2.7.1+cu126 torchaudio==2.7.1+cu126 --index-url https://mirrors.nju.edu.cn/pytorch/whl/cu126/
} else {
  Write-Host "[1/4] Python 运行时已存在" -ForegroundColor DarkGray
}

# 2) 语言模型
Write-Host "[2/4] 语言模型 Qwen2.5-3B-Instruct Q4_K_M" -ForegroundColor Yellow
Fetch "Qwen/Qwen2.5-3B-Instruct-GGUF" "qwen2.5-3b-instruct-q4_k_m.gguf" "models/llm/qwen2.5-3b-instruct-q4_k_m.gguf"

# 3) 听写模型
Write-Host "[3/4] SenseVoice 听写模型" -ForegroundColor Yellow
if (Need "models\asr\sensevoice\model.int8.onnx") {
  & (Join-Path $root "scripts\fetch-verify.sh") "https://hf-mirror.com/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/main/model.int8.onnx" "models/asr/sensevoice/model.int8.onnx"
  & (Join-Path $root "scripts\fetch-verify.sh") "https://hf-mirror.com/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/main/tokens.txt" "models/asr/sensevoice/tokens.txt"
} else {
  Write-Host "  跳过（已存在）" -ForegroundColor DarkGray
}

# 4) TTS 底模 + 源码
if (-not $SkipEngine) {
  Write-Host "[4/4] GPT-SoVITS 底模 + 源码" -ForegroundColor Yellow
  if (Need "models\tts\gpt-sovits\gsv-v2final-pretrained\s2G2333k.pth") {
    foreach ($f in @(
      "gsv-v2final-pretrained/s1bert25hz-5kh-longer-epoch=12-step=369668.ckpt",
      "gsv-v2final-pretrained/s2D2333k.pth",
      "gsv-v2final-pretrained/s2G2333k.pth",
      "chinese-hubert-base/pytorch_model.bin",
      "chinese-hubert-base/config.json",
      "chinese-roberta-wwm-ext-large/pytorch_model.bin",
      "chinese-roberta-wwm-ext-large/config.json",
      "chinese-roberta-wwm-ext-large/tokenizer.json",
      "sv/pretrained_eres2netv2w24s4ep4.ckpt"
    )) { Fetch "AI-ModelScope/GPT-SoVITS" $f ("models/tts/gpt-sovits/" + $f) }
  } else {
    Write-Host "  底模已存在" -ForegroundColor DarkGray
  }
  if (Need "engines\GPT-SoVITS\GPT_SoVITS\TTS_infer_pack\TTS.py") {
    Write-Host "  拉取 GPT-SoVITS 源码（jsDelivr）" -ForegroundColor DarkGray
    & (Join-Path $root "scripts\ghfetch.sh") "RVC-Boss/GPT-SoVITS" "engines/GPT-SoVITS"
  }
}

# 5) 音色（可选）
if ($Voices) {
  Write-Host "[+] 安装角色音色（崩铁 52 + 绝区零 28，约 12GB）" -ForegroundColor Yellow
  & $py (Join-Path $root "scripts\engine\install_voice.py") star --file (Join-Path $root "logs\star-all.txt")
  & $py (Join-Path $root "scripts\engine\install_voice.py") zzz --file (Join-Path $root "logs\zzz-extra.txt")
}

Write-Host "`n  完成，运行自检： npm run check`n" -ForegroundColor Green
