# AI ops systems

These are systems I designed and run every day as an operator at a performance-creative agency. They turn client footage into finished ads, sort thousands of research items, and check their own work before a person sees it.

**Who did what.** I designed each system, set its rules, made the taste and strategy calls, and decided what counts as good enough. Claude Code (Opus, Sonnet and Haiku) was the lead builder: it wrote most of this code to my direction, and I reviewed, tested and shipped it.

**What's here.** This repo holds about 16,000 lines, picked from about 95,000 lines across my private working repos. Client names, footage, keys and personal data are removed. The logic is the real code, with small changes so each part runs on its own (each folder's README lists them). Every folder has a demo that runs offline with no API keys.

## Start here: an ad built from code, not a timeline

<p>
<img src="docs/img/frames/01-1898.webp" width="120" alt="1898">
<img src="docs/img/frames/02-1955.webp" width="120" alt="1955">
<img src="docs/img/frames/03-1994.webp" width="120" alt="1994">
<img src="docs/img/frames/04-2016.webp" width="120" alt="2016">
<img src="docs/img/frames/05-lock-screen.webp" width="120" alt="Lock screen">
<img src="docs/img/frames/06-hard-part.webp" width="120" alt="The hard part">
<img src="docs/img/frames/07-app-post.webp" width="120" alt="App: post a campaign">
<img src="docs/img/frames/08-app-paid.webp" width="120" alt="App: creators paid">
</p>

"The Pitch Changed Hands" is a spec ad for a creator-marketing platform. It tells 120 years of selling, from an 1898 street pitchman through radio, TV, infomercials and webcams to today's creators.

No one opened an editing timeline. One Python file holds the length of every shot, where each voice line lands and every sound cue. A script builds the whole After Effects project from it, and three cuts (91.55 s, 56.1 s and 15.6 s) in two aspect ratios render from that one source. The ad went through 18 versions of notes in two days.

How it builds:

1. `prep.py` converts every clip to ProRes, because After Effects hangs on H.264 sources.
2. `timeline.py config` is the single source of truth. It writes `cuts.json` with shot lengths, cut windows, voice placement and sound cues.
3. `gen_config.py` adds word-level voice timings, footage picks and UI anchors.
4. `ae/run.sh` drives After Effects through ExtendScript. It builds 18 shot comps, captions, the three cuts and their 4:5 versions.
5. `storyboard.py` makes a review page from draft frames, before the long render.
6. `ae/render.sh` renders with aerender.
7. `timeline.py mix` mixes four buses with ducking keyed off the narrator, normalised to −14 LUFS.
8. `finish.py` muxes, crops to 4:5 and delivers.

### Problems that took more than a day

| Problem | What fixed it |
|---|---|
| Three cuts and two aspect ratios had to stay in sync through 18 rounds of notes. | One timing file. After Effects reads every start and length from `cuts.json` through two helpers, `AT()` and `DUR()`, and the mix reads the same file. |
| Generated music had about 6 seconds of dead silence mid-track, which exposed a hiss underneath. | `gapcheck.py` and `noisecheck.py` run on every score, and it regenerates until both pass. Music plans no longer allow quiet sections. |
| The generated music resolved about 2 seconds early, so the final chord missed the last frame. | The end cue steps back exactly one bar (4 × 60 / bpm seconds), so the chord lands on the logo. |
| Voice takes can drift from the script. | Each of 3 takes per line is blind-checked by a second transcription: 33/39, 36/39 and 35/39 exact matches over three voice rounds. Only exact takes ship. |
| After Effects scripting failed in odd ways: a reserved word froze the app, and 3D phones rendered at 276% scale. | `native` is never used as a name, and 3D parenting uses `setParentWithJump`, not `.parent =`. |
| Captions disappeared against bright graphics. | Captions come from character-level voice alignment, each with a backing plate. They're audited with a contact sheet cropped at every caption's midpoint. |

Try it without After Effects:

```bash
cd sideshift-spec-ad
python scripts/timeline.py config --demo   # prints the three cut lengths from one timing table
python scripts/gapcheck.py --demo          # plants a 1.5 s silent gap and catches it
```

## The systems

| Folder | What it does | Built with | Lines |
|---|---|---|---|
| [`sideshift-spec-ad/`](sideshift-spec-ad/) | The ad above: timing source, After Effects build, generated audio, audio checks | Python, ExtendScript, ffmpeg, ElevenLabs, HeyGen | 4.3k |
| [`video-pipeline/`](video-pipeline/) | Raw creator footage to finished, checked ads. Work is split by cost across agents, with eight gates before delivery. | Python, ffmpeg, Apple Vision (Swift), Claude Code agents | 1.6k |
| [`jev-decisions/`](jev-decisions/) | Repeated yes/no and pick-one calls run on a cheap decision model, but only after testing against hand labels | Python, 29 task specs, calibration reports | 0.7k |
| [`market-research/`](market-research/) | Watches competitors' video ads, ranks them by days live, transcribes and tags them, and writes the research section of a creative brief | Python, launchd, n8n, Airtable | 1.4k |
| [`lead-pipeline/`](lead-pipeline/) | Finds hiring and buying signals before they reach job boards, then filters, enriches and ranks them under a hard cost cap | Python, per-call cost caps | 0.6k |
| [`dashboards/`](dashboards/) | Funnel diagnosis, daily numbers, an ads control room and lead attribution | TypeScript, Cloudflare Workers, D1 (SQL), 61 tests | 4.8k |
| [`delivery-app/`](delivery-app/) | Tracks every client's ad batches and flags what needs chasing | Next.js, React, NextAuth, Airtable | 2.7k |

### What the apps look like

Real code, run locally on made-up data for an invented agency.

| | |
|---|---|
| <img src="docs/img/apps/funnel-bottleneck.webp" alt="Funnel dashboard: the one fix"> **The one fix.** The engine compares every funnel stat with its normal range and names the single biggest bottleneck, what to do and when it counts as fixed. | <img src="docs/img/apps/daily-sheet.webp" alt="Daily sheet"> **Daily sheet.** Spend through ROAS, one row per day, coloured against benchmarks, with data-source freshness on top. |
| <img src="docs/img/apps/ads-control-room.webp" alt="Ads control room"> **Ads control room.** Every account compared with its own 30-day average, not hand-set targets, with alerts for disapproved ads and cost spikes. | <img src="docs/img/apps/attribution.webp" alt="Lead attribution"> **Lead attribution.** Visitors to purchases by channel, including AI search, with any-, first- and last-touch views. |
| <img src="docs/img/apps/delivery-board.webp" alt="Delivery app"> **Delivery app.** Each client's owner, active batches and most urgent chase flag, running here against a stand-in Airtable. | |

### Why Airtable here, SQL there

| System | Data store | Why | Limits handled in code |
|---|---|---|---|
| `delivery-app` | Airtable | The team and clients already work there. Non-coders can fix a record or add a field without a developer, and there's nothing to migrate. | Airtable allows 5 requests a second, so the client caps itself at 4/s, retries with backoff on 429s, batches writes and caches for 45 s. It has no delete function, so it can't wipe data. Business rules are plain functions kept apart from the store. |
| `dashboards` | Cloudflare D1 (SQL) | Joins and months of daily history across ad spend, calls, sales and payments | 11 versioned migrations, with the funnel engine tested against hand-worked numbers |
| `market-research` | Airtable | The creative team reads, tags and filters the research there. | The watcher only pushes; people own the edits. |
| `jev-decisions` | JSON files in git | Each task's test set should be versioned with the task it tests. | Every calibration run writes a report next to its task. |

## Video pipeline: the work checks itself

Before an ad reaches a person, `gates.py` runs eight checks on the final render. A failure blocks delivery.

| Gate | What it catches |
|---|---|
| `composition` | Banned assets, sound effects when the style says none, a colour grade nobody approved |
| `silences` | Pauses in the cut voice longer than the style allows |
| `spec` | Anything other than 1080×1920, 30 fps, h264 + aac at the expected length |
| `loudness` | LUFS out of tolerance, or true peak over the limit |
| `black` | A black run of 0.1 s or more |
| `flash` | A single stray dark frame |
| `faces_vs_captions` | Captions or graphics on a face, found with Apple Vision on the final render |
| `sync` | Lip sync more than 2 frames off, found by cross-correlating motion with the audio |

```bash
cd video-pipeline
python gates/gates.py --demo   # builds a test clip with planted faults; black, flash and silences fail as planned
```

The work is split by cost. Opus plans and builds graphics, Sonnet fixes and reviews, and Haiku runs ffmpeg and file jobs. Repeated yes/no calls go to Jev, a decision model that costs about $0.04 per million tokens. I enforced this with a hook for a while, then removed it when it slowed edits from about 20 minutes to hours. It's guidance now.

## Jev: measure before you trust

Every repeated yes/no or pick-one call is tested against hand-labelled examples first. A task acts only above a tested confidence level and sends the rest to a person or to Claude. These are the results, including the tasks that weren't used:

| Task | Tested on | Result | Used? |
|---|---|---|---|
| Keep or cut each take | 219 segments, 12 ads | 95% keep-vs-cut; 97% exact label on the 81% it's sure of | Yes |
| Flag claims needing proof | 207 sentences, 73 ads | Catches 87 of 92 must-check lines | Yes, a person decides |
| Landing page vertical | 30 pages | 97% | Yes |
| Search keyword intent | 283 keywords | 82% overall, 98% on the 60% it's sure of | Yes, with review |
| Route client notes to the right fixer | 119 notes | 69% overall, 92% when sure | Advisory |
| Hook type coding | 365 hand-coded ads | 62% | Second coder only |
| Pick B-roll for a beat | Tested | 54% | No |
| Match B-roll to words | Tested | 41% | No |

```bash
cd jev-decisions
python calibrate.py --replay demo/take_segment_replay.jsonl   # replays the real 219-segment test, no API call
```

## Run the dashboards

```bash
cd dashboards/funnel-dash && npm install && npm run demo          # http://localhost:8799
cd dashboards/attribution-dash && npm install && npm run demo     # http://localhost:8798
cd delivery-app && npm install && npm run demo                    # http://localhost:3010
```

Each demo seeds made-up data locally. Nothing calls a live service, and no keys or Cloudflare login are needed.

## What's unfinished

- **Delivery app:** build steps 1–3 of 6 are done, and it has no automated tests. The demo is read-only.
- **Video pipeline:** has validators, not a unit-test suite. The Swift Vision tools type-check, but they aren't run in the demo.
- **Market research and lead pipeline:** the real runs need paid data APIs, so the demos use small invented inputs.

## More

- [`docs/BUILD-LOG.md`](docs/BUILD-LOG.md): dated milestones, September to December 2026, and how this repo's history was assembled.
- [drewdowd.com](https://drewdowd.com): the same systems explained for non-engineers.
