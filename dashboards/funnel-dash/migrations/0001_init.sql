-- Funnel dashboard store. Raw counts only; rates are computed by the engine.

CREATE TABLE funnels (
  id TEXT PRIMARY KEY,                 -- e.g. 'main'
  client TEXT NOT NULL,                -- the agency itself, or a client name
  name TEXT NOT NULL,
  airtable_client_id TEXT,             -- Client Hub record id
  meta_ad_account TEXT,                -- act_...
  config TEXT NOT NULL,                -- FunnelConfig JSON (funnel_type, traffic, costs, ...)
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One row per funnel, day and source. Each source fills only the columns it owns
-- (meta: spend/impressions/clicks; ghl: bookings/shows/closes; whop: cash...).
-- Window totals are SUM() across sources; a column that is NULL everywhere is "missing".
CREATE TABLE daily_counts (
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  day TEXT NOT NULL,                   -- YYYY-MM-DD
  source TEXT NOT NULL,                -- meta | ghl | whop | form | manual
  spend REAL, impressions INTEGER, unique_impressions INTEGER, unique_clicks INTEGER,
  app_starts INTEGER, app_completes INTEGER,
  bookings INTEGER, shows_1 INTEGER, call2_booked INTEGER, shows_2 INTEGER,
  registrants INTEGER, peak_live INTEGER, present_at_pitch INTEGER, pitch_bookings INTEGER,
  purchases INTEGER, ascensions INTEGER, conversations INTEGER, qualified_dms INTEGER,
  closes INTEGER, cash_collected REAL, refunds REAL,
  email_sends INTEGER, email_opens INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (funnel_id, day, source)
);

-- Per-rep numbers for GDPBC / CDPBC alongside close rate.
CREATE TABLE rep_daily (
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  day TEXT NOT NULL,
  rep TEXT NOT NULL,
  bookings INTEGER, shows INTEGER, closes INTEGER, cash_collected REAL,
  PRIMARY KEY (funnel_id, day, rep)
);

CREATE TABLE engine_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  run_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  window_start TEXT NOT NULL,
  window_end TEXT NOT NULL,
  verdict TEXT NOT NULL,
  bottleneck TEXT,
  output TEXT NOT NULL                 -- full EngineOutput JSON
);
CREATE INDEX engine_runs_funnel ON engine_runs(funnel_id, run_at);
