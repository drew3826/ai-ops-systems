#!/usr/bin/env bash
# usage: render.sh page.html W H out.png [scale=1]   (CSS px W×H, transparent background)
set -e
cd "$(dirname "$0")"
S="${5:-1}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --default-background-color=00000000 --force-device-scale-factor="$S" --window-size="$2,$3" \
  --virtual-time-budget=3000 --allow-file-access-from-files --screenshot="$PWD/png/$4" "file://$PWD/$1" 2>/dev/null
echo "png/$4"
