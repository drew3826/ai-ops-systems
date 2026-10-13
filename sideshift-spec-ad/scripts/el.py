#!/usr/bin/env python3
"""ElevenLabs for 'The Pitch Changed Hands': narrator voice design, VO takes, SFX, hum.

usage:
  el.py design M|F            3 Voice Design previews -> audio/vo/design/<M|F>_<n>.mp3 (+ ids in design.json)
  el.py keep M|F <n>          save preview n as a library voice; id -> audio/vo/voices.json
  el.py vo [ID ...]           VO lines (3 takes each, with word timestamps) -> audio/vo/takes/<ID>_<k>.mp3/.json
  el.py sfx [ID ...]          SFX -> audio/sfx/<ID>.mp3
Key: ELEVENLABS_API_KEY environment variable (see ../.env.example).
"""
import base64, json, sys, time, urllib.error, urllib.request
from pathlib import Path

P = Path(__file__).resolve().parents[1]
V = P.parents[1]
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
VO = P / "audio/vo"

DESIGN = {
    "M": ("Deep, authoritative male narrator in his 50s. Rich, resonant baritone with documentary gravitas. Measured "
          "pace, precise diction, a faint dry wit. Sounds like he's narrating a prestige history documentary. "
          "Studio-quality recording, close mic.",
          "For a hundred years, every era had one face that sold you something. Then it got expensive. Then it got "
          "famous. Then it got annoying. Then regular people picked it up. And then everyone learned to scroll."),
    "F": ("Confident, authoritative female narrator in her late 30s to mid 40s. Clear, grounded, slightly low register. "
          "Modern and direct, warm but never salesy. Sounds like a premium tech brand keynote narrator who knows exactly "
          "what she's talking about. Studio-quality recording, close mic.",
          "Here's what changed. The pitch used to have one face. Now it needs hundreds. Because every buyer trusts "
          "someone different. The pitch changed hands. Hire the people who hold it."),
}
SET = {"M": {"stability": 0.6, "similarity_boost": 0.75, "style": 0.15, "use_speaker_boost": True},
       "F": {"stability": 0.55, "similarity_boost": 0.75, "style": 0.2, "use_speaker_boost": True}}

LINES = {   # id: (voice M|F, text)   — VO_12 uses SideShift's own brand-guide claim "1M+ creators on platform"
    "VO_01": ("M", "For a hundred years, every era had one face that sold you something."),
    "VO_02": ("M", "Then it got expensive."),
    "VO_03": ("M", "Then it got famous."),
    "VO_04": ("M", "Then it got annoying."),
    "VO_05": ("M", "Then regular people picked it up."),
    "VO_06": ("M", "Then it got polished again."),
    "VO_07": ("M", "And then everyone learned to scroll."),
    "VO_08": ("F", "Here's what changed. The pitch used to have one face. Now it needs hundreds."),
    "VO_09": ("F", "Because every buyer trusts someone different. The brands winning today test dozens of creators to find out who."),
    "VO_10": ("F", "But finding them, managing them, paying them? That's where brands break."),
    "VO_11": ("F", "SideShift. Post a campaign, and creators apply to you. They post from their own accounts. You see what's working. Payment's handled."),
    "VO_12": ("F", "Every creator you just saw is real. SideShift has over a million more."),
    "VO_13": ("F", "The pitch changed hands. Hire the people who hold it."),
}

SFX = {   # id: (prompt, seconds)
    "SFX_CROWD_1898": ("Small outdoor crowd murmuring and calling out, 1890s town street, distant horse hooves on cobblestones", 7),
    "SFX_RADIO": ("Old 1930s tube radio warming up, hum and crackle, a dial being tuned", 3),
    "SFX_PROJECTOR": ("Vintage 16mm film projector running, steady mechanical clatter loop", 6),
    "SFX_WHOOSH_SOFT": ("Short soft low whoosh transition, airy but deep, no sparkle", 1),
    "SFX_VHS": ("VHS tape tracking glitch, short warble and static burst", 1),
    "SFX_DIALUP": ("Dial-up modem connection handshake screech", 3),
    "SFX_CLICK": ("Old computer mouse clicks, rapid frantic clicking", 2),
    "SFX_POPUP": ("Early 2000s computer error pop-up ding, single", 1),
    "SFX_SHUTTER": ("Soft phone camera shutter click", 1),
    "SFX_SWIPE": ("Quick phone screen swipe whoosh, finger flick", 1),
    "SFX_NOTIF_CHAOS": ("Overwhelming pile-up of phone notification pings, email alerts and message buzzes, stressful, accelerating", 5),
    "SFX_TILE": ("Soft digital pop, a tile appearing on screen, short and muted", 1),
    "SFX_SUB": ("Deep cinematic sub-bass hit with a long low tail", 3),
    "SFX_TAPE_STOP": ("Music tape stop, record slowing down abruptly", 1),
    "SFX_REWIND": ("VHS tape rewinding fast, mechanical whir", 2),
    "SFX_TV_ON": ("Old 1950s television switching on, high pitched whine and static", 2),
    "SFX_SUSPENSE": ("Very quiet, low, eerie suspense drone in a dark room with a slow heartbeat-like sub-bass pulse, tense and uneasy, cinematic, no melody, no high frequencies, no sparkle.", 3),
    "SFX_REV_SWELL": ("Deep low reverse swell building tension for one and a half seconds and stopping abruptly, like a reversed boom, dark and smooth, no cymbal shimmer, no high frequencies, no sparkle.", 2),
    "SFX_TAP": ("A single crisp, soft modern phone screen tap, a subtle short click, close and clean, no beep, no chime.", 1),
    "SFX_WAKE": ("A phone screen lighting up in a dark room: a soft, warm, low electronic swell blooming into a gentle sub-bass glow, cinematic and clean. No chime, no ding, no bell, no sparkle, no notification sound.", 2),
    "SFX_RISER_LOW": ("A soft, low, dark cinematic riser building tension for two seconds, deep and smooth, ending abruptly. No whoosh air, no sparkle, no high frequencies.", 2),
}


def call(path, body=None, raw=False):
    req = urllib.request.Request("https://api.elevenlabs.io" + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"xi-api-key": KEY, "content-type": "application/json"})
    for attempt in range(5):
        try:
            r = urllib.request.urlopen(req, timeout=300)
            return r.read() if raw else json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:500]
            if e.code in (429, 500, 502, 503) and attempt < 4:
                time.sleep(8 * (attempt + 1)); continue
            raise SystemExit(f"{path}: {e.code} {msg}")


def voices():
    f = VO / "voices.json"
    return json.load(open(f)) if f.exists() else {}


cmd = sys.argv[1]
if cmd == "design":
    who = sys.argv[2]; desc, text = DESIGN[who]
    d = call("/v1/text-to-voice/design", {"voice_description": desc, "text": text, "model_id": "eleven_multilingual_ttv_v2"})
    (VO / "design").mkdir(parents=True, exist_ok=True)
    meta = json.load(open(VO / "design/design.json")) if (VO / "design/design.json").exists() else {}
    for i, pv in enumerate(d["previews"], 1):
        (VO / f"design/{who}_{i}.mp3").write_bytes(base64.b64decode(pv["audio_base_64"]))
        meta[f"{who}_{i}"] = pv["generated_voice_id"]
        print("preview", who, i, pv["generated_voice_id"])
    json.dump(meta, open(VO / "design/design.json", "w"), indent=1)
elif cmd == "keep":
    who, n = sys.argv[2], sys.argv[3]
    gid = json.load(open(VO / "design/design.json"))[f"{who}_{n}"]
    name = {"M": "Pitch Narrator M (SideShift)", "F": "Pitch Narrator F (SideShift)"}[who]
    d = call("/v1/text-to-voice", {"voice_name": name, "voice_description": DESIGN[who][0], "generated_voice_id": gid})
    v = voices(); v[who] = d["voice_id"]; json.dump(v, open(VO / "voices.json", "w"), indent=1)
    print("kept", who, d["voice_id"])
elif cmd == "vo":
    v = voices(); (VO / "takes").mkdir(parents=True, exist_ok=True)
    ids = sys.argv[2:] or list(LINES)
    for i in ids:
        who, text = LINES[i]
        for k in (1, 2, 3):
            out = VO / f"takes/{i}_{k}.mp3"
            if out.exists(): continue
            d = call(f"/v1/text-to-speech/{v[who]}/with-timestamps?output_format=mp3_44100_192",
                     {"text": text, "model_id": "eleven_multilingual_v2", "voice_settings": SET[who], "seed": 100 + k})
            out.write_bytes(base64.b64decode(d["audio_base64"]))
            json.dump(d["alignment"], open(out.with_suffix(".json"), "w"))
            print("vo", i, k, flush=True)
elif cmd == "sfx":
    (P / "audio/sfx").mkdir(parents=True, exist_ok=True)
    for i in (sys.argv[2:] or list(SFX)):
        out = P / f"audio/sfx/{i}.mp3"
        if out.exists(): continue
        prompt, sec = SFX[i]
        out.write_bytes(call("/v1/sound-generation", {"text": prompt, "duration_seconds": sec, "prompt_influence": 0.5}, raw=True))
        print("sfx", i, flush=True)
