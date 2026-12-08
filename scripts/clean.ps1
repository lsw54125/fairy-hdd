# 清理临时文件（保留成片与日志）
$root = Split-Path -Parent $PSScriptRoot
$tmp = Join-Path $root "logs\tmp"
if (Test-Path $tmp) {
  $before = (Get-ChildItem $tmp -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  Get-ChildItem $tmp -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  $mb = [math]::Round(($before / 1MB), 1)
  Write-Host "已清理 $tmp （释放约 $mb MB）" -ForegroundColor Green
} else {
  Write-Host "$tmp 不存在，无需清理"
}

# 旧日志滚动：保留最近 5 个成片
$exp = Join-Path $root "exports"
if (Test-Path $exp) {
  Get-ChildItem $exp -Filter *.mp4 | Sort-Object LastWriteTime -Descending |
    Select-Object -Skip 5 | Remove-Item -Force -ErrorAction SilentlyContinue
}
