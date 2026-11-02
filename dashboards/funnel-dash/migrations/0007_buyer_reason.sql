-- Why a Whop buyer was counted as new or repeat, shown when someone confirms it.
ALTER TABLE whop_buyers ADD COLUMN reason TEXT;
