<#
.SYNOPSIS
  Renderiza tools/og-image.html a frontend/og.jpg (1200×630) con Edge o Chrome sin interfaz.
#>
$ErrorActionPreference = 'Stop'
$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'No se encontró Edge ni Chrome.' }

$source = (Resolve-Path (Join-Path $PSScriptRoot 'og-image.html')).Path
$out = Join-Path (Split-Path $PSScriptRoot -Parent) 'frontend\og-raw.png'
$profile = Join-Path $env:TEMP 'arbol-og-profile'
if (Test-Path $out) { Remove-Item $out }

$browserArgs = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1200,630', '--virtual-time-budget=5000', "--user-data-dir=$profile",
  "--screenshot=$out", ([Uri]$source).AbsoluteUri)
Start-Process -FilePath $browser -ArgumentList $browserArgs -Wait -NoNewWindow
if (-not (Test-Path $out)) { throw 'No se generó la imagen.' }
# JPEG: WhatsApp no siempre muestra vistas previas de más de ~300 KB.
Add-Type -AssemblyName System.Drawing
$jpg = Join-Path (Split-Path $out -Parent) 'og.jpg'
$img = [System.Drawing.Image]::FromFile($out)
try {
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
  $params = New-Object System.Drawing.Imaging.EncoderParameters 1
  $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 88L
  $img.Save($jpg, $codec, $params)
} finally { $img.Dispose() }
Remove-Item $out
Write-Host ("Listo: {0} ({1:N0} KB)" -f $jpg, ((Get-Item $jpg).Length / 1KB))
