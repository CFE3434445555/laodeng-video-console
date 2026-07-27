@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [Error] Node.js 20 or newer is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)

if not exist node_modules (
  echo [Setup] Installing dependencies. This only happens on first launch.
  call npm install
  if errorlevel 1 (
    echo [Error] Dependency installation failed.
    pause
    exit /b 1
  )
)

echo [Start] Open http://127.0.0.1:5683 after the server is ready.
call npm run console
