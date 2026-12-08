# 可选引擎 / 备用权重（默认不安装，按需拉取）
# 用法： .\scripts\dl-optional.ps1 -What ming    |    .\scripts\dl-optional.ps1 -What indextts
param([Parameter(Mandatory = $true)][ValidateSet("ming", "indextts", "fish")]$What)

$root = Split-Path -Parent $PSScriptRoot
$ms = "https://modelscope.cn/api/v1/models"

function Get-MS($repo, $file, $out) {
  $url = "$ms/$repo/repo?Revision=master&FilePath=$file"
  $dst = Join-Path $root $out
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  Write-Host "→ $file" -ForegroundColor Cyan
  curl.exe -sL -o $dst $url
  $mb = [math]::Round((Get-Item $dst).Length / 1MB, 1)
  Write-Host "  $out  $mb MB" -ForegroundColor DarkGray
}

switch ($What) {
  "ming" {
    # Ming-3.0-tts 0.5B：低配备用 TTS（需要 transformers 直跑）
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "model.safetensors" "models/tts/ming/model.safetensors"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "config.json" "models/tts/ming/config.json"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "tokenizer.json" "models/tts/ming/tokenizer.json"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "tokenizer_config.json" "models/tts/ming/tokenizer_config.json"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "vocab.json" "models/tts/ming/vocab.json"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "merges.txt" "models/tts/ming/merges.txt"
    Get-MS "inclusionAI/Ming-3.0-tts-0.5b" "campplus.onnx" "models/tts/ming/campplus.onnx"
    Write-Host "完成。把 config.json 的 tts.engine 改成 `"ming`" 后重启。" -ForegroundColor Green
  }
  "indextts" {
    Write-Host "IndexTTS 需要上游代码仓库 + 权重；当前仅保留接口位。" -ForegroundColor Yellow
    Write-Host "权重： https://modelscope.cn/models/IndexTeam/IndexTTS-2.5" -ForegroundColor DarkGray
  }
  "fish" {
    Write-Host "Fish Speech 需要 ≥8GB 显存，6GB 卡不建议安装。" -ForegroundColor Yellow
  }
}
