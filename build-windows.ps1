$ErrorActionPreference = "Stop"

Write-Host "Building Peripheral Hub Windows installer..." -ForegroundColor Cyan
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "Node.js/npm is missing. Install Node.js LTS first: https://nodejs.org/"
}
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw "Rust is missing. Install Rust stable with rustup: https://rustup.rs/"
}

npm install
npm run tauri -- build

$installerDir = Join-Path $PSScriptRoot "src-tauri\target\release\bundle\nsis"
$installers = Get-ChildItem $installerDir -Filter "*.exe" -ErrorAction SilentlyContinue
if (-not $installers) {
    throw "Build completed without finding an NSIS installer in $installerDir"
}
Write-Host "Installer(s):" -ForegroundColor Green
$installers | Select-Object -ExpandProperty FullName
