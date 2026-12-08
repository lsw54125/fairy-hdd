# FairyCall 启动器：先确保引擎服务在跑，再开界面
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)   # repo root
$fairy = $root   # the engine ships in this repo; historically this pointed at an external checkout
$enginePort = 7801

function Test-Engine {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:$enginePort/health" -TimeoutSec 2
    return $r.ok -eq $true
  } catch { return $false }
}

if (-not (Test-Engine)) {
  Write-Host "启动引擎服务（$fairy\engine\server.mjs）…" -ForegroundColor Cyan
  Start-Process -FilePath "node" -ArgumentList @("$fairy\engine\server.mjs", "$enginePort") `
    -WorkingDirectory $fairy -WindowStyle Hidden `
    -RedirectStandardOutput "$fairy\logs\engine-out.log" -RedirectStandardError "$fairy\logs\engine-err.log"
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 700
    if (Test-Engine) { break }
  }
  if (-not (Test-Engine)) { Write-Host "引擎启动失败，看 $fairy\logs\engine-err.log" -ForegroundColor Red; exit 1 }
  Write-Host "引擎就绪" -ForegroundColor Green
} else {
  Write-Host "引擎已在运行" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "  Fairy III · H.D.D" -ForegroundColor Cyan
Write-Host "  信息模式：点侧栏「Fairy III」" -ForegroundColor DarkGray
Write-Host "  通话模式：点「发起通话」，直接说话，停顿即接话，可随时打断" -ForegroundColor DarkGray
Write-Host ""

Push-Location $root
try {
  & "$root\node_modules\electron\dist\electron.exe" .
} finally {
  Pop-Location
}
