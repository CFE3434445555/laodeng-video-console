@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Optional local ASR / rough-cut setup ===
echo This downloads Python packages and speech models on first use.
echo Choose a data drive for the ASR environment and model cache.
set /p DATA_ROOT="ASR data folder (example D:\LaodengVideoData\asr): "
if "%DATA_ROOT%"=="" (
  echo [Cancelled] No data folder was entered. Nothing was installed.
  pause
  exit /b 1
)

where py >nul 2>nul
if errorlevel 1 (
  where python >nul 2>nul
  if errorlevel 1 (
    echo [Missing] Python 3.10-3.12.
    choice /M "Install Python 3.11 automatically with winget now"
    if errorlevel 2 goto :pythonManual
    where winget >nul 2>nul
    if errorlevel 1 goto :pythonManual
    winget install --id Python.Python.3.11 -e --source winget --accept-package-agreements --accept-source-agreements
    echo.
    echo [Action required] Python was installed. Close this window, open a new terminal, then run setup-asr.bat again.
    pause
    exit /b 1
  )
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-asr.ps1" -DataRoot "%DATA_ROOT%"
if errorlevel 1 (
  echo [Error] ASR setup failed. Copy the PowerShell output when asking for support.
  pause
  exit /b 1
)
echo [Ready] Restart start.bat, then use a 10-second video for the first ASR test.
pause
exit /b 0

:pythonManual
echo Install Python 3.10-3.12 from https://www.python.org/downloads/ then run setup-asr.bat again.
pause
exit /b 1
