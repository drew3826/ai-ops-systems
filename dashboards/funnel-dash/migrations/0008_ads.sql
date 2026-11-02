-- Ads Control Room (phase 1): every Meta ad account, daily numbers,
-- ads with their review status, and alert cards. Plan: research/ads-control-room-plan.html.

CREATE TABLE ad_accounts (
  id TEXT PRIMARY KEY,            -- act_...
  name TEXT,
  business TEXT,
  timezone TEXT,
  status INTEGER,                 -- Meta account_status: 1 active, 2 disabled, 3 unsettled, 9 grace period, ...
  disable_reason INTEGER,
  managed INTEGER NOT NULL DEFAULT 0,   -- 1 = we run it: alerts + approve buttons. 0 = watch-only.
  owner TEXT,                     -- Slack user id that gets urgent DMs
  result_action TEXT,             -- purchase | lead | complete_registration | custom | schedule | app_install; NULL = auto
  result_label TEXT,              -- how the table names the result
  lead_gen INTEGER NOT NULL DEFAULT 0,  -- cost alerts use 1.5x instead of 2x (phase 2)
  monthly_budget REAL,
  spend_cap REAL,                 -- dollars; NULL = no cap
  amount_spent REAL,              -- lifetime dollars, for the cap check
  today_spend REAL,               -- spend so far today, account timezone
  today_day TEXT,                 -- which day today_spend belongs to
  synced_at TEXT
);

CREATE TABLE ad_daily (
  account_id TEXT NOT NULL,
  day TEXT NOT NULL,              -- account timezone
  spend REAL NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,    -- link clicks
  actions TEXT,                   -- JSON {action_type: count}, result-type actions only
  PRIMARY KEY (account_id, day)
);

CREATE TABLE ad_ads (
  ad_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT,
  effective_status TEXT,
  review TEXT,                    -- rejection reason text, when Meta gives one
  spend_7d REAL NOT NULL DEFAULT 0,
  synced_at TEXT
);
CREATE INDEX ad_ads_account ON ad_ads (account_id);

CREATE TABLE ad_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,              -- account:rule[:ref]; one live card per key
  account_id TEXT NOT NULL,
  rule TEXT NOT NULL,
  severity TEXT NOT NULL,         -- urgent | today | digest
  title TEXT NOT NULL,
  detail TEXT,
  action TEXT,
  status TEXT NOT NULL DEFAULT 'open',  -- open | snoozed | fixed | closed (cleared by itself)
  opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT,
  closed_at TEXT,
  snooze_until TEXT,
  closed_by TEXT
);
CREATE INDEX ad_alerts_key ON ad_alerts (key, status);

CREATE TABLE ad_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,             -- status | daily | ads
  run_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ok INTEGER NOT NULL,
  calls INTEGER,
  note TEXT
);

-- Accounts arrive watch-only; an admin flips the ones to be actively managed from the /ads page.

