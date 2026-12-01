PRAGMA foreign_keys = OFF;

-- Phase 5. Announcements can target a portal stage. Existing rows keep their audience.
CREATE TABLE announcements__new (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'applicants', 'approved_applicants', 'residents', 'staff')),
  severity TEXT NOT NULL DEFAULT 'normal' CHECK (severity IN ('normal', 'important', 'high_alert')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'expired', 'archived')),
  published_by_staff_id INTEGER,
  published_at TEXT,
  starts_at TEXT,
  expires_at TEXT,
  created_by_staff_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (published_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL
);

INSERT INTO announcements__new (
  id, title, body, audience, severity, status, published_by_staff_id, published_at,
  starts_at, expires_at, created_by_staff_id, created_at, updated_at
)
SELECT
  id, title, body, audience, COALESCE(severity, 'normal'), status, published_by_staff_id, published_at,
  starts_at, expires_at, created_by_staff_id, created_at, updated_at
FROM announcements;

DROP TABLE announcements;
ALTER TABLE announcements__new RENAME TO announcements;

CREATE INDEX idx_announcements_status_audience ON announcements(status, audience);
CREATE INDEX idx_announcements_status_severity ON announcements(status, severity);
CREATE INDEX idx_announcements_current ON announcements(status, starts_at, expires_at);

-- D1. Protect bookings.maintenance_fee_minor once per booking.
-- Verified payment gross, minus requested, approved, and paid refunds, must stay at least the fee.
CREATE TRIGGER IF NOT EXISTS refunds_protect_maintenance_fee
BEFORE INSERT ON refunds
WHEN NEW.booking_id IS NOT NULL
 AND COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.booking_id = NEW.booking_id AND p.status = 'verified'), 0) > 0
 AND NEW.amount_minor
   + COALESCE((SELECT SUM(r.amount_minor) FROM refunds r WHERE r.booking_id = NEW.booking_id AND r.status IN ('requested', 'approved', 'paid')), 0)
   + COALESCE((SELECT b.maintenance_fee_minor FROM bookings b WHERE b.id = NEW.booking_id), 0)
   > COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.booking_id = NEW.booking_id AND p.status = 'verified'), 0)
BEGIN
  SELECT RAISE(ABORT, 'refund exceeds refundable amount');
END;

PRAGMA foreign_keys = ON;
