@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Laodeng Video Console - Runtime Diagnosis ===
if not exist node_modules (
  echo [Missing] Dependencies are not installed. Run setup.bat first.
  pause
  exit /b 1
)

call npm run doctor
echo.
echo If a check fails, copy this whole window or take a screenshot when asking for support.
pause
