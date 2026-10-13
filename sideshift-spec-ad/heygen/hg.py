#!/usr/bin/env python3
"""SideShift "The Pitch Changed Hands": HeyGen heygen-video-1 text_to_video period pitch shots (no stock accounts).

usage: hg.py submit prompts.json [id ...]   prompts.json = [{"id", "prompt", "ar": "16:9"|"9:16", "res"?: "1080p", "duration"?: 5}]
       hg.py poll                           download finished clips -> raw/<id>.mp4
       hg.py status
Key: HEYGEN_API_KEY environment variable only.
"""
import json, sys, time, urllib.error, urllib.request
from pathlib import Path

H = Path(__file__).resolve().parent
KEY = __import__("os").environ.get("HEYGEN_API_KEY", "")
JOBS = H / "jobs.json"
LOOK = {
    "now": "\n\nLook: real modern creator video shot on an iPhone front camera, natural window light, true-to-life colour, slight handheld movement, authentic and unpolished but well lit. No filters.",
    "1898": "\n\nLook: authentic 1898 actuality film staging, natural daylight, period-accurate clothes, hats, wagons and storefronts. Realistic, documentary.",   # the AE era preset does the heavy lifting; HeyGen only needs period-true staging, wardrobe and light
    "1932": "\n\nLook: authentic early 1930s black-and-white film footage of a radio studio, 35mm, hard key light, period-accurate suits, hair and microphones. Realistic, documentary.",
    "1955": "\n\nLook: authentic 1955 live American television commercial, shot on a studio TV camera, locked-off frontal framing, flat bright studio light, period-accurate set, hair and wardrobe. Played straight.",
    "1966": "\n\nLook: authentic 1966 Manhattan advertising-agency footage, 35mm film, warm Kodachrome colour, tungsten practicals, cigarette haze in the air, period-accurate suits, ties and haircuts. Realistic, documentary.",
    "1978": "\n\nLook: authentic 1978 television beauty commercial, 35mm film with soft-focus diffusion, warm golden key light, bloom on highlights, feathered 1970s hair. Realistic, sincere, not parody.",
    "1994": "\n\nLook: authentic 1994 American late-night infomercial, shot on a Betacam studio video camera, flat bright TV-studio lighting, saturated colours, period-accurate early-90s clothes. Played completely straight.",
    "2007": "\n\nLook: authentic 2007 webcam vlog, low-resolution laptop webcam, warm lamp light, slightly soft and noisy, framing a little too close. Sincere, a bit awkward.",
    "2012": "\n\nLook: authentic 2012 lifestyle product video, bright natural window light, clean white surface. Realistic.",
    "2016": "\n\nLook: polished 2016 beauty YouTuber video, ring light with circular catchlights in the eyes, glossy and saturated, very clean, shallow depth of field, rehearsed and perfect.",
}
NO_TEXT = (" No logos, no brand names and no readable text anywhere in frame, except any sign text explicitly described. "
           "Screens show only abstract shapes and colour. No watermark. Sound: ambient only, no music, no speech.")


def api(method, path, body=None):
    req = urllib.request.Request("https://api.heygen.com" + path, method=method,
                                 data=json.dumps(body).encode() if body else None,
                                 headers={"x-api-key": KEY, "content-type": "application/json"})
    for attempt in range(8):
        try:
            return json.load(urllib.request.urlopen(req))["data"]
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 7:
                time.sleep(20 + 10 * attempt); continue
            raise SystemExit(f"{method} {path}: {e.code} {e.read().decode()[:600]}")


jobs = json.load(open(JOBS)) if JOBS.exists() else {}
cmd = sys.argv[1]
if cmd == "submit":
    only = set(sys.argv[3:])
    for p in json.load(open(H / sys.argv[2])):
        if only and p["id"] not in only:
            continue
        if p["id"] in jobs and jobs[p["id"]]["status"] != "failed" and not only:
            print("skip (exists)", p["id"]); continue
        body = {"model": "heygen-video-1", "mode": "text_to_video",
                "prompt": p["prompt"] + LOOK[p["era"]] + NO_TEXT,
                "duration": p.get("duration", 5), "resolution": p.get("res", "1080p"),
                "aspect_ratio": p.get("ar", "9:16"), "prompt_enhancement": p.get("enhance", "turbo")}
        d = api("POST", "/v3/models/videos", body)
        jobs[p["id"]] = {"video_id": d["video_id"], "status": d["status"], "prompt": p["prompt"], "era": p["era"]}
        print("submitted", p["id"], d["video_id"], flush=True)
        json.dump(jobs, open(JOBS, "w"), indent=1)
        time.sleep(2.5)
elif cmd in ("poll", "status"):
    (H / "raw").mkdir(exist_ok=True)
    while True:
        pending = 0
        for k, j in jobs.items():
            if (j["status"] == "completed" and (H / f"raw/{k}.mp4").exists()) or j["status"] in ("failed", "cancelled"):
                continue
            d = api("GET", f"/v3/models/videos/{j['video_id']}")
            j["status"] = d["status"]
            if d["status"] == "completed" and cmd == "poll":
                urllib.request.urlretrieve(d["video_url"], H / f"raw/{k}.mp4")
                print("done", k, d.get("width"), d.get("height"), flush=True)
            elif d["status"] in ("failed", "cancelled"):
                j["fail"] = f'{d.get("failure_code")}: {d.get("failure_message")}'
                print("FAIL", k, j["fail"], flush=True)
            else:
                pending += 1
        json.dump(jobs, open(JOBS, "w"), indent=1)
        if cmd == "status" or not pending:
            break
        time.sleep(20)
    for k, j in jobs.items():
        print(f"{k:24s} {j['status']} {j.get('fail', '')}")
    print("POLLDONE")
