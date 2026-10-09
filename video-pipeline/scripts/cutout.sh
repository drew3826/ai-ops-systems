#!/usr/bin/env bash
# Cutout: the speaker cut out of the picture -> subject.webm (VP9 + alpha), for anything that sits BEHIND the speaker's head/body.
# Generic port of reel-kit's pipeline/cutout.py: works on any kit (just pass the cut A-roll mp4).
#
# usage: cutout.sh <input.mp4> [out.webm]      (default out: <input-dir>/subject.webm)
#
# Rules:
#  - Run it in the BACKGROUND right after the cut is final (~7s per second of footage on Apple Silicon) and keep working.
#  - It must run on the exact mp4 the composition plays (the cut A-roll): re-cut => re-run, or the cutout drifts off the speaker.
#  - Cutout windows in the composition start on or after a cut, never across a reframe or picture cut (otherwise one
#    doubled-head frame: the cutout and the picture disagree for a frame).
#  - Anything placed behind the speaker must be gone before it reaches their body (the cutout is only a head/shoulders mask).
# After it passes, copy/link subject.webm into the kit's hf/assets/ and use it as the overlay layer in the composition.
# Verifies the cutout has exactly the same frame count as the input; exits non-zero with "FRAME MISMATCH" if not.
set -euo pipefail
[ $# -ge 1 ] || { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
IN="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
[ -f "$IN" ] || { echo "no such file: $IN" >&2; exit 2; }
OUT="${2:-$(dirname "$IN")/subject.webm}"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT";; esac
LOG="${OUT%.*}.cutout.log"
T0=$(date +%s)

frames() { ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$1" | head -1; }

# the renderer draws a progress spinner on every frame: keep it in a log, print one line every 30s instead
npx --yes hyperframes@0.8.68 remove-background "$IN" -o "$OUT" --quality best >"$LOG" 2>&1 &
PID=$!
LAST=$(date +%s)
while kill -0 "$PID" 2>/dev/null; do
  sleep 1
  if [ $(( $(date +%s) - LAST )) -ge 30 ]; then
    LAST=$(date +%s)
    P=$(tail -c 600 "$LOG" | tr '\r' '\n' | grep -oE 'Frame [0-9]+/[0-9]+' | tail -1 || true)
    echo "cutout: ${P:-loading the model} ($(( LAST - T0 ))s)"
  fi
done
wait "$PID" || { echo "remove-background failed (see $LOG)" >&2; exit 1; }

A=$(frames "$IN"); S=$(frames "$OUT")
echo "input frames $A / cutout frames $S  ($(( $(date +%s) - T0 ))s) -> $OUT"
if [ -z "$A" ] || [ "$A" != "$S" ]; then
  echo "FRAME MISMATCH: the cutout would drift. Re-cut/re-encode the input, then re-run this." >&2
  exit 1
fi
echo "OK: frame counts match"
