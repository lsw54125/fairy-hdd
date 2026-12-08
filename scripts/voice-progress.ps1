# 音色包安装进度（崩铁 52 个角色）
$root = Split-Path -Parent $PSScriptRoot
$mv = Join-Path $root "models\voices"
$all = Get-Content (Join-Path $root "logs\star-all.txt") -Encoding UTF8 | Where-Object { $_.Trim() -ne "" }
$done = @()
if (Test-Path $mv) {
  $done = Get-ChildItem $mv -Directory | Where-Object { $_.Name -like "星铁-*" } | ForEach-Object { $_.Name -replace "^星铁-", "" }
}
$zzz = 0
if (Test-Path (Join-Path $root "voices")) {
  $zzz = (Get-ChildItem (Join-Path $root "voices") -Filter "绝区零-*.wav").Count
}

$total = $all.Count
$have = ($all | Where-Object { $done -contains $_ }).Count
$pct = if ($total) { [math]::Round($have * 100 / $total) } else { 0 }

Write-Host ""
Write-Host "  崩铁  $have / $total  ($pct%)" -ForegroundColor Cyan
Write-Host "  绝区零 $zzz 个克隆音色" -ForegroundColor Cyan
$size = if (Test-Path $mv) { [math]::Round(((Get-ChildItem $mv -Recurse -File | Measure-Object Length -Sum).Sum) / 1GB, 2) } else { 0 }
Write-Host "  磁盘  models\voices = $size GB" -ForegroundColor DarkGray
Write-Host ""

$todo = $all | Where-Object { $done -notcontains $_ }
if ($todo.Count -gt 0) {
  Write-Host "  待装：" -ForegroundColor Yellow
  Write-Host "    " + (($todo | Select-Object -First 20) -join "  ") -ForegroundColor DarkGray
  if ($todo.Count -gt 20) { Write-Host "    …还有 $($todo.Count - 20) 个" -ForegroundColor DarkGray }
  Write-Host ""
  Write-Host "  继续安装（可重复执行，已装的会跳过）：" -ForegroundColor Green
  Write-Host "    .\scripts\resume-star.ps1" -ForegroundColor White
} else {
  Write-Host "  崩铁角色已全部装完 ✅" -ForegroundColor Green
}
Write-Host ""
