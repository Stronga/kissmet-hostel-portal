PRAGMA foreign_keys = ON;
-- STR2-010,014,033,036-039,052-053: additive, no existing approval invalidated.
ALTER TABLE documents ADD COLUMN rejection_reason TEXT;
CREATE TABLE document_decisions (
 id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE RESTRICT,
 status TEXT NOT NULL CHECK(status IN ('verified','rejected')), reason TEXT,
 staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK(status <> 'rejected' OR length(trim(reason)) > 0)
);
CREATE TABLE legacy_document_reviews (
 application_id INTEGER PRIMARY KEY REFERENCES applications(id) ON DELETE RESTRICT,
 status TEXT NOT NULL DEFAULT 'needs_review' CHECK(status IN ('needs_review','reviewed')),
 reviewed_by_staff_id INTEGER REFERENCES staff(id), reviewed_at TEXT, reason TEXT
);
INSERT INTO legacy_document_reviews(application_id)
 SELECT id FROM applications WHERE status = 'approved';
CREATE TABLE resident_notifications (
 id INTEGER PRIMARY KEY, resident_id INTEGER NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
 event_key TEXT NOT NULL UNIQUE, subject_type TEXT NOT NULL, subject_id INTEGER NOT NULL,
 title TEXT NOT NULL, detail TEXT, action_label TEXT NOT NULL, href TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), read_at TEXT
);
-- Durable source events: retries reuse event_key; notification delivery is replayable.
CREATE TABLE resident_notification_events (
 event_key TEXT PRIMARY KEY, resident_id INTEGER NOT NULL REFERENCES residents(id),
 subject_type TEXT NOT NULL, subject_id INTEGER NOT NULL,title TEXT NOT NULL,detail TEXT,
 action_label TEXT NOT NULL,href TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TRIGGER deliver_resident_notification AFTER INSERT ON resident_notification_events
BEGIN
 INSERT INTO resident_notifications(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href,created_at)
 VALUES(NEW.resident_id,NEW.event_key,NEW.subject_type,NEW.subject_id,NEW.title,NEW.detail,NEW.action_label,NEW.href,NEW.created_at)
 ON CONFLICT(event_key) DO NOTHING;
END;
ALTER TABLE documents ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE applications ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE allocations ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE maintenance_requests ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE refunds ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_resident_notifications_feed ON resident_notifications(resident_id, id DESC);
CREATE TRIGGER document_decision_history AFTER UPDATE OF status ON documents
 WHEN NEW.status IN ('verified','rejected') AND OLD.status <> NEW.status
 AND NEW.document_type IN ('student_card','ghana_card')
 BEGIN
 INSERT INTO document_decisions(document_id,status,reason,staff_id)
 VALUES(NEW.id,NEW.status,NEW.rejection_reason,NEW.verified_by_staff_id);
 END;
CREATE TRIGGER application_verified_documents BEFORE UPDATE OF status ON applications
 WHEN NEW.status = 'approved' AND OLD.status <> 'approved'
 BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM documents d WHERE d.resident_id = NEW.resident_id AND d.document_type='ghana_card' AND d.status='verified'
 ) OR (EXISTS (SELECT 1 FROM residents r WHERE r.id=NEW.resident_id AND r.resident_kind='student')
 AND NOT EXISTS (SELECT 1 FROM documents d WHERE d.resident_id=NEW.resident_id AND d.document_type='student_card' AND d.status='verified'))
 THEN RAISE(ABORT,'Application requires verified mandatory documents') END;
 END;

CREATE TRIGGER notify_document_decision AFTER UPDATE OF status ON documents
 WHEN NEW.document_type IN ('student_card','ghana_card') AND NEW.status IN ('verified','rejected') AND OLD.status<>NEW.status
 BEGIN
 UPDATE documents SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'document_decision:' || NEW.id || ':' || (SELECT notification_version FROM documents WHERE id=NEW.id),
 'document', NEW.id, CASE WHEN NEW.status='rejected' THEN 'Document replacement required' ELSE 'Document verified' END, NEW.rejection_reason, 'View document', '/documents?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_application_decision AFTER UPDATE OF status ON applications
 WHEN OLD.status<>NEW.status AND NEW.status IN ('approved','rejected','corrections_required')
 BEGIN
 UPDATE applications SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'application_decision:' || NEW.id || ':' || (SELECT notification_version FROM applications WHERE id=NEW.id),
 'application', NEW.id, CASE NEW.status WHEN 'approved' THEN 'Your application has been approved' WHEN 'corrections_required' THEN 'Your application needs corrections' ELSE 'Your application decision is ready' END, NEW.decision_notes, 'View application', '/application?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_agreement_ready AFTER INSERT ON bookings
 WHEN NEW.status IN ('pending','confirmed')
 BEGIN
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'agreement_ready:' || NEW.id,
 'booking', NEW.id, 'Your accommodation agreement is ready', NULL, 'Review agreement', '/booking?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_booking_confirmation AFTER UPDATE OF status ON bookings
 WHEN NEW.status='confirmed' AND OLD.status<>NEW.status
 BEGIN
 UPDATE bookings SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'booking_confirmation:' || NEW.id || ':' || (SELECT notification_version FROM bookings WHERE id=NEW.id),
 'booking', NEW.id, 'Your booking is confirmed', NULL, 'View booking', '/booking?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_payment_verified AFTER UPDATE OF status ON payments
 WHEN NEW.status='verified' AND OLD.status<>NEW.status
 BEGIN
 UPDATE payments SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'payment_verified:' || NEW.id || ':' || (SELECT notification_version FROM payments WHERE id=NEW.id),
 'payment', NEW.id, 'Your payment has been verified', NULL, 'View payment', '/payments?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_receipt_issued AFTER INSERT ON receipts
 WHEN NEW.status='issued'
 BEGIN
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT (SELECT resident_id FROM payments WHERE id=NEW.payment_id), 'receipt_issued:' || NEW.id,
 'receipt', NEW.id, 'Your receipt is ready', NULL, 'View receipt', '/payments?receipt=' || NEW.id
 WHERE (SELECT resident_id FROM payments WHERE id=NEW.payment_id) IS NOT NULL;
 END;

CREATE TRIGGER notify_room_allocated AFTER INSERT ON allocations
 WHEN NEW.status='active'
 BEGIN
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'room_allocated:' || NEW.id,
 'allocation', NEW.id, 'Your room has been assigned', NULL, 'View room', '/room?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_allocation_expired AFTER UPDATE OF expired_at ON allocations
 WHEN NEW.expired_at IS NOT NULL AND OLD.expired_at IS NULL
 BEGIN
 UPDATE allocations SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'allocation_expired:' || NEW.id || ':' || (SELECT notification_version FROM allocations WHERE id=NEW.id),
 'allocation', NEW.id, 'Your accommodation period has ended', 'Please contact management to arrange departure.', 'View stay', '/room?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_maintenance_updated AFTER UPDATE OF status ON maintenance_requests
 WHEN NEW.status<>OLD.status
 BEGIN
 UPDATE maintenance_requests SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT NEW.resident_id, 'maintenance_updated:' || NEW.id || ':' || (SELECT notification_version FROM maintenance_requests WHERE id=NEW.id),
 'maintenance', NEW.id, 'Your maintenance request has been updated', NEW.status, 'View request', '/maintenance?record=' || NEW.id
 WHERE NEW.resident_id IS NOT NULL;
 END;

CREATE TRIGGER notify_refund_updated AFTER UPDATE OF status ON refunds
 WHEN NEW.status<>OLD.status AND NEW.status IN ('approved','rejected','paid')
 BEGIN
 UPDATE refunds SET notification_version=notification_version+1 WHERE id=NEW.id;
 INSERT OR IGNORE INTO resident_notification_events(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href)
 SELECT (SELECT resident_id FROM payments WHERE id=NEW.payment_id), 'refund_updated:' || NEW.id || ':' || (SELECT notification_version FROM refunds WHERE id=NEW.id),
 'refund', NEW.id, 'Your refund has been updated', NEW.status, 'View refund', '/payments?refund=' || NEW.id
 WHERE (SELECT resident_id FROM payments WHERE id=NEW.payment_id) IS NOT NULL;
 END;

-- Management supplies real instructions. No sample bank/MoMo credentials.
CREATE TABLE payment_instructions (
 method TEXT PRIMARY KEY CHECK(method IN ('cash','bank_transfer','mobile_money','card','other')),
 title TEXT NOT NULL, instructions TEXT NOT NULL,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 updated_by_staff_id INTEGER REFERENCES staff(id),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

ALTER TABLE bookings ADD COLUMN approved_occupancy_capacity INTEGER CHECK(approved_occupancy_capacity IS NULL OR approved_occupancy_capacity IN (1,2,4));
ALTER TABLE bookings ADD COLUMN approved_room_type_id INTEGER REFERENCES room_types(id) ON DELETE RESTRICT;
ALTER TABLE bookings ADD COLUMN pricing_rate_card_id INTEGER REFERENCES rate_cards(id) ON DELETE RESTRICT;

ALTER TABLE documents ADD COLUMN replaces_document_id INTEGER REFERENCES documents(id) ON DELETE RESTRICT;

-- Abort safely on pre-existing duplicates; do not choose or discard an identity.
CREATE UNIQUE INDEX idx_documents_current_identity ON documents(resident_id,document_type)
 WHERE resident_id IS NOT NULL AND document_type IN ('student_card','ghana_card') AND status IN ('uploaded','verified');
