PRAGMA foreign_keys = ON;

-- Phase 4 / D4. Admin-managed room-type catalog.
-- Distinct from lease term, gender policy, room, and bed.
-- No real Kissmet types, capacities, or prices are seeded.

CREATE TABLE IF NOT EXISTS room_types (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

ALTER TABLE applications ADD COLUMN preferred_room_type_id INTEGER REFERENCES room_types(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_applications_preferred_room_type ON applications(preferred_room_type_id);
CREATE INDEX IF NOT EXISTS idx_room_types_status ON room_types(status);
