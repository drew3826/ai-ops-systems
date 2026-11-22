-- One row per HTML page view on the marketing site, logged by the site Worker.
-- No personal data: anonymous visitor id, page, referrer host, whitelisted campaign params only.
CREATE TABLE touches (
  id            INTEGER PRIMARY KEY,
  vid           TEXT NOT NULL,          -- sc_vid cookie (random UUID)
  ts            INTEGER NOT NULL,       -- unix ms
  env           TEXT NOT NULL,          -- live | preview
  host          TEXT,
  path          TEXT,
  served_by     TEXT,                   -- cf (Cloudflare page) | ghl (funnel passthrough)
  status        INTEGER,
  referrer_host TEXT,
  utm_source    TEXT,
  utm_medium    TEXT,
  utm_campaign  TEXT,
  utm_content   TEXT,
  utm_term      TEXT,
  utm_id        TEXT,
  gclid         TEXT,
  gbraid        TEXT,
  wbraid        TEXT,
  fbclid        TEXT,
  ttclid        TEXT,
  msclkid       TEXT,
  li_fat_id     TEXT,
  channel       TEXT NOT NULL,          -- see src/channel.js
  channel_source TEXT,                  -- google | meta | instagram | ... (detail)
  new_visitor   INTEGER NOT NULL DEFAULT 0,
  new_session   INTEGER NOT NULL DEFAULT 0,
  device        TEXT,                   -- mobile | tablet | desktop
  country       TEXT
);
CREATE INDEX touches_vid_ts ON touches (vid, ts);
CREATE INDEX touches_ts ON touches (ts);
CREATE INDEX touches_channel_ts ON touches (channel, ts);
