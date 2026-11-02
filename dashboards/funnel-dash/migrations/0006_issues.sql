-- Things a person can fix at the source (a call with no outcome, a buyer not marked Closed).
-- Each pull replaces its own source's rows, so a fixed item drops off on the next pull.
CREATE TABLE issues (
  funnel_id TEXT NOT NULL,
  source TEXT NOT NULL,         -- ghl | whop
  kind TEXT NOT NULL,           -- call_needs_outcome | booked_no_deal | buyer_not_closed
  ref TEXT NOT NULL,            -- GHL contact id or Whop user id
  label TEXT,                   -- person or appointment
  detail TEXT,
  day TEXT,                     -- call date or first payment date
  link TEXT,                    -- where to fix it
  PRIMARY KEY (funnel_id, kind, ref)
);
