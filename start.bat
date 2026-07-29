@echo off
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo [Setup required] Run setup.bat first.
  start "" "%~dp0setup.bat"
  exit /b 1
)

call npm run doctor >nul
if errorlevel 2 (
  echo [Setup required] Runtime check failed. Run setup.bat and read its diagnostic.
  pause
  exit /b 2
)

echo [Start] Starting local server...
start "" /b "%~dp0scripts\open-browser.bat"
call npm run console
