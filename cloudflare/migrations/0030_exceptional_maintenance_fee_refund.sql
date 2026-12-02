PRAGMA foreign_keys = ON;

-- D12. An exceptional refund may include the protected maintenance fee.
-- It still cannot exceed verified payments minus requested, approved, and paid refunds.
-- Ordinary refunds keep the fee protected. exceptional defaults to 0.

ALTER TABLE refunds ADD COLUMN exceptional INTEGER NOT NULL DEFAULT 0 CHECK (exceptional IN (0, 1));

DROP TRIGGER IF EXISTS refunds_protect_maintenance_fee;

CREATE TRIGGER refunds_protect_maintenance_fee
BEFORE INSERT ON refunds
WHEN NEW.booking_id IS NOT NULL
 AND COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.booking_id = NEW.booking_id AND p.status = 'verified'), 0) > 0
 AND NEW.amount_minor
   + COALESCE((SELECT SUM(r.amount_minor) FROM refunds r WHERE r.booking_id = NEW.booking_id AND r.status IN ('requested', 'approved', 'paid')), 0)
   + CASE WHEN COALESCE(NEW.exceptional, 0) = 1 THEN 0 ELSE COALESCE((SELECT b.maintenance_fee_minor FROM bookings b WHERE b.id = NEW.booking_id), 0) END
   > COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.booking_id = NEW.booking_id AND p.status = 'verified'), 0)
BEGIN
  SELECT RAISE(ABORT, 'refund exceeds refundable amount');
END;
