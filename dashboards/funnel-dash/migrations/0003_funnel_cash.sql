-- Cash from buyers who don't trace to a sales deal (existing clients, referrals...).
-- Shown on the dashboard; the engine's cash ROAS uses cash_collected only.
ALTER TABLE daily_counts ADD COLUMN cash_other REAL;

-- Whop buyers and whether they trace to a deal in the funnel's sales pipeline.
-- Email is looked up once per buyer; `override` (1/0) is a person's call and wins over `traced`.
CREATE TABLE whop_buyers (
  user_id TEXT PRIMARY KEY,
  membership_id TEXT,
  email TEXT,
  name TEXT,
  first_paid_day TEXT NOT NULL,
  traced INTEGER,
  override INTEGER,
  checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
