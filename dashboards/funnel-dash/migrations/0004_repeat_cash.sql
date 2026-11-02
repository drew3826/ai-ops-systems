-- Cash from clients who already bought before (renewals + repeat orders). Shown with a blended
-- ROAS; cash ROAS stays new funnel cash only. cash_other now means "unexplained".
ALTER TABLE daily_counts ADD COLUMN cash_repeat REAL;
