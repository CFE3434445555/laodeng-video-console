@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Laodeng Video Console - Setup ===
echo This setup keeps dependencies, models, cache and user media outside Git.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [Missing] Node.js 20 or newer.
  choice /M "Install Node.js LTS automatically with winget now"
  if errorlevel 2 goto :nodeManual
  where winget >nul 2>nul
  if errorlevel 1 goto :nodeManual
  winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
  echo.
  echo [Action required] Node was installed. Close this window, open a new terminal, then run setup.bat again.
  pause
  exit /b 1
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [Missing] FFmpeg.
  choice /M "Install full FFmpeg automatically with winget now"
  if errorlevel 2 goto :ffmpegManual
  where winget >nul 2>nul
  if errorlevel 1 goto :ffmpegManual
  winget install --id Gyan.FFmpeg.Shared -e --source winget --accept-package-agreements --accept-source-agreements
  echo.
  echo [Action required] FFmpeg was installed. Close this window, open a new terminal, then run setup.bat again.
  pause
  exit /b 1
)

where ffprobe >nul 2>nul
if errorlevel 1 (
  echo [Missing] FFprobe.
  echo Your FFmpeg installation is incomplete or not in PATH. Install the full package, then run again.
  pause
  exit /b 1
)

if not exist .env if exist .env.example copy /y .env.example .env >nul

if not exist node_modules (
  echo [Setup] Installing Node dependencies...
  call npm install
  if errorlevel 1 (
    echo [Error] npm install failed. Check your network, then run setup again.
    pause
    exit /b 1
  )
)

echo [Check] Running runtime doctor...
call npm run doctor
if errorlevel 2 (
  echo [Error] Core runtime check failed. Read the report above before starting the console.
  pause
  exit /b 2
)

echo.
echo [Ready] Core video environment is ready.
echo Optional ASR/FunClip is not installed by this basic setup. You may import an existing SRT now.
pause
exit /b 0

:nodeManual
echo Install Node.js LTS from https://nodejs.org/ then run setup.bat again.
pause
exit /b 1

:ffmpegManual
echo Install a full FFmpeg package including ffprobe.exe, then run setup.bat again.
pause
exit /b 1
