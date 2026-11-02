-- Date picker: ~13 months of daily numbers per account, backfilled one account per 30-minute run.
ALTER TABLE ad_accounts ADD COLUMN backfilled_at TEXT;
