# Attribution dashboard: design

**Goal:** for each booked call and each buyer, see every channel that touched them before they booked
(paid ad, organic social, search, AI search, email, referral, direct), with no paid attribution software.
It is a separate app that reads buyers from the funnel dashboard's database.

## Shape

```
visitor → marketing site (site Worker)
            ├─ sets a first-party cookie (vid, anonymous visitor id)
            ├─ logs a "touch" in the background ──► attribution-dash Worker ──► D1 "attribution"
            └─ passes the vid into the GHL forms and calendar
booking  → GHL ──► attribution-dash: bookings are pulled every 15 minutes, visitors linked to contacts
buyers   ◄── read-only from the funnel-dash D1 (whop_buyers) through the FUNNEL binding
dashboard → its own host behind Cloudflare Access
```

Collection lives in the site Worker, because it already sees every page. It sends each touch through a
service binding inside `ctx.waitUntil`, so the site never waits on logging and keeps working if logging fails.
`/ingest` is reachable only through that binding.

## Data

| Table | Holds | Personal data? |
|---|---|---|
| `touches` | vid, time, host and path, referrer domain, UTM fields, click ids, computed channel, device type, country, new-session flag | No |
| `identities` | vid to GHL contact id, how the link was made (`cid`, `click_id`, `confirm_time`), time | Contact id only |
| `bookings` | appointment, contact id, hashed email, calendar, status, GHL's own first and last attribution, latest pipeline stage | Email hash |
| `runs` | log of each scheduled job | No |

## Channel rules (code, not AI; first match wins, `src/channel.js`)

- **Meta paid:** utm_medium is paid and the source is fb or ig. `fbclid` alone only means Meta, because Meta adds it to organic clicks too.
- **Google paid:** `gclid`, `gbraid` or `wbraid`.
- **Organic social:** referrer is a social site, with no paid marker.
- **Organic search / AI search:** referrer is a search engine or an AI assistant.
- **Email:** read from utm_medium.
- **Referral:** any other referrer. **Direct:** everything else.

The touch log skips bots, prefetches and non-HTML responses. Team browsers opt out with a cookie.

## Linking a visitor to a person (`src/identity.js`)

1. **cid (exact).** After booking, GHL redirects to a confirmation page with `?cid={{contact.id}}`. The Worker joins the cookie to that contact.
2. **click_id (exact).** The same `fbclid` or `gclid` appears in GHL's landing URL and in our touches.
3. **confirm_time (probable).** Exactly one unlinked visitor hit a confirmation page from 2 minutes before to 15 minutes after the booking. Shown separately.

Bookings that cannot be linked fall back to GHL's own UTM record and are tagged "GHL only".

## Pages

- **Overview (`/`):** booked, showed and bought by channel, with three views: any touch (default), first touch, last touch.
- **People (`/people`):** each booking's visit timeline, link method, outcome and a GHL link.
- **Health (`/health`):** share of bookings linked, by method and by calendar; page views per day; recent job runs.

Bought = a `whop_buyers` row in the funnel database, matched on the sha256 of the email, paid on or after the booking day.

## Notes

- Cookies set by the server over HTTPS (Secure, SameSite=Lax, 400 days) last longer than JavaScript cookies in Safari, but do not follow people across devices.
- The touch log holds no personal data. Emails are hashed.
- Known gap: a link with only `utm_campaign` (no source or medium) is classed as direct.
