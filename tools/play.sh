#!/usr/bin/env bash
# play.sh — the launcher behind "Play (Mac).command" and "play-linux.sh".
#
# First run: finds Node.js — or fetches a private copy into .runtime/ (nothing is
# installed system-wide, no admin rights needed) — installs the npm packages, then
# starts the dev server, which opens the game in your browser.
# Later runs go straight to the game.   (--check: do the setup, don't start.)
set -euo pipefail
cd "$(dirname "$0")/.."

NODE_LINE=22 # which Node.js release line to fetch when none is installed
MIN_MAJOR=18 # the oldest Node.js the tools run on

say() { printf '\n\033[1;36m[starfighter]\033[0m %s\n' "$*"; }
die() {
  printf '\n\033[1;31m[starfighter]\033[0m %s\n' "$*" >&2
  if [ -t 0 ]; then read -r -p "Press Enter to close… " _ || true; fi
  exit 1
}

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local v
  v="$(node --version 2>/dev/null)" || return 1
  v="${v#v}"
  [ "${v%%.*}" -ge "$MIN_MAJOR" ] 2>/dev/null
}

fetch() { # fetch <url> <file>
  if command -v curl >/dev/null 2>&1; then curl -fL --retry 3 -sS -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then wget -q -O "$2" "$1"
  else die "Need curl or wget to download Node.js. Or install Node.js $MIN_MAJOR+ from https://nodejs.org and run this again."
  fi
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
  else shasum -a 256 "$1" | awk '{print $1}'
  fi
}

get_private_node() {
  local os arch base file want got
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) die "Unsupported system: $(uname -s). Install Node.js $MIN_MAJOR+ from https://nodejs.org and run: npm install && npm run dev" ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) die "Unsupported CPU: $(uname -m). Install Node.js $MIN_MAJOR+ from https://nodejs.org and run: npm install && npm run dev" ;;
  esac
  base="https://nodejs.org/dist/latest-v${NODE_LINE}.x"
  mkdir -p .runtime
  say "Node.js not found — fetching a private copy into .runtime/ (nothing is installed system-wide)…"
  fetch "$base/SHASUMS256.txt" .runtime/SHASUMS256.txt || die "Could not reach nodejs.org. Check your internet connection and run this again."
  file="$(awk -v pat="-${os}-${arch}.tar.gz\$" '$2 ~ /^node-v/ && $2 ~ pat { print $2; exit }' .runtime/SHASUMS256.txt)"
  [ -n "$file" ] || die "No Node.js build found for ${os}-${arch}."
  want="$(awk -v f="$file" '$2 == f { print $1; exit }' .runtime/SHASUMS256.txt)"
  fetch "$base/$file" ".runtime/$file" || die "The Node.js download failed. Check your internet connection and run this again."
  got="$(sha256 ".runtime/$file")"
  [ "$got" = "$want" ] || { rm -f ".runtime/$file"; die "The Node.js download is damaged (checksum mismatch). Run this again."; }
  rm -rf .runtime/node
  mkdir -p .runtime/node
  tar -xzf ".runtime/$file" -C .runtime/node --strip-components=1
  rm -f ".runtime/$file" .runtime/SHASUMS256.txt
}

# a private copy from an earlier run wins over nothing, loses to a good system Node
if ! node_ok && [ -x .runtime/node/bin/node ]; then export PATH="$PWD/.runtime/node/bin:$PATH"; fi
if ! node_ok; then
  get_private_node
  export PATH="$PWD/.runtime/node/bin:$PATH"
fi
node_ok || die "Node.js is still not usable. Install Node.js $MIN_MAJOR+ from https://nodejs.org and run this again."

# packages: the first run, and again whenever the lockfile is newer than the last install
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  say "Installing packages (first run only)…"
  npm install --no-audit --no-fund || die "npm install failed. Check your internet connection and run this again."
fi

if [ "${1:-}" = "--check" ]; then
  say "Ready: Node.js $(node --version), packages installed."
  exit 0
fi

say "Starting — the game opens in your browser. Close this window (or press Ctrl+C) to stop."
exec npm run dev
