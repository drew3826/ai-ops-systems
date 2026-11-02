# Funnel dashboard runbook

How numbers get into the dashboard, where each piece lives, and what to do when something looks off.
(Public copy: hosts, accounts and names are placeholders.)

```
Meta ad account ─┐
GHL Sales pipeline ─┼──► Worker "funnel-dash" ──► D1 database "funnel-dash" ──► pages
Whop payments ─────┘
```

Nothing on a page is typed in by hand. Every page view recalculates from the stored daily counts, so a fixed
source fixes the page on the next pull (the morning cron, or **Refresh now**). Pulls re-read the last 45 days and
never delete stored days when a source returns nothing.

## Where things live

| Thing | Where |
|---|---|
| Login | Cloudflare Zero Trust, Access application in front of the host. The Worker checks the Access token (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`). |
| Admin-only actions on `/ads` | Emails in the `ADMIN_EMAILS` var. |
| Code | Worker in `src/`, engine in `src/engine/`, sources in `src/sources/`, ads control room in `src/ads/`. |
| Database | D1 `funnel-dash`. Main tables: `daily_counts` (one row per day per source), `whop_buyers`, `ingest_runs` (log of every pull), `funnels` (settings per funnel), `issues`, `ad_*`. |
| Keys | Encrypted Worker secrets (see `.env.example`). |

## Each source

| Source | Gives | When | Breaks if |
|---|---|---|---|
| Meta (`src/sources/meta.ts`) | spend, impressions, reach, unique link clicks | daily, last 45 days | the system-user token is revoked or the ad account is unassigned |
| GHL (`src/sources/ghl.ts`) | booked calls, shows, closes | daily, last 45 days | the token is deleted, a calendar or pipeline stage is **renamed** (names are matched exactly), or deals are not moved after calls |
| Whop (`src/sources/whop.ts`) | cash | daily, last 45 days | the API key is revoked |
| Airtable (`src/sources/airtable.ts`) | which Whop buyers are existing clients | with each Whop pull | the token loses access to the client base |

Settings that change the math live in the `funnels` row (`config`): funnel type, closer call slots per 30 days, fixed and team costs.

## When a number looks off

Every page opens with a status bar. A green dot and time next to a source means it pulled fine. Red means it failed or is over a day old: press **Refresh now**, and if it stays red a key probably needs replacing. Amber links open the fix list (`/fix`).

### The fix list

| Section | Meaning | Usually fixed by | Skews until fixed |
|---|---|---|---|
| Calls that need an outcome | call date passed, deal still at the booked stage | the closer | show and close rate read low |
| Buyers not marked Closed | paid in Whop, but no closed deal under that email or name | the closer or account owner | close rate low, cash per sale high |
| New buyers to confirm | each first-time buyer, how it was counted and why. Click **New client** or **Repeat client**; it is remembered | account owner, weekly | a past client counted as new inflates cash ROAS |
| Booked calls with no deal | booked a sales call, no deal in the pipeline | account owner | that call can't count as showed |

### Still wrong

1. Compare the source for the same dates (Meta Ads Manager, the GHL pipeline, Whop payments).
2. Check the counting rules in `README.md`. Most surprises are a renamed calendar or stage, or money paid outside Whop.

## How repeat buyers are caught

A buyer is **repeat** (not counted in cash ROAS) if any of these is true, checked in order. Otherwise they are **new**:

1. The client table links their Whop account to a client who ordered 2+ weeks earlier.
2. Someone at the same company email domain bought earlier.
3. Their company domain belongs to a client from 2+ weeks earlier.
4. Same full name as an earlier buyer (new account, same person).
5. Their GHL deal was already closed more than 30 days before this payment.
6. Any payment more than 30 days after their own first payment.

A confirmed answer from a person always wins over the automatic match. The code is `classifyBuyer` and `explainBuyer` in `src/sources/whop.ts`, with tests in `test/whop.test.ts`.

## Deploy

```bash
npx wrangler d1 create funnel-dash                      # put the id in wrangler.jsonc
npx wrangler d1 migrations apply funnel-dash --remote
npx wrangler secret put INGEST_TOKEN                    # and the other keys in .env.example
npx wrangler deploy
```
Then add the host to a Cloudflare Access application.
