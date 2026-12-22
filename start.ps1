# =============================================================================
#  start.ps1: starts the whole StegoLab website with ONE command.
#
#  Usage (PowerShell, inside the StegoLab folder):
#      .\start.ps1
#
#  What it does:
#    1. First run only: creates the Python virtual environment and installs
#       the backend packages, and installs the frontend npm packages.
#    2. Opens two new windows: the Flask backend (port 5000) and the React
#       frontend (port 5173).
#    3. Opens the website in your browser: http://localhost:5173
#
#  To stop the website: close the two windows (or press Ctrl+C in each).
# =============================================================================

$ErrorActionPreference = "Stop"
$root     = $PSScriptRoot
$backend  = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$python   = Join-Path $backend ".venv\Scripts\python.exe"

function Write-Step($text) { Write-Host "`n>> $text" -ForegroundColor Green }

# ---- 0. Check that Python and Node.js are installed --------------------------
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "Python is not installed. Get it from https://www.python.org/downloads/ (tick 'Add to PATH')." -ForegroundColor Red
    exit 1
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js is not installed. Get the LTS version from https://nodejs.org/" -ForegroundColor Red
    exit 1
}

# ---- 1. Backend setup (first run only) ---------------------------------------
if (-not (Test-Path $python)) {
    Write-Step "Creating Python virtual environment (first run only)..."
    python -m venv (Join-Path $backend ".venv")
}
$marker = Join-Path $backend ".venv\.installed"
if (-not (Test-Path $marker)) {
    Write-Step "Installing backend packages (first run only)..."
    & $python -m pip install --upgrade pip --quiet
    & $python -m pip install -r (Join-Path $backend "requirements.txt")
    if ($LASTEXITCODE -ne 0) { Write-Host "pip install failed." -ForegroundColor Red; exit 1 }
    New-Item -ItemType File $marker | Out-Null
}

# ---- 2. Frontend setup (first run only) --------------------------------------
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Step "Installing frontend packages (first run only)..."
    Push-Location $frontend
    npm install
    $npmExit = $LASTEXITCODE
    Pop-Location
    if ($npmExit -ne 0) { Write-Host "npm install failed." -ForegroundColor Red; exit 1 }
}

# ---- 3. Start both servers in their own windows ------------------------------
Write-Step "Starting backend  (Flask)  -> http://127.0.0.1:5000"
Start-Process powershell -WorkingDirectory $backend -ArgumentList @(
    "-NoExit", "-Command",
    "`$Host.UI.RawUI.WindowTitle = 'StegoLab backend (Flask :5000)'; & '.\.venv\Scripts\python.exe' app.py"
)

Write-Step "Starting frontend (React)  -> http://localhost:5173"
Start-Process powershell -WorkingDirectory $frontend -ArgumentList @(
    "-NoExit", "-Command",
    "`$Host.UI.RawUI.WindowTitle = 'StegoLab frontend (Vite :5173)'; npm run dev"
)

# ---- 4. Open the website once the frontend answers ---------------------------
Write-Step "Waiting for the website to start..."
for ($i = 0; $i -lt 30; $i++) {
    try {
        Invoke-WebRequest "http://localhost:5173" -UseBasicParsing -TimeoutSec 1 | Out-Null
        break
    } catch { Start-Sleep -Seconds 1 }
}
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "  StegoLab is running:  http://localhost:5173" -ForegroundColor Cyan
Write-Host "  To stop it, close the two server windows." -ForegroundColor DarkGray
Write-Host ""
