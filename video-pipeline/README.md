# video-pipeline

Validators, scripts and agent role files from a short-form video ad pipeline: raw talking-head footage in, a checked 9:16 ad out. Drew designed the pipeline and the rules the gates enforce; Claude Code wrote most of the code to that direction. The part worth looking at is the gates: pass/fail checks that code runs between steps, so quality rules do not depend on anyone remembering them.

These are validators, not a unit-test suite. They check the output of a video build (black frames, silences, loudness, caption-over-face, lip sync). They have no test fixtures beyond the self-contained `--demo` below.

## How the pipeline works

1. **Raw footage.** `scripts/new-ad.sh` copies the raw clip into a new project, tone-maps iPhone HDR (HLG) footage to SDR, and scaffolds a HyperFrames (HTML-rendered video) project from a style template.
2. **Transcript.** `scripts/transcribe.sh` calls ElevenLabs Scribe and writes a word-level `transcript.json`.
3. **Cut.** `scripts/jev_steps.py` asks Jev (a cheap decision model) which takes to keep and which fillers to cut, and flags claims for a human. `scripts/jcut.py` then adds J-cuts (audio leads picture) without moving word timings. `scripts/cutout.sh` makes a speaker cutout for graphics that sit behind the head.
4. **Build.** A per-ad kit (not included) builds the composition in the chosen style (`styles/studio-white/` is one example). `scripts/storyboard.py` makes a beat-by-beat review page before anything renders.
5. **Eight gates.** `gates/gates.py` is called between steps by each kit's `pipeline.py` (not included) and stops on the first FAIL:

| Gate | What it fails on |
|---|---|
| `composition` | banned assets in the HTML, SFX when the kit says none, a colour grade or vignette nobody approved |
| `silences` | a pause in the cut voice longer than 0.3 s (the tail is ignored) |
| `spec` | not 1080x1920, 30 fps, h264 + aac, or the wrong length |
| `loudness` | integrated loudness off -14 LUFS, or true peak too high |
| `black` | a black run of 0.1 s or more before the end card |
| `flash` | one frame much darker than both neighbours |
| `faces_vs_captions` | a caption line covered by the speaker's face in the final render (Apple Vision, `vision/`) |
| `sync` | lip sync more than 2 frames off (`qa_sync.py`; an inconclusive read is a warning) |

   `route_failure` is not a gate. It asks Jev who should fix each failed check.
6. **Delivery.** `scripts/finish.sh` renders, loudness-normalises to -14 LUFS, and writes a probe report and a contact sheet.

## Cost routing

Opus plans and builds graphics. Sonnet fixes and reviews. Haiku runs ffmpeg and file operations. Jev (not an LLM) makes yes/no and pick-one calls. The four role files are in `agents/`; the policy is in [`agents/MODEL-ROUTING.md`](agents/MODEL-ROUTING.md).

Honest status: the PreToolUse hook that blocked video commands in the main chat was switched off on 2026-11-10 for speed. The routing is guidance now, not enforced.

## Main files

- `gates/gates.py` - the eight gates, `route_failure`, and the `--demo`.
- `gates/qa_sync.py` - cut sheets and lip-sync drift check on a finished render.
- `vision/qa_vision.swift`, `face_track.swift` - Apple Vision face, hand and on-screen text boxes per frame.
- `vision/vmatte.swift`, `seg.swift` - person matte per frame, for graphics behind the speaker.
- `agents/video-builder|fixer|ops|qa.md` - the four Claude Code agent roles. `agents/MODEL-ROUTING.md` - the cost policy.
- `scripts/` - `new-ad.sh`, `transcribe.sh`, `jev_steps.py`, `jcut.py`, `cutout.sh`, `storyboard.py`, `finish.sh`, `token_usage.py` (token cost per model from a Claude Code session transcript).
- `styles/studio-white/` - one example style (README, style guide, tokens, spec). The build template and fonts are not included.

## Run the demo

Needs Python 3 and ffmpeg/ffprobe on PATH. No keys, no network.

```
python gates/gates.py --demo
```

It builds a 6 s, 1080x1920, 30 fps clip with ffmpeg (`testsrc2` plus a 440 Hz tone) with faults planted on purpose: 0.3 s of black at 2.0 s, a single black frame at 4.0 s, and a 1.5 s silent gap at 3.0 s. Then it runs every gate that works offline. Real output:

```
synthetic clip: .../gates_demo_xxxx/sample.mp4  (6.00 s)
gate                               expected  result   detail
composition (clean html)           PASS      PASS     no banned assets, no SFX, no grade/vignette
composition (html with a chime)    FAIL      FAIL     banned asset assets/ui-chime-3.mp3 (matches chime)
spec 1080x1920 30fps h264/aac      PASS      PASS     1080x1920 30fps h264/aac 6.00s
loudness -14 LUFS (+-3)            PASS      PASS     -14.6 LUFS, TP -8.8 dBTP
black frames                       FAIL      FAIL     black 2.00-2.33s
single-frame flash                 FAIL      FAIL     frame 120 (4.000s): YAVG 16.0 vs 126.3 / 126.3
silences over 0.3 s                FAIL      FAIL     pause 1.49s at 3.01s
faces_vs_captions                  -         SKIP     skipped (needs caption boxes + a real face on screen; ...)
sync (lip sync)                    -         SKIP     skipped (needs an hf/ composition folder with the a-roll; ...)
route_failure (Jev)                -         SKIP     skipped (needs the Jev decision model, a paid service; advisory only)

Planted faults caught: black, flash, silences.
```

The exit code is 0 when every gate behaves as expected. `faces_vs_captions` is skipped on purpose: a test pattern has no face, so the check would pass for no reason. The four Swift tools do type-check on macOS (`swiftc -typecheck vision/*.swift`) but were not run against footage for this copy.

## Changes for the public copy

- `gates/gates.py`: ffmpeg and ffprobe come from `FFMPEG` / `FFPROBE` (default: on PATH) instead of a bundled `bin/`. The `sync` gate runs `qa_sync.py` with the current Python. The Jev folder is read from `JEV_DIR`. Added the `--demo` function and entry point at the end of the file. No gate logic changed.
- `gates/qa_sync.py`, `scripts/*`: removed hard-coded machine paths; project folders default to `./projects` (override with `PROJECTS_DIR`); the ElevenLabs key comes only from `ELEVENLABS_API_KEY`.
- `scripts/finish.sh`: output file name no longer carries a brand prefix.
- `agents/*.md`: machine paths and the brand name removed, otherwise as written.
- `vision/`: the Swift files are the shared copies used by every kit (identical across projects); `seg.swift` is from the style template of the same project.
- `styles/studio-white/`: client and creator references removed from README and style.json.

## Limits

- The gates are called by per-kit `pipeline.py` files that are not in this repo, so the full chain does not run from here. The demo exercises the gates directly.
- `new-ad.sh`, `finish.sh` and `cutout.sh` need HyperFrames (`npx hyperframes@0.8.68`) and, for HDR footage, macOS `avconvert`. `transcribe.sh` needs an ElevenLabs key.
- `jev_steps.py` and `route_failure` need the Jev model (a paid service). Both are advisory and skip quietly when it is missing. The Jev side is in `../jev-decisions`.
- The Vision-based checks are macOS only.
- Several rules in `gates.py` (`BANNED_ASSETS`, the grade check) encode one editor's taste. Change them to suit yours.
