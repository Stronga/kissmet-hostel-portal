PRAGMA foreign_keys = ON;

-- D13. Date expiry does not free the bed.
-- expired_at records that the contractual end date has passed.
-- departure_confirmed_at is set only when staff confirm departure, which is what ends the allocation.

ALTER TABLE system_settings ADD COLUMN allocation_notice_days INTEGER NOT NULL DEFAULT 14
  CHECK (allocation_notice_days BETWEEN 0 AND 90);

ALTER TABLE allocations ADD COLUMN expired_at TEXT;
ALTER TABLE allocations ADD COLUMN departure_confirmed_at TEXT;

ALTER TABLE resident_internet_accounts ADD COLUMN revocation_requested_at TEXT;
