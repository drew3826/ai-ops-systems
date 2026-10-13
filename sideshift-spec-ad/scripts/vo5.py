#!/usr/bin/env python3
"""v3 narrators: ElevenLabs eleven_v3 (most human), Roger (M, history) + Sarah (F, the turn). 3 takes per line with timestamps,
then a blind Scribe check per take. usage: vo3.py gen [ids] | vo3.py check -> audio/vo3/takes/<ID>_<k>.mp3/.json, audio/vo3/check.json"""
import base64, json, sys, time, urllib.request, urllib.error, subprocess, re
from pathlib import Path
P = Path(__file__).resolve().parents[1]; V = P.parents[1]
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
OUT = P / "audio/vo5/takes"; OUT.mkdir(parents=True, exist_ok=True)
VOICE = {"M": "VOICE_ID_NARRATOR", "F": "VOICE_ID_NARRATOR"}     # v5: the narrator clone (a voice clone of a team member, made with consent) for the whole ad
SET = {"M": {"stability": 0.0, "similarity_boost": 0.8}, "F": {"stability": 0.0, "similarity_boost": 0.8}}   # v3 "creative" = most relaxed
LINES = {
    "VO_01": ("M", "For a hundred years... every era had one face that sold you something."),
    "VO_02": ("M", "Then it got expensive."),
    "VO_03": ("M", "Then it got famous."),
    "VO_04": ("M", "Then it got annoying."),
    "VO_05": ("M", "Then... regular people picked it up."),
    "VO_06": ("M", "Then it got polished again."),
    "VO_07": ("M", "And then... everyone learned to scroll."),
    "VO_08": ("F", "Here's what changed. The pitch used to have one face. Now... it needs hundreds."),
    "VO_09": ("F", "Because every buyer trusts someone different. The brands winning today test dozens of creators to find out who."),
    "VO_10": ("F", "But finding them, managing them, paying them? That's where brands break."),
    "VO_11": ("F", "SideShift. Post a campaign, and creators apply to you. They post from their own accounts. You see what's working. Payment's handled."),
    "VO_12": ("F", "Every creator you just saw is real. SideShift has over a million more."),
    "VO_13": ("F", "The pitch changed hands. Hire the people who hold it."),
}
def post(path, body, raw=False):
    req = urllib.request.Request("https://api.elevenlabs.io" + path, data=json.dumps(body).encode(), headers={"xi-api-key": KEY, "content-type": "application/json"})
    for a in range(5):
        try: return json.load(urllib.request.urlopen(req, timeout=300))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and a < 4: time.sleep(8 * (a + 1)); continue
            raise SystemExit(f"{path}: {e.code} {e.read().decode()[:300]}")
if sys.argv[1] == "gen":
    for vid in (sys.argv[2:] or LINES):
        who, text = LINES[vid]
        for k in (1, 2, 3):
            f = OUT / f"{vid}_{k}.mp3"
            if f.exists(): continue
            d = post(f"/v1/text-to-speech/{VOICE[who]}/with-timestamps?output_format=mp3_44100_192",
                     {"text": text, "model_id": "eleven_v3", "voice_settings": SET[who], "seed": 300 + k})
            f.write_bytes(base64.b64decode(d["audio_base64"])); json.dump(d["alignment"], open(f.with_suffix(".json"), "w"))
            print("vo3", vid, k, flush=True)
elif sys.argv[1] == "check":      # blind Scribe per take: exact words + duration; pick = matching take closest to median length
    res = {}
    for vid, (who, text) in LINES.items():
        want = re.sub(r"\[[^\]]*\]", "", text); want = re.sub(r"[^a-z' ]", "", want.lower().replace("...", " ")).split()
        res[vid] = []
        for k in (1, 2, 3):
            f = OUT / f"{vid}_{k}.mp3"
            out = subprocess.run(["curl", "-s", "-X", "POST", "https://api.elevenlabs.io/v1/speech-to-text", "-H", f"xi-api-key: {KEY}",
                                  "-F", "model_id=scribe_v1", "-F", f"file=@{f}"], capture_output=True, text=True).stdout
            d = json.loads(out); got = re.sub(r"[^a-z' ]", "", d.get("text", "").lower().replace("-", " ")).split()
            ws = [w for w in d.get("words", []) if w.get("type") == "word"]
            res[vid].append({"k": k, "ok": got == want, "heard": d.get("text", ""), "dur": round(ws[-1]["end"], 2) if ws else 0})
        print(vid, [(r["k"], r["ok"], r["dur"]) for r in res[vid]], flush=True)
    json.dump(res, open(P / "audio/vo5/check.json", "w"), indent=1)
