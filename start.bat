@echo off
setlocal EnableDelayedExpansion

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

if /I "%~1"=="--tunnel" goto :tunnel

set "VENV_PY=%ROOT%\backend\.venv\Scripts\python.exe"
if not exist "%VENV_PY%" (
  echo [ERROR] Python virtualenv not found at "%VENV_PY%".
  echo Create it with: python -m venv backend\.venv ^&^& backend\.venv\Scripts\pip install -r requirements.txt
  pause
  exit /b 1
)

if not exist "%ROOT%\frontend\dist\index.html" (
  echo [ERROR] Pre-built frontend not found at "%ROOT%\frontend\dist\index.html".
  echo Run: cd frontend ^&^& npm install ^&^& npm run build
  pause
  exit /b 1
)

set "DB_PATH=%ROOT:\=/%/backend/local_dev.db"
if not defined DATABASE_URL set "DATABASE_URL=sqlite:///%DB_PATH%"
set "SERVE_FRONTEND_DIST=true"
set "FRONTEND_DIST_DIR=%ROOT%\frontend\dist"
set "AI_PROVIDER=local"
set "EMAIL_PROVIDER=console"
set "EXPOSE_DEV_VERIFICATION_TOKEN=true"
set "FRONTEND_ORIGIN=http://127.0.0.1:5055"

cd /d "%ROOT%\backend"
"%VENV_PY%" -m alembic upgrade head
"%VENV_PY%" -m app.seed

echo ========================================================
echo   MarketMate AI - Local Launcher
echo   Serving API + Built SPA on http://127.0.0.1:5055
echo   Press Ctrl+C in this window to stop the server.
echo ========================================================
start "" "http://127.0.0.1:5055"

"%VENV_PY%" -m flask --app "app:create_app()" run --host 127.0.0.1 --port 5055
exit /b %ERRORLEVEL%

:tunnel
call "%ROOT%\start-tunnel.bat"
exit /b %ERRORLEVEL%
