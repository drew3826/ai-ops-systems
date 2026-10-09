#!/usr/bin/env bash
# Render, loudness-normalize (-14 LUFS / -1 dBTP) and verify an ad.
# usage: finish.sh <ad-name> [version]   e.g. finish.sh 0913-1 v1
set -euo pipefail
NAME="$1"; VER="${2:-v1}"; HFDIR="${3:-hf}"   # optional 3rd arg: alternate build dir (e.g. hf-anon)
P="${PROJECTS_DIR:-$PWD/projects}/$NAME"; HF="$P/$HFDIR"; OUT="$P/output"; mkdir -p "$OUT"
RAW="$OUT/.render-$VER.mp4"; FINAL="$OUT/$NAME-$VER.mp4"

( cd "$HF" && npx --yes hyperframes@0.8.68 preview --stop >/dev/null 2>&1 || true )
( cd "$HF" && npx --yes hyperframes@0.8.68 check ) | tail -3
( cd "$HF" && npx --yes hyperframes@0.8.68 render --sdr -q delivery -o "$RAW" )   # --sdr = safety net; sources are already SDR via new-ad.sh

# two-pass loudnorm to -14 LUFS (TP -1.5 so the AAC encode lands under -1 dBTP), video stream copied untouched
M=$(ffmpeg -hide_banner -i "$RAW" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$M" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -v error -y -i "$RAW" -c:v copy -c:a aac -b:a 192k -ar 48000 \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,alimiter=limit=0.84:level=false:attack=2:release=50" \
  -movflags +faststart "$FINAL"
rm -f "$RAW"

{
  echo "# $NAME $VER"
  ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,channels:format=duration,size -of default=nw=1 "$FINAL"
  ffmpeg -hide_banner -i "$FINAL" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | sed 's/^ */loudness /'
  echo "black frames:"; ffmpeg -hide_banner -i "$FINAL" -vf blackdetect=d=0.1:pix_th=0.05 -an -f null - 2>&1 | grep -o "black_start.*" || echo "none"
} | tee "$OUT/probe-$VER.txt"

DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$FINAL")
ffmpeg -v error -y -i "$FINAL" -vf "fps=12/$DUR,scale=270:-1,tile=6x2" -frames:v 1 "$OUT/render-contact.jpg"
echo "Final: $FINAL"
