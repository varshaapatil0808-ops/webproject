@echo off
setlocal EnableDelayedExpansion

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

set "VENV_PY=%ROOT%\backend\.venv\Scripts\python.exe"
if not exist "%VENV_PY%" (
  echo [ERROR] Python virtualenv not found at "%VENV_PY%".
  pause
  exit /b 1
)

set "TOOLS_DIR=%ROOT%\.tools"
set "CF_EXE=%TOOLS_DIR%\cloudflared.exe"

where cloudflared >nul 2>&1
if %ERRORLEVEL%==0 (
  set "CF_EXE=cloudflared"
) else if not exist "%CF_EXE%" (
  echo Downloading free Cloudflare Tunnel binary ^(cloudflared^) to "%TOOLS_DIR%"...
  if not exist "%TOOLS_DIR%" mkdir "%TOOLS_DIR%"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%CF_EXE%' -UseBasicParsing"
  if not exist "%CF_EXE%" (
    echo [ERROR] Could not download cloudflared.exe. Check your internet connection.
    pause
    exit /b 1
  )
)

echo.
echo [SECURITY NOTICE] A Cloudflare Quick Tunnel exposes http://127.0.0.1:5000 to a public HTTPS URL.
echo Anyone with the URL can view the Sample Data shop or register. Close this window when done.
echo.

set "DB_PATH=%ROOT:\=/%/backend/local_dev.db"
set "DATABASE_URL=sqlite:///%DB_PATH%"
set "SERVE_FRONTEND_DIST=true"
set "FRONTEND_DIST_DIR=%ROOT%\frontend\dist"
set "AI_PROVIDER=local"
set "EMAIL_PROVIDER=console"
set "EXPOSE_DEV_VERIFICATION_TOKEN=true"
set "SESSION_COOKIE_SECURE=true"

start "MarketMate Backend" /D "%ROOT%\backend" cmd /c ""%VENV_PY%" -m flask --app "app:create_app()" run --host 127.0.0.1 --port 5000"
timeout /t 3 /nobreak >nul

echo Starting Cloudflare Tunnel... Look for your https://*.trycloudflare.com link below:
"%CF_EXE%" tunnel --url http://127.0.0.1:5000
