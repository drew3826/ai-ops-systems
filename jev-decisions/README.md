# Jev decisions: a cheap model for repeated yes/no, pick-one and score calls

Jev is TypeSafe's hosted decision model. You give it a piece of text or JSON and a typed question. It returns calibrated probabilities. It never writes text. It costs about $0.04 per million input tokens (output is free), and a call takes roughly 100 to 400 ms.

This folder is the wrapper layer Drew wrote around it: an API client, a task format, a calibration tool that measures each task against labelled past work, and four small scripts that use it. It exists because many agency steps are the same small judgement repeated hundreds of times (keep or drop this scraped post, is this take a restart, does this sentence make a claim). Paying a large model to read every item is slow and costly.

## The pattern

1. A free regex or code filter removes what code can decide exactly.
2. One Jev call per item asks every question about it at once.
3. Act on the answer only above a confidence threshold that was tested on labelled data.
4. Send unsure items to Claude or a human. Claims always go to a human.
5. Log every call (state hash, preview, answers, token usage) to `logs/YYYY-MM.jsonl`.

Thresholds live in the task file, not in the calling code. A task is not trusted until `calibrate.py` has measured it on past work where the right answer is known.

## Main files

- `jev.py`: stdlib-only client with retry and backoff, task loader, threshold logic (`act`/`review`, `yes`/`no`/`review`), parallel runner, per-call log.
- `calibrate.py`: runs a task on a labelled set twice (as written, and with options shuffled to catch first-option bias). Prints accuracy and a coverage-vs-accuracy table per threshold. `--replay` does the same from stored predictions with no API call.
- `take_plan.py`: first-pass take selection for a raw talking-head transcript (keeper, superseded, restart, aside), plus filler-word screening.
- `claim_check.py`: flags every sentence of an ad script that makes an income, health, guarantee, viewer-attribute or price claim. Flags go to a person.
- `kw_triage.py`: sorts a keyword list by intent and marks negatives for search ads.
- `filter_items.py`: keep / review / drop for any scraped list.
- `tasks/*.json`: 29 task definitions (questions, options, thresholds, and a `calibration` note with the measured result).
- `calib/*.md`: calibration reports (tables only; the "examples it got wrong" blocks were removed because they quoted real text).
- `demo/take_segment_replay.jsonl`: stored predictions for the offline demo.

## Measured accuracy per task

All numbers come from each task's `calibration` field. "Decided alone" means the share of items where confidence cleared the threshold. The rest go to Claude or a person.

| Task | What it decides | Measured | Status |
|---|---|---|---|
| `take_segment` | Keep, superseded, restart or aside, per transcript segment | 95% overall, 99% at confidence >= 0.7 (81% of segments). Restart vs superseded often swapped; both are cuts | Adopted |
| `filler_cut` | Is a regex-found filler word worth cutting, in context | 96% at yes >= 0.7 / no <= 0.3 (from the take_plan calibration) | Adopted |
| `note_route` | Route a client note to the right agent tier | route 69% overall, 92% at >= 0.9 (30% of notes). Claims flag 96%, asks_for_change 95%, needs_new_graphics 73% (advisory) | Adopted for confident items |
| `qa_route` | Route a failed pipeline gate to a fixer | Not calibrated | Advisory line only |
| `buying_signals` | Is this scraped post a real buyer, which segment | Dropping at keep <= 0.15 cut 35% of 406 items and lost 1 of 58 keeps. post_type 78% (89% at >= 0.9), segment 74% (97% at >= 0.9). Never auto-keeps | Drop filter only |
| `claim_screen` | Claim, price or stat per sentence | income 89%, health 96%, guarantee 98%, viewer attribute 95%, price/offer 78%. Flag rule (any >= 0.2) caught 87 of 92 must-check lines (95%); misses are soft implied claims | Safety net, a person decides |
| `hook_code` | Hook type of an ad's first line, advertiser vertical | hook 62% overall (82% at >= 0.9, 39% of ads); vertical DTC vs non-DTC 97%, 5-way 79%. One human coder as ground truth | Second coder only |
| `kw_intent` | Search intent and negative-keyword call | intent 82% overall; 98% at >= 0.8 on 60% of keywords. Negative question 100% right but only 28% decided, so negatives are derived from intent. Target of 95% with <= 30% review was not met (40% review) | Adopted, with caveats below |
| `serp_domain` | Who owns a domain in search results | 76% overall, 91% at >= 0.8 (54% decided alone) | Known-domain lookup first, rest to Claude |
| `serp_result` | Page type of one search result | page_type 84% overall, 86% at >= 0.6. `intent_fit` scored 63% and was removed | Adopted for page_type |
| `lp_vertical` | Vertical, page type, action of a landing page | vertical 97% (100% at >= 0.8, 93% coverage), page_type 100% | Adopted |
| `lp_checks_*` (6 tasks) | 10 to 20 yes/no landing-page checks per page | pooled 80% at 0.5; 89% right on 67% of answers at 0.75/0.25. Weak checks 65 to 75% (one_primary_action, headline_generic, brochure_not_sales, speaks_one_avatar, logos_or_numbers) route to a reviewer | Strong checks adopted, weak ones routed |
| `slop_structural` | Does a passage show an AI-writing pattern | 90 passages: contrast 100% on 97% decided, drumbeat 100% on 98%, scripted_reveal 98% on 95%, puffery 100% on 93%, generic_claim 100% on 71% | Advisory lint |
| `burst_stance` | Stance in a comment about sending several short texts | 73% overall; 93% at >= 0.9 on 50% | Unsure items to Claude |
| `reaction_stance` | Stance in a comment about reaction-only replies | 77% overall; 95% at >= 0.6 on 67% | Unsure items to Claude |
| `scrape_filter` | Generic relevance, keep rule, spam | Not calibrated; thresholds deliberately cautious. A 134-post test dropped about half and lost 1 of 14 buyers | Cautious drop filter |
| `ad_library_tag`, `company_match`, `contact_pick`, `lp_congruence`, `lp_titan_pick` | Tagging and matching helpers | Not calibrated | Fallback to the old behaviour when unsure |
| `broll_beat` | Cut away to B-roll or stay on the speaker | **54%** (68% at >= 0.6 on 43% of beats); proof vs illustrative 69% | **Not adopted.** A pacing and taste call |
| `broll_match` | Pick the best B-roll clip for a line | **41%** exact clip (71% at >= 0.9 on 30%); right clip in top 3: 69%. Clip descriptions were thin | **Not adopted** |
| `qualified_call` | Does a sales call meet the qualified rule | Mislabelled about 15 of 85 calls (read "Not mentioned" as "not spending") | **Not adopted.** Needs a labelled set and reworded options |

Withheld from this copy: three triage tasks for a personal job and lead search (`job_triage`, `lead_triage`, `revops_triage`) and one content-triage task (`cp_triage`, not calibrated). The three search tasks describe the author's own search criteria. Measured for `job_triage`: dropping at target <= 0.2 cut 29% of 718 hits and lost 1 C-tier target, but it ranked poorly (top 100 held 11 of 25 targets), so it was a drop filter only.

### Honest caveats from the task files

- `kw_intent` thresholds were tuned on the same 283-keyword set they were measured on (small overfit risk), and the labels come from one labeller.
- `lp_checks_*` labels came from two blind Sonnet labellers reading page text, not from a human expert. Per-vertical samples are small. Relabel with real paid pages and spot-checks before trusting the weak checks.
- `slop_structural` positives are the pattern repo's own examples, so recall on real-world copy is untested.
- `hook_code` is measured against a single human coder.
- `claim_screen` is a safety net. Soft implied claims slip through.
- `buying_signals` was measured on one run (406 items).

## Run the demo (offline, no key, no API call)

```
python calibrate.py --replay demo/take_segment_replay.jsonl
python jev.py tasks
```

`demo/take_segment_replay.jsonl` is real: stored predictions and labels from the 2026-10-21 calibration run of `take_segment` on 219 segments. Segment text and ad ids were removed. It recomputes accuracy and the coverage-vs-accuracy table from those predictions.

Output (excerpt):

```
[Stored predictions from a real run; segment text and ad ids removed, only labels, predictions and confidence kept.]

# Calibration: take_segment (replay of stored predictions)

219 labelled items · model jev-1.13.0

## status (choice)

Accuracy with no threshold: **89%** of 219

| min confidence | decided alone | accuracy of those |
|---|---|---|
| 0.0 | 219/219 (100%) | 89% |
| 0.5 | 201/219 (92%) | 92% |
| 0.7 | 177/219 (81%) | 97% |
| 0.8 | 163/219 (74%) | 98% |
| 0.9 | 130/219 (59%) | 99% |
| 0.95 | 112/219 (51%) | 100% |
```

Read it as: if you act only when confidence is at least 0.7, Jev decides 81% of segments alone and is right 97% of the time on those. The other 19% go to a person or a larger model. (The task file's threshold note says 99% at >= 0.7 for keep-vs-cut, which merges the two cut classes.)

## Run it live

```
export TYPESAFE_API_KEY=...        # see .env.example
python jev.py run note_route --state "Move the logo up a bit"
python calibrate.py take_segment labelled.jsonl
```

Live use needs a TypeSafe key and your own labelled set (`{"id","state","labels":{qid: answer}}` per line). Labelled sets are not included.

## Changes for the public copy

- The client no longer reads a key from a local `.env` file. It uses the `TYPESAFE_API_KEY` environment variable only.
- `calibrate.py` gained `--replay` so the report can be recomputed offline.
- Task files and reports were scrubbed: the agency is "Meridian Growth Studio", its client in examples is "Northwind Fitness", a client page name in one note became "a client page".
- Calibration reports keep the tables and mistake counts. The "examples it got wrong" blocks, raw `.jsonl` run files, and every labelled set were left out.
- Four tasks were withheld (see above).

## Limits

- Jev needs a paid TypeSafe account. Nothing here runs live without one.
- The pinned model is `jev-1.13.0`. Thresholds were tuned against that version and need re-checking if it changes.
- Jev leans toward the first listed option, so calibrate with shuffled order.
- Scraped text can contain injected instructions. Let scraped state drive only low-risk decisions.
- Only `take_segment` has a replay file in this copy.
