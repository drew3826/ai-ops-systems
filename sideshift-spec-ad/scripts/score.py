#!/usr/bin/env python3
"""v3 score: one continuous big-tech piece per timeline that builds emotionally (ElevenLabs Music composition plans).
Section boundaries follow the story beats of each timeline. usage: score.py [hero cut50 cut15] -> audio/music/score_<name>.mp3"""
import json, sys, time, urllib.request, urllib.error
from pathlib import Path
P = Path(__file__).resolve().parents[1]; V = P.parents[1]
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
GLOBAL = ["modern cinematic tech keynote score", "premium big-tech product film", "emotional build from intimate to triumphant",
          "felt piano motif", "warm analog synth pads", "pulsing arpeggiated synth", "subtle orchestral strings", "clean modern production",
          "instrumental", "106 BPM", "key of D major"]
NEG = ["vinyl crackle", "static", "hiss", "silence", "long pauses", "full stops", "breakdowns to silence", "vocals", "choir", "chimes", "bells", "sparkle", "glockenspiel", "cheesy", "retro", "jingle", "lo-fi", "EDM drop", "dubstep",
       "trailer braams", "big impact hits", "comedy"]
S = {  # name: [(section, ms, positive local styles, negative)]
 "hero": [("Origins", 14000, ["sparse felt piano motif", "soft warm pad", "curious", "intimate", "quiet"], ["drums"]),
          ("Momentum", 16000, ["same piano motif", "soft pulsing synth arpeggio enters", "light ticking percussion", "gradually building"], ["big drums"]),
          ("Lift", 12400, ["fuller arrangement", "rising tension", "brighter", "swelling toward a peak"], []),
          ("Breath", 3600, ["almost silence", "one sustained low warm note", "suspense"], ["drums", "melody"]),
          ("Heart", 18000, ["emotional swell", "groove continues without stopping", "hopeful", "steady drums throughout", "expanding"], []),
          ("Pressure", 5000, ["tense", "sparse ticking", "low drone", "uneasy"], ["melody", "strings"]),
          ("Resolve", 15500, ["confident and clean", "bright modern full arrangement", "driving pulse", "keynote energy", "climbing"], []),
          ("Finale", 5500, ["emotional peak", "then resolves warmly on a final sustained chord under the end card", "long natural tail", "music continues to the very end"], ["abrupt ending", "silence"])],
 "cut50": [("Origins", 6000, ["sparse felt piano motif", "soft warm pad", "curious"], ["drums"]),
           ("Momentum", 10850, ["piano motif continues", "pulsing synth arpeggio", "light ticking percussion", "building"], []),
           ("Breath", 3600, ["almost silence", "one sustained low warm note", "suspense"], ["drums", "melody"]),
           ("Heart", 14350, ["emotional swell", "warm strings and piano", "hopeful", "soft kick enters"], []),
           ("Pressure", 5000, ["tense", "sparse ticking", "low drone"], ["melody"]),
           ("Resolve", 9800, ["confident and clean", "bright modern full arrangement", "driving pulse", "climbing"], []),
           ("Finale", 4850, ["emotional peak", "resolves on a final sustained chord", "ends cleanly"], ["abrupt ending"])],
 "cut15": [("Lift", 3000, ["pulsing synth arpeggio", "piano motif", "building tension"], []),
           ("Heart", 5000, ["emotional swell", "warm strings and piano", "hopeful"], []),
           ("Resolve", 4000, ["confident and clean", "bright full arrangement", "driving pulse"], []),
           ("Finale", 3100, ["emotional peak", "resolves on a final sustained chord", "ends cleanly"], ["abrupt ending"])],
}
sys.path.insert(0, str(P / "scripts"))
import timeline as TLm
STY = {a: (pos, neg) for a, ms, pos, neg in S["hero"]}
def sections(name):
    """section lengths from the timeline's real beats, so the build lands on the shots"""
    segs, vo, total = TLm.layout(name); at = {g["shot"]: g for g in segs}
    def st(sh, loc=0.0): g = at[sh]; return g["at"] + max(0.0, loc - g["lin"])
    if name == "cut15":
        b = [("Lift", st("S13")), ("Heart", st("S15")), ("Resolve", st("S18")), ("Finale", total + 2.5)]
    else:
        swipe = st("S11", 2.4); a1 = swipe
        # v9b: no Breath/Pressure sections (the model renders them as dead air); the mix makes the swipe cut and the chaos dip
        b = [("Origins", a1 * 0.4), ("Momentum", a1 * 0.78), ("Lift", swipe), ("Heart", st("S16")),
             ("Resolve", st("S18")), ("Finale", total + 2.8)]
    out, t = [], 0.0
    for nm, end in b:
        ms = int(round((end - t) * 1000)); t = end
        out.append((nm, ms) + STY[nm])
    return out
OPTS = {   # alternative directions (same story sections, different sound)
 "electronic": ["minimal modern electronic score", "warm analog synth pads", "glassy arpeggios", "clean electronic drums", "premium tech product film", "emotional build", "instrumental", "106 BPM", "key of D major"],
 "indie": ["anthemic indie build", "hand claps and stomps", "bright strummed guitar", "layered synths", "uplifting brand anthem", "emotional build to a big joyful finish", "instrumental", "106 BPM", "key of D major"],
 "beat": ["modern hip-hop soul instrumental", "chopped soul textures", "punchy drums", "warm bass", "confident creator-economy energy", "builds in intensity", "instrumental", "92 BPM", "key of D minor"],
 "groove": ["light afro-house groove", "marimba and kalimba motifs", "warm round bass", "shakers and percussive layers", "global and optimistic", "builds in energy", "instrumental", "112 BPM", "key of D major"],
}
def gen(name, opt=None):
    plan = {"positive_global_styles": OPTS[opt] if opt else GLOBAL, "negative_global_styles": NEG,
            "sections": [{"section_name": a, "duration_ms": ms, "positive_local_styles": pos, "negative_local_styles": neg, "lines": []} for a, ms, pos, neg in sections(name)]}
    print(name, [(x["section_name"], x["duration_ms"]) for x in plan["sections"]], flush=True)
    req = urllib.request.Request("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192", method="POST",
                                 data=json.dumps({"composition_plan": plan, "model_id": "music_v1"}).encode(),
                                 headers={"xi-api-key": KEY, "content-type": "application/json"})
    for a in range(4):
        try:
            data = urllib.request.urlopen(req, timeout=600).read(); break
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:400]
            if a < 3 and e.code in (429, 500, 502, 503): time.sleep(15); continue
            raise SystemExit(f"{name}: {e.code} {msg}")
    out = P / (f"audio/music/opt_{opt}_{name}.mp3" if opt else f"audio/music/score_{name}.mp3"); out.write_bytes(data); print("wrote", out.name, len(data), flush=True)
args = sys.argv[1:]
if args and args[0] == "opt":           # score.py opt <option> [timelines]
    for n in (args[2:] or ["hero"]): gen(n, args[1])
else:
    for n in (args or ["hero", "cut50", "cut15"]): gen(n)
