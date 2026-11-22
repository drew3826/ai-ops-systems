-- Phase 2: link anonymous visitors to GHL contacts and record bookings.

-- GHL contact id from the booking confirmation redirect (?cid={{contact.id}}). An id, not personal data.
ALTER TABLE touches ADD COLUMN cid TEXT;
CREATE INDEX touches_cid ON touches (cid) WHERE cid IS NOT NULL;
CREATE INDEX touches_fbclid ON touches (fbclid) WHERE fbclid IS NOT NULL;
CREATE INDEX touches_gclid ON touches (gclid) WHERE gclid IS NOT NULL;

-- One row per GHL appointment created since tracking started (all calendars; the dashboard filters).
CREATE TABLE bookings (
  appt_id      TEXT PRIMARY KEY,
  contact_id   TEXT NOT NULL,
  calendar     TEXT NOT NULL,
  booked_at    INTEGER NOT NULL,   -- unix ms (GHL dateAdded)
  start_at     INTEGER,            -- call time
  status       TEXT,               -- confirmed | cancelled | showed | noshow ...
  email_hash   TEXT,               -- sha256(lowercase email), for joining buyers later
  ghl_first    TEXT,               -- JSON: GHL attributionSource (source/medium/campaign/content/referrer/path only)
  ghl_last     TEXT,               -- JSON: GHL lastAttributionSource (same fields)
  click_ids    TEXT,               -- JSON array of fbclid/gclid/gbraid/wbraid values from GHL's landing URLs
  updated_at   INTEGER NOT NULL
);
CREATE INDEX bookings_contact ON bookings (contact_id);
CREATE INDEX bookings_booked ON bookings (booked_at);

-- Visitor ↔ contact links. method: cid (confirmation page) | click_id (same ad click id) | confirm_time (probable).
CREATE TABLE identities (
  vid        TEXT NOT NULL,
  contact_id TEXT NOT NULL,
  method     TEXT NOT NULL,
  linked_at  INTEGER NOT NULL,
  PRIMARY KEY (vid, contact_id)
);
CREATE INDEX identities_contact ON identities (contact_id);

CREATE TABLE runs (
  id       INTEGER PRIMARY KEY,
  ts       INTEGER NOT NULL,
  ok       INTEGER NOT NULL,
  summary  TEXT
);
