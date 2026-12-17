@echo off
rem Starfighter - one-click launcher for Windows. Double-click it.
rem
rem First run: finds Node.js - or fetches a private copy into .runtime\ (nothing is
rem installed system-wide, no admin rights needed) - installs the npm packages, then
rem starts the dev server, which opens the game in your browser.
rem Later runs go straight to the game.
setlocal EnableExtensions
title Starfighter
cd /d "%~dp0"
set "NODE_LINE=22"
set "MIN_MAJOR=18"

rem a private copy from an earlier run
if exist ".runtime\node\node.exe" set "PATH=%CD%\.runtime\node;%PATH%"

where node >nul 2>nul
if errorlevel 1 goto getnode
set "NODEV="
for /f "tokens=1 delims=." %%v in ('node --version') do set "NODEV=%%v"
if not defined NODEV goto getnode
set "NODEV=%NODEV:v=%"
if %NODEV% LSS %MIN_MAJOR% goto getnode
goto packages

:getnode
echo.
echo [starfighter] Node.js not found - fetching a private copy into .runtime\ (nothing is installed system-wide)...
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\get-node.ps1" %NODE_LINE%
if errorlevel 1 goto failnode
set "PATH=%CD%\.runtime\node;%PATH%"

:packages
if exist "node_modules\.package-lock.json" goto run
echo.
echo [starfighter] Installing packages (first run only)...
call npm install --no-audit --no-fund
if errorlevel 1 goto failnpm

:run
echo.
echo [starfighter] Starting - the game opens in your browser. Close this window to stop.
call npm run dev
goto end

:failnode
echo.
echo [starfighter] Could not download Node.js. Install Node.js %MIN_MAJOR% or newer from https://nodejs.org and run this again.
pause
exit /b 1

:failnpm
echo.
echo [starfighter] npm install failed. Check your internet connection and run this again.
pause
exit /b 1

:end
endlocal
