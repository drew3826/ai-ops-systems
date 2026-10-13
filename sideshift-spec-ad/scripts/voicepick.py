import base64, json, urllib.request, urllib.error, time, subprocess
from pathlib import Path
P = Path(__file__).resolve().parents[1]; V = P.parents[1]
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
MT = "For a hundred years, every era had one face that sold you something. Then it got expensive. Then it got famous."
FT = "Here's what changed. The pitch used to have one face. Now it needs hundreds. Because every buyer trusts someone different."
C = [("M1", "Roger", "VOICE_ID_STOCK_M1", "eleven_v3", MT), ("M2", "Chris", "VOICE_ID_STOCK_M2", "eleven_v3", MT),
     ("M3", "Will", "VOICE_ID_STOCK_M3", "eleven_v3", MT), ("M4", "Eric", "VOICE_ID_STOCK_M4", "eleven_v3", MT),
     ("M5", "Brian", "VOICE_ID_STOCK_M5", "eleven_v3", MT), ("M6", "Roger (v2, slow)", "VOICE_ID_STOCK_M1", "eleven_multilingual_v2", MT),
     ("F1", "Sarah", "VOICE_ID_STOCK_F1", "eleven_v3", FT), ("F2", "Jessica", "VOICE_ID_STOCK_F2", "eleven_v3", FT),
     ("F3", "River", "VOICE_ID_STOCK_F3", "eleven_v3", FT), ("F4", "Matilda", "VOICE_ID_STOCK_F4", "eleven_v3", FT),
     ("F5", "Bella", "VOICE_ID_STOCK_F5", "eleven_v3", FT), ("F6", "Sarah (v2, slow)", "VOICE_ID_STOCK_F1", "eleven_multilingual_v2", FT)]
out = []
for cid, name, vid, model, text in C:
    f = P / f"voicepick/audio/{cid}.mp3"
    vs = {"stability": 0.0, "similarity_boost": 0.8} if model == "eleven_v3" else {"stability": 0.3, "similarity_boost": 0.8, "style": 0.35, "use_speaker_boost": True, "speed": 0.93}
    if not f.exists():
        body = {"text": text, "model_id": model, "voice_settings": vs, "seed": 7}
        req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128", data=json.dumps(body).encode(),
                                     headers={"xi-api-key": KEY, "content-type": "application/json"})
        for a in range(4):
            try: f.write_bytes(urllib.request.urlopen(req, timeout=300).read()); break
            except urllib.error.HTTPError as e:
                if a < 3 and e.code in (429, 500, 502, 503): time.sleep(10); continue
                raise SystemExit(f"{cid}: {e.code} {e.read().decode()[:200]}")
    out.append({"id": cid, "name": name, "model": "v3 (creative)" if model == "eleven_v3" else "v2 (relaxed, 0.93x)", "file": f"audio/{cid}.mp3"})
    print(cid, name, flush=True)
json.dump(out, open(P / "voicepick/list.json", "w"), indent=1)
