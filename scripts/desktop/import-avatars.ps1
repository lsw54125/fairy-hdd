# 批量导入音色头像
# 用法： .\scripts\import-avatars.ps1 -From "D:\图片\米哈游"
# 说明：把图片按「角色名」命名（如 希儿.png / 星铁-希儿.png / 安比.webp），
#       拷到 voices\avatars\<角色名>.<扩展名>，FairyCall 会自动加载（无需重启，重开弹窗即可）。
param(
  [Parameter(Mandatory = $true)][string]$From,
  [switch]$List
)

$root = Split-Path -Parent $PSScriptRoot
$fairy = Split-Path -Parent $root   # repo root (scripts/desktop -> scripts -> repo)
$dst = Join-Path $fairy "voices\avatars"
New-Item -ItemType Directory -Force -Path $dst | Out-Null

if ($List) {
  Write-Host "已有头像：" -ForegroundColor Cyan
  Get-ChildItem $dst -File | ForEach-Object { Write-Host "  $($_.BaseName)  ($([math]::Round($_.Length / 1KB))KB)" }
  return
}

if (-not (Test-Path $From)) { Write-Host "目录不存在：$From" -ForegroundColor Red; exit 1 }

$exts = ".png", ".jpg", ".jpeg", ".webp", ".gif"
$files = Get-ChildItem $From -File | Where-Object { $exts -contains $_.Extension.ToLower() }
Write-Host "找到 $($files.Count) 张图片" -ForegroundColor Cyan
if ($files.Count -eq 0) { return }

# 音色名清单（从引擎的 health 接口拿不到名字，这里直接扫目录，保证离线可用）
$voiceNames = @()
$voicesDir = Join-Path $fairy "voices"
$modelsDir = Join-Path $fairy "models\voices"
if (Test-Path $voicesDir) {
  $voiceNames += Get-ChildItem $voicesDir -File -Filter *.wav | ForEach-Object { $_.BaseName }
}
if (Test-Path $modelsDir) {
  $voiceNames += Get-ChildItem $modelsDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName "s1.ckpt") } | ForEach-Object { $_.Name }
}

# 去掉「星铁-」「绝区零-」「sapi-」前缀后的短名，便于匹配
$alias = @{}
foreach ($n in $voiceNames) {
  $short = $n -replace '^(星铁-|绝区零-|sapi-)', ''
  $alias[$short.ToLower()] = $short
  $alias[$n.ToLower()] = $short
}

$copied = 0
$skipped = @()
foreach ($f in $files) {
  $key = $f.BaseName.ToLower()
  if ($alias.ContainsKey($key)) {
    $short = $alias[$key]
    $target = Join-Path $dst ($short + $f.Extension.ToLower())
    Copy-Item $f.FullName $target -Force
    Write-Host "  ✓ $($f.Name)  →  avatars\$short$($f.Extension.ToLower())" -ForegroundColor Green
    $copied++
  } else {
    $skipped += $f.Name
  }
}

Write-Host ""
Write-Host "导入完成：$copied 张" -ForegroundColor Cyan
if ($skipped.Count -gt 0) {
  Write-Host "未匹配（文件名需等于角色名）：$($skipped -join ', ')" -ForegroundColor Yellow
  Write-Host "提示：用 .\scripts\import-avatars.ps1 -From $From -List 看已有头像" -ForegroundColor DarkGray
}
