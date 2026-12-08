# Fairy 启动器
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path "$root\app\node_modules")) {
  Write-Host "首次运行：安装 Node 依赖…" -ForegroundColor Yellow
  Push-Location "$root\app"
  npm install --no-audit --no-fund
  npm install --no-audit --no-fund @node-llama-cpp/win-x64-cuda@3.22.3
  Pop-Location
}

Write-Host ""
Write-Host "  Fairy · 本地智能助手" -ForegroundColor Cyan
Write-Host "  LLM  : Qwen2.5 (llama.cpp / CUDA)" -ForegroundColor DarkGray
Write-Host "  ASR  : SenseVoice (sherpa-onnx / CPU)" -ForegroundColor DarkGray
Write-Host "  TTS  : GPT-SoVITS v2 (音色克隆 / CUDA)" -ForegroundColor DarkGray
Write-Host ""

Push-Location "$root\app"
try {
  & node_modules\.bin\electron.cmd . @args
} finally {
  Pop-Location
}
