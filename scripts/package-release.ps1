$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Remove legacy portal-named files & archives if present
$legacyFiles = @(
  (Join-Path $root 'src\game\systems\PokiBridge.js'),
  (Join-Path $root 'scripts\prepare-poki.ps1'),
  (Join-Path $root 'thief-chase-3d-poki.zip'),
  (Join-Path $root 'thief-chase-3d-crazygames.zip'),
  (Join-Path $root 'thief-chaser-poki.zip')
)
foreach ($f in $legacyFiles) {
  if (Test-Path $f) { Remove-Item $f -Force }
}

$photoDir = Join-Path $root 'photo'
$publicDir = Join-Path $root 'public'
New-Item -ItemType Directory -Force -Path $photoDir | Out-Null

function Save-Jpeg {
  param(
    [System.Drawing.Image]$Image,
    [string]$OutPath,
    [long]$Quality = 82
  )
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
    Where-Object { $_.MimeType -eq 'image/jpeg' } |
    Select-Object -First 1
  $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
    [System.Drawing.Imaging.Encoder]::Quality,
    $Quality
  )
  $Image.Save($OutPath, $codec, $encParams)
}

function Resize-And-Export {
  param(
    [string]$SourcePath,
    [string]$OutPng,
    [string]$OutJpg,
    [int]$MaxWidth = 1280,
    [long]$JpgQuality = 82
  )
  if (-not (Test-Path $SourcePath)) { return $false }

  $src = [System.Drawing.Image]::FromFile($SourcePath)
  try {
    $scale = if ($src.Width -gt $MaxWidth) { $MaxWidth / [double]$src.Width } else { 1.0 }
    $w = [Math]::Max(1, [int][Math]::Round($src.Width * $scale))
    $h = [Math]::Max(1, [int][Math]::Round($src.Height * $scale))

    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    try {
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.DrawImage($src, 0, 0, $w, $h)
      $g.Dispose()

      if ($OutPng) { $bmp.Save($OutPng, [System.Drawing.Imaging.ImageFormat]::Png) }
      if ($OutJpg) { Save-Jpeg -Image $bmp -OutPath $OutJpg -Quality $JpgQuality }
    } finally {
      $bmp.Dispose()
    }
  } finally {
    $src.Dispose()
  }
  return $true
}

$brainDir = 'C:\Users\Kaviyarasan\.gemini\antigravity\brain\c738f76d-556f-402f-8a0d-61708902129a'
$uploadsDir = Join-Path $brainDir '.user_uploaded'

# 1. Populate photo/ with 3 gameplay screenshots in BOTH PNG and JPEG formats
$shot1Src = Join-Path $uploadsDir 'media_1797869090069_50c9b997.jpg'
$shot2Src = Join-Path $uploadsDir 'media_1797267435593_2ae37632.jpg'
$shot3Src = Join-Path $brainDir 'title_cover_thief_chaser_1798181275119.jpg'

Resize-And-Export -SourcePath $shot1Src `
  -OutPng (Join-Path $photoDir 'gameplay-1-desktop.png') `
  -OutJpg (Join-Path $photoDir 'gameplay-1-desktop.jpg') `
  -MaxWidth 1280 -JpgQuality 84 | Out-Null

Resize-And-Export -SourcePath $shot2Src `
  -OutPng (Join-Path $photoDir 'gameplay-2-mobile.png') `
  -OutJpg (Join-Path $photoDir 'gameplay-2-mobile.jpg') `
  -MaxWidth 720 -JpgQuality 84 | Out-Null

$ok3 = Resize-And-Export -SourcePath $shot3Src `
  -OutPng (Join-Path $photoDir 'gameplay-3-city-chase.png') `
  -OutJpg (Join-Path $photoDir 'gameplay-3-city-chase.jpg') `
  -MaxWidth 1280 -JpgQuality 84

if ($ok3) {
  Copy-Item (Join-Path $photoDir 'gameplay-3-city-chase.jpg') (Join-Path $photoDir 'title-cover.jpg') -Force
}

# 2. Shrink public/title-icon.jpg to crisp 256x256 icon & keep heavy cover out of dist/
$iconSrc = Join-Path $publicDir 'title-icon.jpg'
if (Test-Path $iconSrc) {
  $tmpIcon = Join-Path $publicDir 'title-icon.opt.jpg'
  Resize-And-Export -SourcePath $iconSrc -OutPng $null -OutJpg $tmpIcon -MaxWidth 256 -JpgQuality 82 | Out-Null
  Move-Item $tmpIcon $iconSrc -Force
}
$unusedPublicCover = Join-Path $publicDir 'title-cover.jpg'
if (Test-Path $unusedPublicCover) {
  Remove-Item $unusedPublicCover -Force
}

Write-Host "`n[1/4] Generated photo/ screenshots:" -ForegroundColor Cyan
(Get-ChildItem $photoDir | Select-Object Name, @{Name='KB';Expression={[math]::Round($_.Length / 1KB, 1)}} | Format-Table -AutoSize | Out-String) | Write-Host

# 3. Run full test suite & production Vite build
Write-Host "`n[2/4] Running npm test..." -ForegroundColor Cyan
npm test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n[3/4] Building compact production bundle..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 4. Measure dist/ size & package standalone root-level HTML5 ZIP
$distDir = Join-Path $root 'dist'
$distFiles = Get-ChildItem $distDir -File -Recurse
$totalBytes = ($distFiles | Measure-Object -Property Length -Sum).Sum
$totalMB = [math]::Round($totalBytes / 1MB, 3)

Write-Host "`n[4/4] Release dist/ bundle summary:" -ForegroundColor Cyan
($distFiles | Select-Object Name, @{Name='KB';Expression={[math]::Round($_.Length / 1KB, 2)}} | Format-Table -AutoSize | Out-String) | Write-Host
Write-Host ("Total files: {0} | Total unzipped size: {1} MB" -f $distFiles.Count, $totalMB) -ForegroundColor Green

$webZip = Join-Path $root 'thief-chaser-web.zip'
Compress-Archive -Path (Join-Path $distDir '*') -DestinationPath $webZip -Force
$zipKB = [math]::Round((Get-Item $webZip).Length / 1KB, 1)
Write-Host ("Created HTML5 release archive: {0} ({1} KB)" -f $webZip, $zipKB) -ForegroundColor Green
