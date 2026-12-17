#!/usr/bin/env bash
# Starfighter — one-click launcher for Linux. Double-click it (or run ./play-linux.sh).
# Everything it does is in tools/play.sh.
exec bash "$(dirname "$0")/tools/play.sh" "$@"
