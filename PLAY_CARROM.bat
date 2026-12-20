@echo off
title Carrom Royal - Click-to-Run Launcher
cd /d "%~dp0"

echo ===================================================
echo   CARROM ROYAL - Starting Multiplayer Game Server
echo ===================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [!] Node.js is not installed on this PC.
  echo.
  echo Opening the offline instant version in your browser instead...
  start "" "%~dp0offline\PLAY_OFFLINE_INSTANT.html"
  echo.
  echo To enable Online 1v1 Multiplayer, install Node.js LTS from https://nodejs.org
  echo and then double-click PLAY_CARROM.bat again.
  pause
  exit /b
)

if not exist "node_modules" (
  echo [1/2] First-time setup: Installing packages...
  call npm install
  if %errorlevel% neq 0 (
    echo [!] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo [2/2] Launching Carrom Royal at http://localhost:3000 ...
echo Keep this window open while playing. Close it to stop the server.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
node server/index.js
pause
