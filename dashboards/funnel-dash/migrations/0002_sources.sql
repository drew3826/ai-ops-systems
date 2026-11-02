-- Per-funnel source settings (JSON, e.g. {"ghl": {calendars, pipeline, ...}}) and a log of every pull.
ALTER TABLE funnels ADD COLUMN sources TEXT NOT NULL DEFAULT '{}';

CREATE TABLE ingest_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  source TEXT NOT NULL,
  run_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  window_start TEXT NOT NULL,
  window_end TEXT NOT NULL,
  rows INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  warnings TEXT                -- JSON, or the error message when ok = 0
);
