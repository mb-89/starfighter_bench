#!/bin/bash
# Double-click me. Installs what's missing (Node.js + packages), then opens the game.
# First time on macOS: right-click → Open (Gatekeeper asks once for downloaded scripts).
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

need_node() {
  echo "Node.js 18+ is required."
  if command -v brew >/dev/null 2>&1; then
    echo "Installing it with Homebrew..."
    brew install node || return 1
  else
    echo "Opening the Node.js download page — install the LTS version, then double-click this file again."
    open "https://nodejs.org/en/download"
    return 1
  fi
}

if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(+process.versions.node.split('.')[0] < 18 ? 1 : 0)"; then
  need_node || { read -r -p "Press Enter to close..."; exit 1; }
fi

if [ ! -f node_modules/.package-lock.json ]; then
  echo "Installing game dependencies (first run only)..."
  npm install --no-audit --no-fund || { echo "npm install failed — check your connection."; read -r -p "Press Enter to close..."; exit 1; }
fi

echo
echo "Starting GLASSWAKE — your browser will open. Close this window to stop the game."
npm run dev
