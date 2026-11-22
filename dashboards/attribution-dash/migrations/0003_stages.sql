-- Phase 3: call outcome from the GHL Sales pipeline, per booked contact (same rules as funnel-dash).
ALTER TABLE bookings ADD COLUMN stage TEXT;          -- Sales pipeline stage name, latest deal
ALTER TABLE bookings ADD COLUMN stage_checked_at INTEGER;
