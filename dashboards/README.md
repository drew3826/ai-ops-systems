# dashboards

Two small Cloudflare Worker apps that I built for an ad agency's own funnel: a **funnel dashboard** that tells
you the single biggest bottleneck and what to fix, and an **attribution dashboard** that shows every channel
that touched a lead before they booked a call. Both store data in D1 (SQLite) and run on Workers.
This copy runs offline on invented data for "Meridian Growth Studio".

## The funnel engine (`funnel-dash/`)

For each funnel it does the same thing every time:

1. Compares each funnel stat (CPM, click to booking, show rate, close rate, cash per sale and so on) with its normal range.
2. Names the **single biggest bottleneck**: the stat furthest outside its range.
3. Gives the **fix** for that pattern, and says **when it counts as fixed** (the stat is back inside its range).
4. Refuses to guess when data is bad or thin. It says DATA_PROBLEM or INSUFFICIENT_DATA instead.

The rules are plain code in `src/engine/`. They are checked by 18 hand-worked tests: the expected answer was
worked out on paper from the spec's numbers first, then the test was written.

### The pages

| Page | What it is |
|---|---|
| `/` and `/f/<id>` | The one-fix page: money tiles, funnel vs normal range, the one fix, a what-if panel. |
| `/daily` | One row per day with benchmark colours, and a CSV download. |
| `/ads` | The ads control room. Each ad account is compared with **its own** last 30 days. There are no targets, so a small account and a large one are judged fairly. Alert cards for rejected ads, spend spikes, payment failures and tracking collapse. |
| `/fix` | The fix list: calls with no outcome, buyers to confirm, and so on. |

## Attribution (`attribution-dash/`)

For each booked call it shows the visits before the booking, grouped by channel. The overview has three views:

- **Any touch**: a booking counts once for every channel that touched it, so rows add up to more than the total.
- **First touch**: the channel of the first visit.
- **Last touch**: the channel of the last visit before booking.

Channel rules are code (`src/channel.js`), not AI. Design notes are in `attribution-dash/DESIGN.md`.

## Why D1 and SQL

The questions are joins over history: spend by day joined to bookings by call date joined to buyers by email,
compared with the same stat 30 days ago. A spreadsheet or key-value store makes each of those a script. In SQL they
are one query, and the history is already there. D1 is SQLite on Cloudflare, so there is no server to run and the
local demo uses the same engine as production. The schema is changed only through
**11 versioned migrations** in `funnel-dash/migrations/` (3 more in `attribution-dash/migrations/`), so any
database can be rebuilt from scratch, which is what the demo does.

## Run the demo

You need Node 22.6+ (the tests run TypeScript directly), Python 3 and `npm install` in each app. No Cloudflare login, no keys, no network calls
(wrangler runs with `--local`, and metrics are switched off).

```bash
cd funnel-dash && npm install && npm test && npm run demo
# open http://localhost:8799/      (Ctrl-C to stop)

cd ../attribution-dash && npm install && npm test && npm run demo
# open http://localhost:8798/      (Ctrl-C to stop)
```

`npm run demo` does three things: it builds a local D1 from the migrations, loads fake data made by `demo/gen_seed.py`
or `demo/gen_attr.py` (90 days, deterministic, all invented), then starts `wrangler dev --local`.
The generated SQL and the local database go in `demo/.out/` and `demo/.state/`, which are git-ignored.

What I saw when I ran it (HTTP status for each page):

```
funnel-dash         /  200   /daily 200   /ads 200   /ads/a/act_DEMO003 200   /ads/all 200   /fix 200   /f/main 200   /daily.csv 200   /health 200
attribution-dash    /  200   /?view=first 200   /?view=last 200   /?view=any 200   /people 200   /health 200
```

On the demo data the engine reports verdict DIAGNOSE with cash ROAS 2.29, and names click to booking as the bottleneck
("1.8% vs normal 3–5%, 1.63x off, the furthest of any stat"). The ads page lists six invented accounts, two with open alert cards.

Tests:

```
funnel-dash:        # tests 46   # pass 46   # fail 0
attribution-dash:   # tests 15   # pass 15   # fail 0
```

## What needs real keys

| Key | Used by | Without it |
|---|---|---|
| `META_TOKEN` | funnel pull, ads control room | The pull answers "META_TOKEN is not set" (HTTP 503) and makes no call. |
| `GHL_TOKEN`, `GHL_LOCATION_ID` | calls, shows, closes (funnel-dash); booking sync (attribution-dash) | funnel-dash answers "not set". attribution-dash logs a skipped run. |
| `WHOP_API_KEY` | cash | The pull answers "not set". |
| `AIRTABLE_TOKEN`, `AIRTABLE_BASE` | existing-client lookup for repeat buyers | Only used inside the Whop pull. |
| `SLACK_BOT_TOKEN` | urgent ad alerts | Cards show on `/ads` only. |
| `INGEST_TOKEN` | push endpoints | Those endpoints refuse every request. |

The demo config has no cron, so nothing runs on a schedule. The pull buttons in the UI return the "not set" message.

## Changes for the public copy

- **Finance page removed.** The owners-only `/finance` page, its routes, nav link, the QuickBooks importer and the tables
  behind it (`fin_pl`, `fin_balance`, `fin_settings`) are gone. The funnel model used QuickBooks overhead and per-sale
  cost when they were loaded. It now uses the funnel's configured `fixed_costs`, `team_costs` and `commission_per_sale`.
  Migration 0005 keeps only the `whop_buyers.bucket` column and is renamed `0005_buyer_bucket.sql`.
- `FINANCE_EMAILS` became `ADMIN_EMAILS`. It now only gates the admin buttons on `/ads`.
- Removed: `research/`, `cleanup/`, `diagnostic/`, and the real-account sections of the old README and RUNBOOK (both rewritten).
- Names, hosts, account ids, Cloudflare ids, Access tags and the baked-in ad account list are replaced by placeholders.
  The funnel id `sc-main` is now `main`. `wrangler.jsonc` has placeholder ids. `wrangler.demo.jsonc` is the offline config.
- **No-key guards added** (not in the original): pulls and the cron return early when a key is missing, and `/api/ingest` and
  `/api/pull` refuse every request if `INGEST_TOKEN` is unset (the original would have accepted `Bearer undefined`).
  New tests: `funnel-dash/test/nokeys.test.ts`, `attribution-dash/test/nokeys.test.js`.
- Attribution: the own-site check in `channel.js` now matches `example.com`; a `/20-ads/booked` confirmation path became `/thank-you`.
- Tests: example email addresses are built on invented `.example.test` domains.
- `attribution-dash/package.json` gained a `wrangler` dev dependency, and `package-lock.json`, so the demo runs.

## Honest limits

- No deploy was done from this copy. The deploy steps are in `funnel-dash/RUNBOOK.md`.
- The Meta, GHL and Whop code was run against live accounts while I built it. Here it is only unit-tested on parsing and counting. There are no recorded API fixtures.
- Not every booking can be linked exactly. Some calendars give no contact id, so those fall back to a click id or a timing guess, and are labelled that way.
- The demo data is random, so the numbers show how the pages look. They are not a result.

## Files

- `funnel-dash/`: Worker, engine, sources, ads control room, 11 migrations, tests, RUNBOOK.
- `attribution-dash/`: Worker, channel rules, identity linking, 3 migrations, tests, DESIGN.md.
- `demo/`: `gen_seed.py`, `gen_attr.py` (fake data) and `funnel.sh`, `attribution.sh` (the demo runners).
