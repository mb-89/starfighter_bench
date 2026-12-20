@echo off
rem Starfighter: build once if needed, then serve the game locally and open the browser.
cd /d "%~dp0engine"
if not exist dist\index.html (
  where npm >nul 2>nul || (echo Node.js is needed to build the game once: https://nodejs.org & pause & exit /b 1)
  call npm ci --no-audit --no-fund || (pause & exit /b 1)
  call npm run build || (pause & exit /b 1)
)
where node >nul 2>nul && (node tools\serve.mjs & exit /b 0)
start "" http://localhost:8642/
python -m http.server 8642 --directory dist
