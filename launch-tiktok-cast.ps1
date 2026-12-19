param(
  [ValidateSet("fit", "1080p", "2k")]
  [string]$Preset = "fit",
  [string]$Size = "",
  [string]$Url = "http://localhost:5188/",
  [switch]$Frameless,
  [switch]$Top
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ExePath = Join-Path $Root "desktop-cast\target\release\mangatrade-live-cast.exe"

if (-not (Test-Path $ExePath)) {
  Write-Host "Building Rust Windows 2K Mobile Cast app..." -ForegroundColor Cyan
  Push-Location (Join-Path $Root "desktop-cast")
  cargo build --release
  Pop-Location
}

# Start TikTok Live bridge on 5174 if not already running
$bridgeUp = Get-NetTCPConnection -LocalPort 5174 -State Listen -ErrorAction SilentlyContinue
if (-not $bridgeUp) {
  Write-Host "Starting TikTok Live bridge on port 5174..." -ForegroundColor Cyan
  Start-Process -FilePath "node" -ArgumentList "server/tiktok-bridge.mjs" -WorkingDirectory $Root -WindowStyle Hidden
}

# Start Vite dev server on 5188 if not already running
$viteUp = Get-NetTCPConnection -LocalPort 5188 -State Listen -ErrorAction SilentlyContinue
if (-not $viteUp) {
  Write-Host "Starting BTCUSD M5 Live server on port 5188..." -ForegroundColor Cyan
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WorkingDirectory $Root -WindowStyle Hidden
  for ($i = 0; $i -lt 25; $i++) {
    Start-Sleep -Milliseconds 300
    try {
      $res = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
      if ($res.StatusCode -eq 200) { break }
    } catch {}
  }
}

$argsList = @("--preset", $Preset, "--url", $Url)
if ($Size -ne "") { $argsList += @("--size", $Size) }
if ($Frameless) { $argsList += "--frameless" }
if ($Top) { $argsList += "--top" }

Write-Host "Launching TikTok 2K HiDPI Cast Window (preset=$Preset) -> $Url" -ForegroundColor Green
Start-Process -FilePath $ExePath -ArgumentList $argsList -WorkingDirectory $Root
