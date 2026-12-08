# 续装崩铁剩余角色（3 片并发，已装的自动跳过）
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$py = Join-Path $root "runtime\python311\python.exe"
$installer = Join-Path $root "app\scripts\install_voice.py"

$all = Get-Content (Join-Path $root "logs\star-all.txt") -Encoding UTF8 | Where-Object { $_.Trim() -ne "" }
$mv = Join-Path $root "models\voices"
$done = @()
if (Test-Path $mv) {
  $done = Get-ChildItem $mv -Directory | Where-Object { $_.Name -like "星铁-*" } | ForEach-Object { $_.Name -replace "^星铁-", "" }
}
$todo = @($all | Where-Object { $done -notcontains $_ })
Write-Host "待装 $($todo.Count) 个角色" -ForegroundColor Cyan
if ($todo.Count -eq 0) { return }

$shards = @(@(), @(), @())
for ($i = 0; $i -lt $todo.Count; $i++) { $shards[$i % 3] += $todo[$i] }

$jobs = @()
for ($i = 0; $i -lt 3; $i++) {
  if ($shards[$i].Count -eq 0) { continue }
  $f = Join-Path $root "logs\star-shard$($i + 1).txt"
  $shards[$i] | Set-Content -Path $f -Encoding UTF8
  $log = Join-Path $root "logs\dl-shard$($i + 1).log"
  $jobs += Start-Process -FilePath $py -ArgumentList @($installer, "star", "--file", $f) `
    -WorkingDirectory $root -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
  Write-Host "  分片 $($i + 1): $($shards[$i].Count) 个 → $log" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "后台安装中（可关闭此窗口，进程继续）。查看进度：" -ForegroundColor Green
Write-Host "  .\scripts\voice-progress.ps1" -ForegroundColor White
