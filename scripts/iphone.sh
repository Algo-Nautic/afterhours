#!/bin/sh
# Playback checks on an iPhone simulator, silenced. Usage: scripts/iphone.sh ["iPhone 17e"] [minutes of soak]
# Starts the simulator if needed and opens the page. Then tap "Start checks" once: iOS needs a real tap before sound.
set -e
cd "$(dirname "$0")/.."
device="${1:-iPhone 17e}"; port=$((9000 + $$ % 900))   # a new port each time: the phone remembers the old test library
xcrun simctl bootstatus "$device" -b >/dev/null
open -a Simulator
(for i in $(seq 60); do curl -s -o /dev/null "http://127.0.0.1:$port/" && break; sleep 1; done; xcrun simctl openurl "$device" "http://127.0.0.1:$port/") &
SOAK="$2" PORT="$port" exec node tests/e2e/continuity.ios.mjs
