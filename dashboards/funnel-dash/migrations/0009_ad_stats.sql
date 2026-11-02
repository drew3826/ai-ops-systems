-- Per-ad numbers for every account (client pages). One row per ad per period (7d, 30d).
-- Refreshed a few accounts at a time by the 30-minute job, so each account is at most a day old,
-- or on demand with the "Refresh" button on the client page.
CREATE TABLE ad_stats (
  ad_id TEXT NOT NULL,
  period TEXT NOT NULL,           -- 7d | 30d
  account_id TEXT NOT NULL,
  ad_name TEXT,
  adset_name TEXT,
  campaign_name TEXT,
  spend REAL NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  reach INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,    -- link clicks
  actions TEXT,                   -- JSON, result-type actions only
  video_3s INTEGER NOT NULL DEFAULT 0,  -- 3-second video views (hook rate = / impressions)
  thruplay INTEGER NOT NULL DEFAULT 0,  -- ThruPlays (hold rate = / 3-second views)
  synced_at TEXT,
  PRIMARY KEY (ad_id, period)
);
CREATE INDEX ad_stats_account ON ad_stats (account_id, period);

ALTER TABLE ad_accounts ADD COLUMN ads_synced_at TEXT;
