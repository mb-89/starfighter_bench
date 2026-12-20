#!/bin/sh
# Starfighter: build once if needed, then serve the game locally and open the browser.
cd "$(dirname "$0")/engine" || exit 1
if [ ! -f dist/index.html ]; then
  command -v npm >/dev/null || { echo "Node.js (npm) is needed to build the game once: https://nodejs.org"; exit 1; }
  npm ci --no-audit --no-fund && npm run build || exit 1
fi
if command -v node >/dev/null; then exec node tools/serve.mjs; fi
(sleep 1; xdg-open http://localhost:8642/ >/dev/null 2>&1) & exec python3 -m http.server 8642 --directory dist
