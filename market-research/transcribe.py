#!/usr/bin/env python3
"""Fill missing ad transcripts with ElevenLabs Scribe (speech-to-text).

usage: transcribe.py <client_dir> [--airtable]
For every ad in <client_dir>/media.json with an empty transcript: extract the audio (mono, first 10 min),
send it to ElevenLabs Scribe, save <ref>_scribe.json, and write the text back into media.json.
--airtable also writes it to the Winning Ads Library row with the same Ad Ref.
Key: ELEVENLABS_API_KEY environment variable (never printed). ~$0.006/min of audio.
"""
import json, os, subprocess, sys, pathlib, tempfile

sys.path.insert(0, str(pathlib.Path(__file__).parent))
FF = os.environ.get("FFMPEG", "ffmpeg")
KEY = os.environ.get("ELEVENLABS_API_KEY", "")


def has_audio(mp4):
    r = subprocess.run([os.environ.get("FFPROBE", "ffprobe"), "-v", "error", "-select_streams", "a", "-show_entries",
                        "stream=index", "-of", "csv=p=0", str(mp4)], capture_output=True, text=True)
    return bool(r.stdout.strip())


def scribe(mp4, out_json):
    if not has_audio(mp4):
        out_json.write_text(json.dumps({"text": ""}))
        return ""
    with tempfile.TemporaryDirectory() as td:
        mp3 = pathlib.Path(td) / "a.mp3"
        subprocess.run([FF, "-y", "-v", "error", "-i", str(mp4), "-t", "600", "-vn", "-ac", "1", "-b:a", "64k", str(mp3)], check=True)
        r = subprocess.run(["curl", "-sf", "-X", "POST", "https://api.elevenlabs.io/v1/speech-to-text",
                            "-H", f"xi-api-key: {KEY}", "-F", "model_id=scribe_v1", "-F", "tag_audio_events=false",
                            "-F", f"file=@{mp3}"], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"scribe failed ({r.returncode}): {r.stderr[:200]}")
    out_json.write_text(r.stdout)
    return (json.loads(r.stdout).get("text") or "").strip()


def main():
    c = pathlib.Path(sys.argv[1])
    to_airtable = "--airtable" in sys.argv
    media = json.loads((c / "media.json").read_text())
    done = 0
    for r in media:
        if (r.get("transcript") or "").strip():
            continue
        mp4 = pathlib.Path(r.get("files", {}).get("mp4") or c / "media" / f"{r['ref']}.mp4")
        if not mp4.exists():
            continue
        sj = c / "media" / f"{r['ref']}_scribe.json"
        try:
            text = (json.loads(sj.read_text()).get("text") or "").strip() if sj.exists() else scribe(mp4, sj)
        except Exception as e:
            print(f"{r['ref']}: skipped ({str(e)[:120]})")
            continue
        r["transcript"] = text or "(no speech: music or text-only ad)"
        r["transcript_source"] = "elevenlabs"
        done += 1
        print(f"{r['ref']}: {len(text)} chars")
        if to_airtable:
            import at
            rows = at.listr("refs", f"{{Ad Ref}}='{r['ref']}'", ["Ad Ref"])
            for row in rows:
                at.update("refs", row["id"], {"Transcript": r["transcript"]})
    (c / "media.json").write_text(json.dumps(media, indent=1))
    print(f"{done} transcripts filled")


if __name__ == "__main__":
    main()
