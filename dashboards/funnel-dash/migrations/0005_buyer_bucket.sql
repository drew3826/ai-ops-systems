-- Which bucket each Whop buyer landed in (funnel | repeat | other), for sales counts.
ALTER TABLE whop_buyers ADD COLUMN bucket TEXT;
