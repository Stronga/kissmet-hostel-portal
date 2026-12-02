PRAGMA foreign_keys = ON;

-- Phase 4 / D2 and D5. Adds corrections_required and withdrawn.
-- Existing rows stay. Rejected, cancelled, withdrawn, and archived do not occupy the one-active slot.
-- corrections_required does. No booking, payment, or refund is deleted.

PRAGMA foreign_keys = OFF;

CREATE TABLE applications__new (
  id INTEGER PRIMARY KEY,
  resident_id INTEGER NOT NULL,
  academic_session_id INTEGER,
  lease_period_id INTEGER,
  lease_kind TEXT CHECK (lease_kind IS NULL OR lease_kind IN ('academic_calendar', 'calendar_year', 'short_term')),
  application_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'submitted', 'under_review', 'corrections_required',
    'approved', 'rejected', 'cancelled', 'withdrawn', 'archived'
  )),
  submitted_at TEXT,
  reviewed_by_staff_id INTEGER,
  reviewed_at TEXT,
  decision_notes TEXT,
  correction_request TEXT,
  correction_requested_at TEXT,
  correction_requested_by_staff_id INTEGER,
  cancelled_at TEXT,
  cancelled_by_staff_id INTEGER,
  withdrawn_at TEXT,
  status_actor TEXT CHECK (status_actor IS NULL OR status_actor IN ('staff', 'resident')),
  status_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE RESTRICT,
  FOREIGN KEY (academic_session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  FOREIGN KEY (lease_period_id) REFERENCES lease_periods(id) ON DELETE RESTRICT,
  FOREIGN KEY (reviewed_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (correction_requested_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (cancelled_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL,
  CHECK (academic_session_id IS NOT NULL OR lease_period_id IS NOT NULL),
  CHECK (
    lease_kind IS NULL
    OR lease_kind = 'academic_calendar'
    OR academic_session_id IS NULL
  )
);

INSERT INTO applications__new (
  id, resident_id, academic_session_id, lease_period_id, lease_kind,
  application_number, status, submitted_at, reviewed_by_staff_id, reviewed_at,
  decision_notes, created_at, updated_at
)
SELECT
  id, resident_id, academic_session_id, lease_period_id, lease_kind,
  application_number, status, submitted_at, reviewed_by_staff_id, reviewed_at,
  decision_notes, created_at, updated_at
FROM applications;

DROP TABLE applications;
ALTER TABLE applications__new RENAME TO applications;

CREATE UNIQUE INDEX idx_applications_one_active_per_resident_session
  ON applications(resident_id, academic_session_id)
  WHERE status IN ('draft', 'submitted', 'under_review', 'corrections_required', 'approved')
    AND lease_period_id IS NULL
    AND academic_session_id IS NOT NULL;

CREATE UNIQUE INDEX idx_applications_one_active_per_resident_lease_period
  ON applications(resident_id, lease_period_id)
  WHERE status IN ('draft', 'submitted', 'under_review', 'corrections_required', 'approved')
    AND lease_period_id IS NOT NULL;

CREATE INDEX idx_applications_status_session ON applications(status, academic_session_id);
CREATE INDEX idx_applications_lease_period ON applications(lease_period_id);
CREATE INDEX idx_applications_lease_kind ON applications(lease_kind);
CREATE INDEX idx_applications_resident_status ON applications(resident_id, status);

PRAGMA foreign_keys = ON;
