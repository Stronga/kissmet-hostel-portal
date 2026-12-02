import { agreementObligationMinor } from "./agreement-financial";

/** Bookings are the durable agreements; approval alone is never an agreement. */
export function paymentEligibility(
  booking: Record<string, unknown>,
  historicalSettlement = false,
): string | null {
  if (
    !["pending", "confirmed"].includes(String(booking.status)) &&
    !(historicalSettlement && booking.status === "completed")
  ) {
    return "Payment is not allowed for this booking status";
  }
  if (
    (booking.application_id == null && booking.prior_booking_id == null) ||
    (booking.lease_period_id == null && booking.priced_room_rate_id == null)
  ) {
    return "No agreement with a valid pricing snapshot is available; management review is required";
  }
  if (
    !Number.isSafeInteger(agreementObligationMinor(booking)) ||
    agreementObligationMinor(booking) <= 0
  ) {
    return "Payment requires a positive, valid agreement obligation";
  }
  if (
    booking.expires_at &&
    booking.status === "pending" &&
    Date.parse(String(booking.expires_at)) <= Date.now()
  ) {
    return "Payment is not allowed for an expired booking";
  }
  return null;
}

/** Single SQLite write reserves capacity, even across concurrent requests.
 * The first eight binds are the existing payment values; the last five are
 * booking, owner, amount, currency and explicit staff historical authorization.
 */
export const GUARDED_PAYMENT_INSERT = `INSERT INTO payments
  (booking_id, resident_id, payment_reference, status, amount_minor, currency, method, paid_at, notes)
  SELECT ?, ?, ?, 'pending', ?, ?, ?, ?, ?
  FROM bookings b WHERE b.id = ? AND b.resident_id = ?
    AND (b.status IN ('pending', 'confirmed') OR (b.status = 'completed' AND ? = 1))
    AND (b.status <> 'pending' OR b.expires_at IS NULL OR julianday(b.expires_at) > julianday('now'))
    AND (b.application_id IS NOT NULL OR b.prior_booking_id IS NOT NULL)
    AND (b.lease_period_id IS NOT NULL OR b.priced_room_rate_id IS NOT NULL)
    AND b.currency = ?
    AND (EXISTS (SELECT 1 FROM applications a WHERE a.id = b.application_id AND a.resident_id = b.resident_id)
      OR EXISTS (SELECT 1 FROM bookings prior WHERE prior.id=b.prior_booking_id AND prior.resident_id=b.resident_id))
    AND ? <= b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)
      - COALESCE((SELECT SUM(CASE WHEN p.status = 'verified' THEN p.amount_minor - p.refunded_amount_minor
                               ELSE p.amount_minor END)
          FROM payments p WHERE p.booking_id = b.id AND p.status IN ('pending', 'submitted', 'verified')), 0)
    AND NOT EXISTS (SELECT 1 FROM payments duplicate WHERE duplicate.booking_id=b.id
      AND duplicate.status IN ('pending','submitted') AND duplicate.amount_minor=? AND duplicate.method=?
      AND COALESCE(duplicate.paid_at,'')=COALESCE(?,'') AND COALESCE(duplicate.notes,'')=COALESCE(?,''))`;
