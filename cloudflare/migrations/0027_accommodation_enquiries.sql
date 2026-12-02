PRAGMA foreign_keys = ON;

-- Phase 3b / D8: public accommodation enquiries.
-- A task row is not enough: review, the recorded response, and resolution stay on this table.
-- No SMS or email is sent from this table. Contact fields are staff-only.

CREATE TABLE IF NOT EXISTS accommodation_enquiries (
  id INTEGER PRIMARY KEY,
  enquiry_number TEXT NOT NULL UNIQUE,
  contact_name TEXT NOT NULL CHECK (length(trim(contact_name)) BETWEEN 2 AND 80),
  email TEXT CHECK (email IS NULL OR length(trim(email)) BETWEEN 3 AND 120),
  phone TEXT CHECK (phone IS NULL OR length(trim(phone)) BETWEEN 8 AND 20),
  preferred_term TEXT CHECK (preferred_term IS NULL OR preferred_term IN ('academic_calendar', 'calendar_year', 'short_term')),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 10 AND 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_review', 'responded', 'resolved', 'spam')),
  response_note TEXT CHECK (response_note IS NULL OR length(response_note) <= 2000),
  resolution_note TEXT CHECK (resolution_note IS NULL OR length(resolution_note) <= 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reviewed_by_staff_id INTEGER,
  reviewed_at TEXT,
  responded_by_staff_id INTEGER,
  responded_at TEXT,
  resolved_by_staff_id INTEGER,
  resolved_at TEXT,
  CHECK (email IS NOT NULL OR phone IS NOT NULL),
  FOREIGN KEY (reviewed_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (responded_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (resolved_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_accommodation_enquiries_status_created
  ON accommodation_enquiries(status, created_at DESC);
