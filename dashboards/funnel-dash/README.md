# funnel-dash

A funnel dashboard with a rule-based bottleneck engine, built on a Cloudflare Worker and D1 (SQLite).
It pulls daily counts from Meta, GoHighLevel (GHL) and Whop, compares each funnel stat with its normal
range, and names the one thing to fix. Frameworks follow Jeremy Haynes' funnel material.

The main README for the whole folder is `../README.md`. This file covers the app itself.

## How the engine decides

Rates are never stored. Each source writes raw daily counts, and every page view recalculates from them.

1. **Data check.** Missing or impossible counts stop the run with DATA_PROBLEM, so bad numbers can't say "scale".
2. **Thin data.** Under 28 days, 300 clicks or 20 bookings, the verdict is INSUFFICIENT_DATA.
3. **Money check.** Cash ROAS, its trend and spend trend decide between SCALE (it works, keep going) and DIAGNOSE (find the bottleneck).
4. **Economics test.** The funnel is re-run with every rate at normal. If cash per sale is below the cost to acquire a customer at normal rates, the problem is the deal structure. If profit after fixed and team cost is zero or less, the problem is the offer.
5. **Deviation.** Each ranked stat is compared with its normal range (bottom of the range for rates, top for costs). The furthest one is the bottleneck.
6. **One pattern.** The bottleneck maps to one named pattern, one fix, and the sign that it counts as fixed.

Calls made where the spec was open are listed in `src/engine/ranges.ts` and in the section below.
Composite stats (cost per call, cost per registrant, cash per sale) are shown but not ranked, because they are products of ranked rates and ranking them would double-count.

### Hand-worked tests

`test/engine.test.ts` holds 18 tests where the expected answer was worked out by hand from the spec's numbers
(for example, a funnel with a $158 CPM against a $80 normal must name CPM, not show rate).
They are the check that the engine and the spec agree.

## Pages

| Page | What it shows |
|---|---|
| `/` | All funnels, each with its verdict and cash ROAS. |
| `/f/<id>` | One funnel: money tiles, by-month table, **the one fix**, funnel vs normal, model and target planner, a what-if panel (sliders for spend, CPM, CTR, booking rate, show rate, close rate, cash per sale, team cost), weekly report draft, data health. |
| `/daily` | One row per day with benchmark colours, range chips and a CSV download (`/daily.csv`). |
| `/ads` | The ads control room: alert cards plus every Meta ad account. Each account is compared with **its own** last 30 days, never a target. Pages per account at `/ads/a/<act_id>`, all ads at `/ads/all`. |
| `/fix` | The fix list: calls with no outcome, buyers not marked closed, new buyers to confirm, booked calls with no deal. |

Date ranges: all time, last month, month before, this month, last 30 or 90 days, or a custom range.
Comparisons are against the previous period of the same length. Team and fixed costs are stored per 30 days and scaled to the range.

Closer capacity is counted too: booked calls divided by call slots. Above 90% it raises an alert.

## Ads control room rules

`src/ads/rules.ts` is a pure module, tested in `test/ads.test.ts`. Urgent rules: account disabled, payment failed,
spend cap under 3 days left, no spend past noon, spend over 2x the 7-day average, top ad rejected, tracking collapse
(results under half the prior week at normal spend). The baseline is each account's own 30 days ending 4 days ago.
Urgent cards go to Slack in daytime hours only, when a bot token is set. With no token the cards just show on `/ads`.

## Tables

`migrations/` has 11 versioned files:

| File | Adds |
|---|---|
| 0001_init | funnels, daily_counts (one row per day per source), engine_runs, ingest_runs |
| 0002_sources | per-source columns and run log fields |
| 0003–0004 | funnel cash, repeat cash and other cash buckets |
| 0005_buyer_bucket | which bucket each Whop buyer landed in |
| 0006_issues | the fix list |
| 0007_buyer_reason | why each buyer was counted as new or repeat |
| 0008–0010 | ads control room: accounts, daily numbers, per-ad stats, alerts, run log, history |
| 0011_daily_sheet | bookings made and link clicks for `/daily` |

Counting rules (as defined for the original funnel; edit `src/sources/ghl.ts` and `src/sources/whop.ts` for another business):

- **Booked** = non-cancelled calls on the named sales calendars, one per person, by call date.
- **Showed** = the person's deal is past the booked stage and not No Show, Cancelled or Reschedule.
- **Closed** = a deal in a closed stage.
- **Whop cash** = a buyer's payments in their first 30 days, net of refunds, by payment date. Later payments are repeat cash.
- **Cash buckets**: `cash_collected` is new business, `cash_repeat` is existing clients, `cash_other` is a payment a person marked "not a funnel sale".

## Run it

```bash
npm install
npm test          # 46 tests, no network
npm run demo      # fake data, local D1, http://localhost:8799/
```

`npm run demo` runs `../demo/funnel.sh`. See `../README.md` for the steps and what you should see.

## What needs real keys

Set these as Worker secrets (`wrangler secret put NAME`), never in the repo. See `.env.example`.

| Key | Used for |
|---|---|
| `INGEST_TOKEN` | Bearer token for the push endpoints (`/api/ingest/<source>`, `/api/pull/<source>`). With none set, those endpoints refuse every request. |
| `META_TOKEN` | Meta Marketing API: funnel spend and the ads control room. |
| `GHL_TOKEN`, `GHL_LOCATION_ID` | GHL calendars and the Sales pipeline. |
| `WHOP_API_KEY` | Whop payments. |
| `AIRTABLE_TOKEN`, `AIRTABLE_BASE` | Existing-client lookup for repeat buyers. |
| `SLACK_BOT_TOKEN` | Optional. Urgent ad alerts. |

Without a key, the matching pull answers "not set" and calls nothing. See "Changes for the public copy" in `../README.md`.

## Not done

- No automated deploy script. Steps are in `RUNBOOK.md`.
- The Meta, GHL and Whop pulls were run against live accounts during the build, but have only unit tests here (parsing and counting), not recorded API fixtures.
- Phases for client onboarding forms, per-rep stats and weekly client reports to Slack were planned and not built.
