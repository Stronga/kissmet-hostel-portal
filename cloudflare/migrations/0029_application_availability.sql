PRAGMA foreign_keys = ON;

-- D11. Management-controlled application availability.
-- open: new applications may start.
-- closed: new applications are refused. Existing applications and corrections stay.
-- upcoming: new applications are refused until application_opens_on, which is a calendar date.

ALTER TABLE system_settings ADD COLUMN application_availability TEXT NOT NULL DEFAULT 'open'
  CHECK (application_availability IN ('open', 'closed', 'upcoming'));

ALTER TABLE system_settings ADD COLUMN application_availability_note TEXT
  CHECK (application_availability_note IS NULL OR length(application_availability_note) <= 500);

ALTER TABLE system_settings ADD COLUMN application_opens_on TEXT;
