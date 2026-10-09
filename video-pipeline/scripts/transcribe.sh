#!/usr/bin/env bash
# ElevenLabs Scribe word-level transcript.
# usage: transcribe.sh <audio-or-video> <out-dir>
# writes: <out-dir>/transcript.raw.json, transcript.json ({words:[{text,start,end}]}), words.txt
set -euo pipefail
IN="$1"; OUT="$2"; mkdir -p "$OUT"
KEY="${ELEVENLABS_API_KEY:-}"
[ -n "$KEY" ] || { echo "Set ELEVENLABS_API_KEY in the environment" >&2; exit 1; }

AUDIO="$OUT/audio.mp3"
ffmpeg -v error -y -i "$IN" -vn -ac 1 -ar 16000 "$AUDIO"
curl -sf -X POST https://api.elevenlabs.io/v1/speech-to-text \
  -H "xi-api-key: $KEY" -F model_id=scribe_v1 -F timestamps_granularity=word \
  -F tag_audio_events=false -F file=@"$AUDIO" > "$OUT/transcript.raw.json"

python3 - "$OUT" <<'EOF'
import json, sys, os
out = sys.argv[1]
d = json.load(open(os.path.join(out, "transcript.raw.json")))
w = [x for x in d.get("words", []) if x.get("type") == "word"]
json.dump({"words": [{"text": x["text"], "start": x["start"], "end": x["end"]} for x in w]},
          open(os.path.join(out, "transcript.json"), "w"), indent=1)
with open(os.path.join(out, "words.txt"), "w") as f:
    f.write(d.get("text", "") + "\n\n")
    for x in w: f.write(f"{x['start']:6.2f}-{x['end']:6.2f} {x['text']}\n")
print(d.get("text", ""))
print(f"{len(w)} words, last ends {w[-1]['end'] if w else 0:.2f}s")
EOF
