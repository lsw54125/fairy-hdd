# 下载社区预训练的 GPT-SoVITS 角色音色（fine-tuned s1+s2）
# 用法示例：
#   .\scripts\dl-sovits-voice.ps1 -Repo 2DIPW/ATRI_GPT-SoVITS -Name atri `
#       -S1 atri-e10.ckpt -S2 atri_e25_s5250.pth `
#       -Ref "そうでした。時間もありませんし、そちらを優先します.wav" `
#       -Text "そうでした。時間もありませんし、そちらを優先します"
# 说明：走 hf-mirror（国内可达），文件落到 models\voices\<Name>\，并写 meta.json
param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [Parameter(Mandatory = $true)][string]$Name,
  [Parameter(Mandatory = $true)][string]$S1,
  [Parameter(Mandatory = $true)][string]$S2,
  [string]$Ref = "",
  [string]$Text = "",
  [string]$Note = ""
)

$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root "models\voices\$Name"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$base = "https://hf-mirror.com/$Repo/resolve/main"

function Fetch($remotePath, $localName) {
  $enc = ($remotePath -split '/' | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/'
  $url = "$base/$enc"
  $dst = Join-Path $dir $localName
  Write-Host "-> $remotePath" -ForegroundColor Cyan
  curl.exe -sL --max-time 1800 -o $dst $url
  if (Test-Path $dst) {
    $mb = [math]::Round((Get-Item $dst).Length / 1MB, 1)
    Write-Host "   $localName  $mb MB" -ForegroundColor DarkGray
  }
}

Fetch $S1 "s1.ckpt"
Fetch $S2 "s2.pth"
if ($Ref -ne "") { Fetch $Ref "ref.wav" }
if ($Text -ne "") { Set-Content -Path (Join-Path $dir "ref.txt") -Value $Text -Encoding UTF8 }

$meta = @{ repo = $Repo; note = $Note; fetchedAt = (Get-Date).ToString("s") } | ConvertTo-Json
Set-Content -Path (Join-Path $dir "meta.json") -Value $meta -Encoding UTF8

Write-Host ""
Write-Host "完成：models\voices\$Name" -ForegroundColor Green
Write-Host "在 Fairy 里点「更换音色」即可看到它（标记为「模型」），点一下就会把权重切过去。" -ForegroundColor DarkGray
Write-Host "参考音缺失时请手动放 ref.wav（3-10 秒该角色的语音），效果差别很大。" -ForegroundColor Yellow
