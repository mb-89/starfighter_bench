#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Please install Node.js 20 or newer from https://nodejs.org"; read -r; exit 1; }
node play.mjs
