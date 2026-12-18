@echo off
rem Installs what this project needs to build and run. Needs Node.js 18 or newer.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required: https://nodejs.org
  exit /b 1
)

if exist package-lock.json (
  call npm ci || call npm install
) else (
  call npm install
)
if errorlevel 1 exit /b 1

echo.
echo Installed. Play:  npm run dev      Build:  npm run build
