@echo off
REM Double-click me. Installs what's missing (Node.js + packages), then opens the game.
setlocal
cd /d "%~dp0"
title GLASSWAKE launcher

where node >nul 2>nul
if errorlevel 1 goto :installnode
goto :checkversion

:installnode
echo Node.js was not found. Installing Node.js LTS with winget - accept any prompts...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Could not install Node.js automatically. Opening the download page:
  echo install the LTS version, then double-click this file again.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)

:checkversion
node -e "process.exit(+process.versions.node.split('.')[0] < 18 ? 1 : 0)"
if errorlevel 1 (
  echo Your Node.js is too old - version 18 or newer is needed. Opening the download page...
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)

if not exist "node_modules\.package-lock.json" (
  echo Installing game dependencies - first run only, takes a minute...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo npm install failed - check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Starting GLASSWAKE. Your browser will open in a moment.
echo Keep this window open while you play - close it to stop the game.
echo.
call npm run dev
pause
