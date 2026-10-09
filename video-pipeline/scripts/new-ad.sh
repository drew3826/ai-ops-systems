#!/usr/bin/env bash
# Scaffold an ad project in one of the library styles.
# usage: new-ad.sh "<raw video>" <ad-name> [style]   (style default: sc-vsl-queen; see styles/)
set -euo pipefail
SRC="$1"; NAME="$2"; STYLE_ID="${3:-sc-vsl-queen}"
LIB="$(cd "$(dirname "$0")/.." && pwd)"
STYLE="$LIB/styles/$STYLE_ID"
[ -d "$STYLE" ] || { echo "unknown style: $STYLE_ID (have: $(ls "$LIB/styles" | tr '\n' ' '))" >&2; exit 1; }
P="${PROJECTS_DIR:-$PWD/projects}/$NAME"
[ -e "$P" ] && { echo "exists: $P" >&2; exit 1; }
mkdir -p "$P/source" "$P/assets" "$P/output"

# 1. normalize: HDR (HLG/PQ) iPhone footage → SDR with Apple's avconvert (same tone-map
#    as Photos/QuickTime). Don't use `hyperframes render --sdr` on HLG (green/olive cast)
#    or ffmpeg tonemap without zscale (wrong colours, keeps HLG tags).
TRC=$(ffprobe -v error -select_streams v:0 -show_entries stream=color_transfer -of default=nw=1:nk=1 "$SRC" | head -1 | tr -d ",[:space:]")
if [ "$TRC" = "arib-std-b67" ] || [ "$TRC" = "smpte2084" ]; then
  echo "HDR ($TRC) → SDR via avconvert"
  avconvert --source "$SRC" --preset PresetHighestQuality --output "$P/source/footage.mov" --replace
  ffmpeg -v error -y -i "$P/source/footage.mov" -c copy -movflags +faststart "$P/source/footage.mp4" && rm "$P/source/footage.mov"
  FOOT="$P/source/footage.mp4"
else
  EXT="${SRC##*.}"; cp "$SRC" "$P/source/footage.$EXT"; FOOT="$P/source/footage.$EXT"
fi
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,color_transfer:format=duration -of compact "$FOOT" | tee "$P/assets/probe.txt"

# 2. transcript
"$LIB/scripts/transcribe.sh" "$FOOT" "$P/assets"

# 3. gridded face/prop strip (cells = 270x480 at full res)
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$FOOT")
ffmpeg -v error -y -i "$FOOT" -vf "fps=6/$DUR,scale=360:640,drawgrid=w=90:h=160:t=1:c=yellow@0.7,tile=6x1" -frames:v 1 "$P/assets/grid.jpg"

# 4. HyperFrames project from the template
( cd "$P" && npx --yes hyperframes@0.8.68 init hf --non-interactive --example=blank --skill=general-video >/dev/null )
mkdir -p "$P/hf/assets"
ln -sf "$FOOT" "$P/hf/assets/aroll.${FOOT##*.}"
cp "$STYLE/tokens.css" "$P/hf/tokens.css"
if [ -f "$STYLE/template/index.html" ]; then
  cp "$STYLE/template/index.html" "$P/hf/index.html"
  [ -d "$STYLE/template/assets" ] && cp "$STYLE"/template/assets/* "$P/hf/assets/"
  if [ "${FOOT##*.}" != "mov" ]; then sed -i '' "s#assets/aroll.mov#assets/aroll.${FOOT##*.}#g" "$P/hf/index.html"; fi
else
  echo "NOTE: style $STYLE_ID has no master template yet. This ad builds the master (Opus); save it to styles/$STYLE_ID/template/ once approved."
fi
echo "style: $STYLE_ID" > "$P/STYLE"
cp "$P/assets/transcript.json" "$P/hf/transcript.json"

echo
echo "Ready: $P"
echo "Style: $STYLE_ID  ($STYLE)"
echo "Footage duration: ${DUR}s"
echo "Next (Opus): read styles/$STYLE_ID/README.md, assets/words.txt and assets/grid.jpg, then write the beat plan"
