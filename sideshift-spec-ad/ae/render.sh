#!/usr/bin/env bash
# Render a comp from ae/pitch_hero.aep with aerender.  usage: render.sh <out_name> [comp=HERO] [start_frame end_frame]
set -e
cd "$(dirname "$0")"
OUT="$PWD/renders/$1.mov"; COMP="${2:-HERO}"
ARGS=(-project "$PWD/pitch_hero.aep" -comp "$COMP" -RStemplate "Best Settings" -OMtemplate "High Quality" -output "$OUT")
[ -n "$3" ] && ARGS+=(-s "$3" -e "$4")
"/Applications/Adobe After Effects 2026/aerender" "${ARGS[@]}" -mp 2>&1 | grep -E "PROGRESS: *[0-9]+:|ERROR|WARNING|Finished|error" | tail -15
ls -la "$OUT"
