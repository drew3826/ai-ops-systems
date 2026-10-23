# Market research: competitor video ads, ranked, analysed and handed to writers

Before a writer scripts ads for a new client, someone has to find out what already works in that client's market. This pipeline does that. It pulls competitors' active Meta video ads, ranks them by how many days they have been live (an ad that keeps running is probably paying for itself), downloads and transcribes them, has Claude break each one down, and publishes a reference page plus a brief section for the writers. Everything lands in Airtable.

It runs unattended. A launchd job checks Airtable every two minutes. When a client's onboarding creates a research brief with status "Requested", it starts a headless Claude run, and when the run finishes, n8n posts the links to Slack.

## How it works

1. `watch.py` (launchd, every 2 minutes) looks for research briefs with Status = Requested. It starts a headless Claude run for pass 1. It uses no model time when nothing is waiting. A run that dies without finishing is moved to Needs Review.
2. `pull_ads.py` searches the Meta Ad Library through treg for a list of queries, keeps video ads only, merges duplicates, and sorts by days live. `pull_client_ads.py` does the same for the client's own page.
3. A cheap Jev relevance filter (see `../jev-decisions`) drops off-topic advertisers. Claude picks the references.
4. `fetch_media.py` downloads each video, builds a 12-frame contact sheet and fetches the transcript. `transcribe.py` fills gaps with speech-to-text.
5. Sonnet agents write a structured breakdown per ad using `breakdown_prompt.md`. Opus writes the synthesis: formats, picks, saturation flags, open space.
6. `prep_reel.py` and `build_reel.py` compress the videos and build the reference page. `build_doc.py` writes the brief section. `build_hub.py` builds an index page.
7. `push_airtable.py` writes the reference ads to a Winning Ads Library table. `tag_library.py` tags them (Jev first, a Claude pass for the unsure ones).
8. `callback.py` tells n8n the step is done. n8n posts to Slack and marks the brief.
9. Pass 2 starts once the copywriter's brief exists. It adds a reference video, beat structure, shot list and edit goal for every ad slot.

## Main files

- `watch.py`: the launchd watcher and the headless Claude launcher.
- `com.example.marketproof.plist`: the launchd job. Replace `~` with your absolute home path before loading.
- `save_token.sh`: stores a long-lived Claude token in the Keychain without printing it.
- `at.py`: small Airtable REST helper (get, list, update).
- `pull_ads.py`, `pull_client_ads.py`: Ad Library search and ranking by days live.
- `fetch_media.py`, `transcribe.py`: media, frames, transcripts.
- `breakdown_prompt.md`, `library_prompt.md`, `format_menu.md`, `hook_formulas.md`/`.py`: the prompts and house reference files.
- `build_reel.py`, `build_doc.py`, `build_hub.py`, `prep_reel.py`, `reel_template.html`, `hub_template.html`: page and brief builders.
- `push_airtable.py`, `tag_library.py`, `tag_ours.py`, `ours_running.py`, `backfill.py`: Airtable writes, library tagging, "are our ads still running" matching, bulk backfill.
- `callback.py`, `read_doc.py`, `config.example.json`: n8n callback and Google Doc reader (through an Apps Script).
- `n8n/`: the two workflows (add to onboarding, Claude callback), with every credential id, webhook, base id, table id, channel and user id replaced by a placeholder.
- `docs/market-proof-SKILL.md`: the Claude skill that the watcher runs. It is the step-by-step spec for passes 1 and 2.
- `demo/`: invented Ad Library data for the offline demo.

## Run the demo (offline, no keys, no treg)

`pull_ads.py` caches each search page on disk and reads the cache before calling anything. The demo ships a pre-filled cache of six invented ads (two searches, one duplicate across both, one image-only ad), so the unchanged script runs with no network. `MP_TODAY` pins the date so days-live is repeatable.

```
MP_TODAY=2026-12-16 python3 pull_ads.py demo/northwind-fitness demo/queries.json
python3 demo/show_ranked.py demo/northwind-fitness/ads.json
```

Output:

```
'gym membership': 4
'home workout program': 3
5 unique video ads, 4 advertisers
 # days  advertiser               relation           queries
 1  212  Summit Strength Club     Direct competitor  gym membership
        'Three-day free pass. No contract.'  cta=Learn More  https://www.facebook.com/ads/library/?id=1000000000001
 2  131  Pulse Home Fitness       Adjacent market    home workout program
        'Train at home in 20 minutes.'  cta=Learn More  https://www.facebook.com/ads/library/?id=1000000000004
 3   88  Lumen Studio Pilates     Adjacent market    home workout program
        'Small-group classes, real coaching.'  cta=Book Now  https://www.facebook.com/ads/library/?id=1000000000006
 4   64  Pulse Home Fitness       Direct competitor  gym membership, home workout program
        'Why your workouts stall after week three.'  cta=Learn More  https://www.facebook.com/ads/library/?id=1000000000002
 5    9  Harbor Yoga Collective   Direct competitor  gym membership
        'New members: first month half off.'  cta=Sign Up  https://www.facebook.com/ads/library/?id=1000000000003
```

The image-only ad was dropped because the pipeline keeps video ads only. The ad found by both searches appears once with both queries listed. The run writes `ads.json` next to the cache; it is generated, not shipped.

## Changes for the public copy

- Airtable base, table ids and the token come from environment variables (`.env.example`). Table ids are placeholders in `at.py`.
- Local tool paths (ffmpeg, the Jev folder, a finals folder) became environment variables with simple defaults.
- `pull_ads.py` accepts `MP_TODAY` so the demo is repeatable.
- `watch.py` lost one internal step (feeding another internal dashboard after a run).
- `push_airtable.py` and `callback.py` use a private-pages publisher that is not shipped; they fall back to plain links.
- Names in prompts and templates were replaced (the agency is "Meridian Growth Studio"; the copywriter is "the copy lead"). The n8n files are placeholders only. Per-client folders, media, transcripts, pages, briefs, backfill outputs, a one-off column filler and a client-specific pass-2 script were left out.

## Honest limits

- Only the ad-ranking step runs offline. Everything else needs paid APIs and accounts: treg (Ad Library data), Airtable, ElevenLabs, Slack, n8n, and a Claude login for the headless runs.
- The Ad Library does not show spend or results. Days live is a proxy for "working", not proof.
- The Claude steps (breakdowns, synthesis, brief) are specified in `docs/market-proof-SKILL.md` and the prompts; they are not deterministic code, so a run's output varies.
- `watch.py` finds the Claude desktop app's bundled binary by path. That works on the author's Mac and will need changing elsewhere.
- The pass-2 build (`outro/pass2_build.py` in the source) was per-client glue and is not included.
- The n8n JSON files import, but you must set up credentials and ids yourself.
