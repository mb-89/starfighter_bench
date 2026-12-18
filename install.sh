#!/bin/sh
# Installs what this project needs to build and run. Needs Node.js 18 or newer.
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18 or newer is required: https://nodejs.org" >&2
  exit 1
fi
major=$(node -p "process.versions.node.split('.')[0]")
if [ "$major" -lt 18 ]; then
  echo "Node.js 18 or newer is required (found $(node -v))." >&2
  exit 1
fi

if [ -f package-lock.json ]; then
  npm ci || npm install
else
  npm install
fi

echo
echo "Installed. Play:  npm run dev      Build:  npm run build"
