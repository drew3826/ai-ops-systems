-- Daily sheet (Drew's template, 2026-11-23): calls counted on the day they were BOOKED (GHL dateAdded,
-- US Central), next to that day's spend; `bookings` stays by call date for show/close rates.
-- link_clicks = Meta inline link clicks (non-unique), for "Link CTR" = link clicks / impressions.
ALTER TABLE daily_counts ADD COLUMN bookings_made INTEGER;
ALTER TABLE daily_counts ADD COLUMN link_clicks INTEGER;
