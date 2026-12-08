# One-command local launcher for MarketMate AI (Python + Vite, zero Docker required)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $env:DATABASE_URL) {
  $env:DATABASE_URL = "sqlite:///$($root -replace '\\','/')/backend/local_dev.db"
}
$env:AI_PROVIDER = "local"
$env:EMAIL_PROVIDER = "console"
$env:EXPOSE_DEV_VERIFICATION_TOKEN = "true"
$env:VITE_API_PROXY_TARGET = "http://127.0.0.1:5055"

$py = Join-Path $root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $py)) {
  throw "Python virtualenv not found at $py. Please run 'python -m venv backend\.venv' and install requirements.txt."
}

Push-Location (Join-Path $root "backend")
& $py -m alembic upgrade head
& $py -m app.seed
Pop-Location

$backendJob = Start-Process -FilePath $py -ArgumentList "-m flask --app `"app:create_app()`" run --host 127.0.0.1 --port 5055" -WorkingDirectory (Join-Path $root "backend") -PassThru
Write-Host "Backend started on http://127.0.0.1:5055 (PID $($backendJob.Id))" -ForegroundColor Green

try {
  Set-Location (Join-Path $root "frontend")
  npm run dev
} finally {
  if ($backendJob -and -not $backendJob.HasExited) {
    Stop-Process -Id $backendJob.Id -Force
  }
}
