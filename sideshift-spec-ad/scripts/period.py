#!/usr/bin/env python3
"""Period voices: an original, unbranded 'recording' for each era, voiced in that era's style and played through that era's
medium (phonograph, AM radio, TV speaker, VHS, laptop mic...). They sit under the narrator like archival bulletins.
usage: period.py gen | check | fx   -> audio/period/<ID>.mp3/.json, <ID>_fx.wav"""
import base64, json, re, subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path
P = Path(__file__).resolve().parents[1]; V = P.parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
OUT = P / "audio/period"; OUT.mkdir(parents=True, exist_ok=True)
# id: (era for the medium fx, voice id, model, stability, text)
LINES = {
    "P1898": ("1898", "VOICE_ID_PERIOD_1898", "eleven_v3", 0.0, "[shouting] Step right up, folks! One bottle, and you'll never be the same!"),
    "P1932": ("1932", "VOICE_ID_PERIOD_1932", "eleven_v3", 0.5, "Friends... there's one soap the whole family trusts. Ask your grocer for it today!"),
    "P1955": ("1955", "VOICE_ID_PERIOD_1955", "eleven_v3", 0.0, "[cheerful] Just one bar... and sparkling! Isn't that something?"),
    "P1966": ("1966", "VOICE_ID_PERIOD_1966", "eleven_v3", 0.5, "Gentlemen... this is the campaign."),
    "P1978": ("1978", "VOICE_ID_PERIOD_1978", "eleven_v3", 0.0, "[whispers] Feel the glow."),
    "P1994": ("1994", "VOICE_ID_PERIOD_1994", "eleven_v3", 0.0, "[excited] But wait, there's more! Call now!"),
    "P2003": ("2003", "VOICE_ID_PERIOD_2003", "eleven_multilingual_v2", 1.0, "Congratulations! You are today's lucky winner!"),          # Daniel, flat 'desktop TTS'
    "P2007": ("2007", "VOICE_ID_PERIOD_2007", "eleven_v3", 0.0, "[nervous laugh] Okay, so... this is actually really good?"),
    "P2016": ("2016", "VOICE_ID_PERIOD_2016", "eleven_v3", 0.0, "[excited] Hey guys! Use my code for twenty percent off!"),
}
cmd = sys.argv[1]
if cmd == "gen":
    for pid, (era, vid, model, stab, text) in LINES.items():
        f = OUT / f"{pid}.mp3"
        if f.exists(): continue
        vs = {"stability": stab, "similarity_boost": 0.8}
        if model != "eleven_v3": vs.update({"style": 0.0, "use_speaker_boost": False})
        req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_192",
                                     data=json.dumps({"text": text, "model_id": model, "voice_settings": vs, "seed": 11}).encode(),
                                     headers={"xi-api-key": KEY, "content-type": "application/json"})
        for a in range(4):
            try: d = json.load(urllib.request.urlopen(req, timeout=300)); break
            except urllib.error.HTTPError as e:
                if a < 3 and e.code in (429, 500, 502, 503): time.sleep(10); continue
                raise SystemExit(f"{pid}: {e.code} {e.read().decode()[:200]}")
        f.write_bytes(base64.b64decode(d["audio_base64"])); json.dump(d["alignment"], open(f.with_suffix(".json"), "w")); print("gen", pid, flush=True)
elif cmd == "check":
    for pid in LINES:
        out = subprocess.run(["curl", "-s", "-X", "POST", "https://api.elevenlabs.io/v1/speech-to-text", "-H", f"xi-api-key: {KEY}", "-F", "model_id=scribe_v1",
                              "-F", f"file=@{OUT / (pid + '.mp3')}"], capture_output=True, text=True).stdout
        d = json.loads(out); ws = [w for w in d.get("words", []) if w.get("type") == "word"]
        print(pid, round(ws[-1]["end"], 2) if ws else 0, "|", d.get("text", ""))
elif cmd == "fx":                 # the era's medium: same speaker chains as the score, tuned for speech
    sys.path.insert(0, str(P / "scripts")); from jingle_fx import FX
    for pid, (era, *_r) in LINES.items():
        flt, noise = FX[era]
        flt = flt.replace("vibrato=f=5.5:d=0.06,", "vibrato=f=4:d=0.012,").replace("vibrato=f=3.8:d=0.006,", "vibrato=f=3.8:d=0.003,")
        if era == "1898": flt += ",acrusher=bits=9:mix=0.3"                      # phonograph grit
        src, dst = OUT / f"{pid}.mp3", OUT / f"{pid}_fx.wav"
        if noise:
            c = [FF, "-v", "error", "-y", "-i", str(src), "-f", "lavfi", "-i", noise, "-filter_complex",
                 f"[0:a]{flt}[m];[1:a]aformat=channel_layouts=mono,volume=1.6[n];[m][n]amix=inputs=2:duration=first:normalize=0,aformat=channel_layouts=stereo", "-ar", "48000", str(dst)]
        else:
            c = [FF, "-v", "error", "-y", "-i", str(src), "-af", flt + ",aformat=channel_layouts=stereo", "-ar", "48000", str(dst)]
        subprocess.run(c, check=True); print("fx", pid, flush=True)
