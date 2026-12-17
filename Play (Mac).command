#!/usr/bin/env bash
# Starfighter — one-click launcher for macOS. Double-click it
# (the first time: right-click → Open, because it did not come from the App Store).
# Everything it does is in tools/play.sh.
exec bash "$(dirname "$0")/tools/play.sh" "$@"
