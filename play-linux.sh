#!/usr/bin/env bash
# Run me (or double-click → "Run" in your file manager). Installs packages, then opens the game.
cd "$(dirname "$0")" || exit 1
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(+process.versions.node.split('.')[0] < 18 ? 1 : 0)"; then
  echo "Node.js 18+ is required but wasn't found."
  echo "Install it with your package manager or from https://nodejs.org/en/download, e.g.:"
  echo "  curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && nvm install --lts"
  echo
  echo "(No-install option: open play.html in Chrome/Firefox/Edge instead.)"
  read -r -p "Press Enter to close..."
  exit 1
fi

if [ ! -f node_modules/.package-lock.json ]; then
  echo "Installing game dependencies (first run only)..."
  npm install --no-audit --no-fund || { echo "npm install failed."; exit 1; }
fi
echo "Starting GLASSWAKE — your browser will open. Ctrl+C to stop."
npm run dev
