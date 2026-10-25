# Hidden-market pipeline: finds hiring and buying signals before they reach job boards

Most senior roles are filled before they appear on a job board. This pipeline looks for the earlier signals: a founder posting "I need a chief of staff", a company hiring closers while no ops leader exists, a role listed only on a secondary board. It then finds the person who owns the problem and a verified way to reach them. Drew built it for his own search, and it works for any lead list: change the search phrases and the role types.

It has two parts. **Hidden Market** is a one-off run that produces a ranked target list. **Daily Leads** is a morning run that produces 3 to 5 researched leads. Both pull data through the treg CLI (a pay-per-call data API gateway) and both put a hard cost cap on every call.

## How it works

Hidden Market (`hidden-market/`):

1. `h1_discover.py` pulls raw signals: LinkedIn posts by founders and execs, Google Jobs (which catches career pages and boards), LinkedIn Jobs for the same titles, and direct-response companies hiring closers or setters.
2. A cheap triage pass removes obvious noise (see "Jev step" below). A person then picks targets by hand.
3. `h2_targets.py` resolves each pick to a company and domain, and enriches post authors.
4. `h3_contacts.py` checks whether the role is already on LinkedIn, finds the likely hiring manager by title rank, finds an email and verifies it.
5. `h4_fill.py` fills gaps with a free-text people search and re-runs email find and verify.
6. `h5_build.py` joins the enriched targets with a hand-written ranking (`plan.json`) and writes the ranked CSV.

Daily Leads (`daily-leads/`): `RUNBOOK.md` is the morning checklist. `d1_discover.py` (fresh hits, deduped against every earlier run, with a name blocklist), `d2_shortlist.py` (merge triage scores, drop noise, rank), `d3_research.py` (per-lead person, email, posts, podcasts, news and live Meta ads, written to one readable file each). Judgement steps, such as grading how strong a signal is, are done by Claude and a person, never by the scripts. The pipeline never writes the outreach message.

## Cost design

- Every treg call carries a per-call cap in the `X-Treg-Route-Max-Cost` header (for example `0.01` for a company lookup, `0.05` for the default). A call that would cost more is refused by the router.
- `daily-leads/scripts/lib.py` keeps a spend ledger per run folder and refuses further calls once the day's cap is reached. The default is **$5 per day** (`LEADS_CAP_USD`). A typical day costs about $1 to $2.
- First Hidden Market run: **24 ranked targets for about $0.57**. Daily discovery is about $0.30, and research is $0.05 to $0.10 per lead.
- The triage step uses Jev at about $0.04 per million tokens. On the first run it removed 207 of 718 raw hits and lost one lower-tier target. It was weak at ranking, so it is used as a drop filter only.

## Main files

- `hidden-market/h1_discover.py` to `h5_build.py`: the five steps above. Edit the phrase lists at the top of `h1` for your own search.
- `daily-leads/RUNBOOK.md`: the morning procedure, including how to grade a signal Strong, Medium or Weak and why Weak leads are dropped.
- `daily-leads/scripts/lib.py`: treg wrapper with the per-call cap and the daily ledger.
- `daily-leads/scripts/d1_discover.py`, `d2_shortlist.py`, `d3_research.py`: discover, shortlist, research.
- `demo/`: invented input for the offline demo, plus example input files for steps 2 to 4.
- `.env.example`: optional settings.

## Run the demo (offline, no keys, no treg)

The demo runs the ranking step on seven invented companies. All emails are `example.test`.

```
cd hidden-market
python3 h5_build.py ../demo/targets_final.json ../demo/plan.json --out /tmp/ranked_demo.csv
```

You should see this (it also writes `ranked_demo.csv` and `ranked_demo.json` next to `--out`):

```
 1 [A] Lumen Skincare         Remote COO & Integrator                      Also on LinkedIn         Morgan Lee
 2 [A] Northwind Fitness      Chief of Staff                               Not found on LinkedIn    Casey Morgan
 3 [B] Harbor Dental          Director of Operations (first ops hire)      Not found on LinkedIn    Riley Chen
 4 [B] Cedar & Pine Coaching  Head of Marketing Operations                 Not found on LinkedIn    Sam Quinn
 5 [C] Summit Roofing Co      Head of Growth Marketing                     Also on LinkedIn         Taylor Brooks
 6 [C] Juniper Home Goods     Director, Paid Growth Marketing              Not found on LinkedIn    Jamie Ortiz
 7 [D] Bluebird Pet Supply    (unposted) Ops / revenue leader: scaling hig Not posted (signal only) Avery Patel
7 rows; 5 with emails; 5 not on LinkedIn
```

The email count leaves out the bounced address for Juniper Home Goods and the missing one for Bluebird Pet Supply. The "not on LinkedIn" count is the point of the tool: roles that are not on the main board.

## Changes for the public copy

- The hand-picked target lists were hardcoded in `h2` to `h5`. They now load from JSON files (`targets_input.json`, `overrides.json`, `plan.json`) so no real companies or people ship. Examples are in `demo/`.
- `h5_build.py` takes file paths and `--out`, and prints the ranked table.
- The treg path is `TREG_BIN` (default `treg`) instead of a home-folder path.
- `d1_discover.py` reads its off-limits names from `blocklist.txt` instead of a private wiki.
- The runbook's sheet id and tracker name were replaced with placeholders.
- Left out: every CSV and JSON output, run folders, resumes, briefs, outreach drafts, target lists, named contacts, and `PROFILE.md` (the author's lanes, pay floor and proof points).

## Honest limits

- Steps 1 to 4 and all of Daily Leads need the treg CLI and paid calls. Only the ranking step runs offline.
- The ranking is hand-written on purpose. The scripts gather and verify; a person decides.
- `d2_shortlist.py` expects a Jev triage task with `target`, `post_kind` and `lead_kind` questions. That task encodes personal search criteria, so it is not shipped. See `../jev-decisions/` for the task format and write your own.
- Resolvers sometimes pick the wrong person or a sister company. `RUNBOOK.md` says to check the person before trusting a research file.
- Email "valid" means the verifier accepted it, not that the person will answer.
- The first run was a single day's snapshot. There is no measured reply rate in this repo.
