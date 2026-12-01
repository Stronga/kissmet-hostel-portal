/**
 * Local fixture API for Phase 6 screenshots. Synthetic data only.
 * Not a Worker and not a database.
 */
import http from "node:http";

const manager = { id: 1, userType: "staff", displayName: "Synthetic Manager", email: "syn.manager@example.test", role: "manager", staffId: 1, residentId: null, sessionId: 1, mustChangePassword: false };
const resident = { id: 112, userType: "resident", displayName: "Synthetic current resident", email: "syn.current_resident@example.test", role: "resident", staffId: null, residentId: 112, sessionId: 2, mustChangePassword: false };
const profile = {
  id: 112, resident_code: "KSM-RES-0112", first_name: "Synthetic", last_name: "current resident", status: "resident", gender: "female",
  phone_verified_at: "2026-11-01T00:00:00.000Z", resident_kind: "student", institution_id: 1, institution_code: "synu", institution_name: "Synthetic University",
  student_id: "SYN-9112", phone: "233555019112", email: "syn.current_resident@example.test", has_ghana_card_number: true, ghana_card_number_masked: "GHA-••••"
};
const application = {
  id: 11, resident_id: 112, academic_session_id: 1, lease_period_id: 1, lease_kind: "academic_calendar", application_number: "KSM-APP-9011",
  status: "submitted", submitted_at: "2026-11-15T00:00:00.000Z", created_at: "2026-11-14T00:00:00.000Z", preferred_room_type_id: 1
};
const booking = {
  id: 4, resident_id: 112, academic_session_id: 1, application_id: 11, booking_number: "KSM-BKG-9004", status: "confirmed",
  total_amount_minor: 200000, currency: "GHS", priced_room_id: 1, lease_period_id: 1, lease_kind: "academic_calendar",
  starts_on: "2026-12-01", ends_on: "2027-08-31", maintenance_fee_minor: 20000, partial_payment_authorized: 0, payment_requirement_type: "full",
  created_at: "2026-11-20T00:00:00.000Z", nest: { payments: [{ id: 1, reference: "KSM-PAY-9001", status: "verified", amountMinor: 220000, currency: "GHS" }] }
};
const payment = {
  id: 1, booking_id: 4, resident_id: 112, payment_reference: "KSM-PAY-9001", status: "verified", amount_minor: 220000, currency: "GHS",
  method: "cash", verified_at: "2026-11-21T00:00:00.000Z", refunded_amount_minor: 0, created_at: "2026-11-21T00:00:00.000Z",
  nest: { receipts: [{ id: 1, number: "KSM-RCP-9001", status: "issued" }], refunds: [] }
};
const room = { id: 1, room_code: "SYN-F", room_name: "Synthetic female", floor: "1", capacity: 2, gender_policy: "female", status: "available", occupiedBeds: 1 };
const allocation = { id: 2, booking_id: 4, resident_id: 112, status: "active", starts_on: "2026-12-01", ends_on: "2027-08-31", room_code: "SYN-F", room_name: "Synthetic female", bed_code: "SYN-F-A", label: "A", booking_number: "KSM-BKG-9004", lease_kind: "academic_calendar" };

function list(rows, counts = {}) {
  return { ok: true, data: rows, pagination: { limit: 25, offset: 0, total: rows.length }, counts: { total: rows.length, ...counts } };
}

function route(url, token) {
  const path = url.pathname;
  if (path === "/auth/me") return { user: token === "resident" ? resident : manager };
  if (path === "/auth/logout") return { ok: true };
  if (path.startsWith("/admin/dashboard/command-centre")) {
    return { ok: true, data: {
      scope: { mode: "all", label: "All periods", academicSessionId: null, leasePeriodId: null },
      actionable: { applicationsAwaitingReview: 2, draftApplications: 2, applicationsRequiringAttention: 1, agreementsAwaitingPreparation: 1, paymentsAwaitingVerification: 1, refundsAwaitingApproval: 1, bookingsAwaitingAllocation: 1, urgentMaintenance: 1, internetProvisioningFailures: 0, operationalIssues: 0 },
      summary: { totalResidents: 14, activeResidents: 1, applicants: 11, occupiedBeds: 3, availableBeds: 3, occupancyPercentage: 50 },
      finance: { expectedBookingRevenue: 800000, verifiedPayments: 440000, outstandingBookingBalances: 360000, paymentsAwaitingVerificationCount: 1, paymentsAwaitingVerificationTotal: 50000 },
      periods: { academicSessions: [{ id: 1, name: "Synthetic 2026/27" }], leasePeriods: [{ id: 1, name: "Synthetic academic year" }] }
    } };
  }
  if (path.startsWith("/admin/dashboard/occupancy/rooms")) {
    return { ok: true, data: { rooms: [{ id: 1, roomCode: "SYN-F", roomName: "Synthetic female", capacity: 2, genderPolicy: "female", status: "available", occupiedBeds: 1, beds: [
      { id: 1, bedCode: "SYN-F-A", label: "A", status: "available", occupant: { allocationId: 2, residentCode: "KSM-RES-0112", name: "Synthetic current resident" } },
      { id: 2, bedCode: "SYN-F-B", label: "B", status: "available", occupant: null }
    ] }] } };
  }
  if (path.startsWith("/admin/activity/unread-count")) return { ok: true, data: { unreadCount: 2 } };
  if (path.startsWith("/admin/activity")) {
    return { ok: true, data: [
      { id: 1, category: "application", kind: "application_review", subjectType: "application", subjectId: 11, title: "Application KSM-APP-9011 awaiting review", detail: "Submitted", priority: "normal", status: "open", href: "/applications?record=11", unread: true, unresolved: true, updatedAt: "2026-11-15T00:00:00.000Z" },
      { id: 2, category: "enquiry", kind: "enquiry_followup", subjectType: "enquiry", subjectId: 1, title: "Enquiry KSM-ENQ-9001 needs follow-up", detail: "New public enquiry", priority: "normal", status: "open", href: "/enquiries?record=1", unread: true, unresolved: true, updatedAt: "2026-12-01T00:00:00.000Z" }
    ], pagination: { limit: 20, offset: 0, total: 2 }, unreadCount: 2 };
  }
  if (path.startsWith("/admin/internet-access/connector-status")) return { ok: true, data: { configured: false, staleAfterSeconds: 180, connectors: [] } };
  if (path.startsWith("/admin/workflows/")) {
    return { ok: true, data: { subjectType: "application", subjectId: 11, stages: [
      { key: "submitted", label: "Submitted", state: "complete" },
      { key: "under_review", label: "Under review", state: "current" },
      { key: "approved", label: "Approved", state: "upcoming" }
    ], nextAction: { label: "Review", permission: "application:write" }, blockers: [] } };
  }
  if (path.startsWith("/resident/me/portal-access")) {
    return { ok: true, data: { stage: "resident", modules: { home: true, profile: true, documents: true, application: true, messages: true, announcements: true, booking: true, payments: true, room: true, maintenance: true, internet: true } } };
  }
  if (path === "/resident/me") return { ok: true, data: profile };
  if (path.startsWith("/resident/me/applications")) return { ok: true, data: [application] };
  if (path.startsWith("/resident/me/bookings")) return { ok: true, data: [booking] };
  if (path.startsWith("/resident/me/payments/summary")) return { ok: true, data: { bookingId: 4, bookingNumber: "KSM-BKG-9004", bookingStatus: "confirmed", bookingTotalMinor: 200000, maintenanceFeeMinor: 20000, agreementObligationMinor: 220000, verifiedTotalMinor: 220000, outstandingMinor: 0, balanceMinor: 0, submittedTotalMinor: 0, pendingTotalMinor: 0, refundedTotalMinor: 0, requiredConfirmationAmountMinor: 200000, remainingToConfirmationMinor: 0, confirmationRequirementMet: true, currency: "GHS", partialPaymentAuthorized: false } };
  if (path.startsWith("/resident/me/payments")) return { ok: true, data: [payment] };
  if (path.startsWith("/resident/me/receipts")) return { ok: true, data: [{ id: 1, receipt_number: "KSM-RCP-9001", status: "issued", issued_at: "2026-11-21T00:00:00.000Z", payment_reference: "KSM-PAY-9001", amount_minor: 220000, currency: "GHS" }] };
  if (path.startsWith("/resident/me/refunds") || path.startsWith("/resident/me/credit-notes")) return { ok: true, data: [] };
  if (path.startsWith("/resident/me/allocations")) return { ok: true, data: [allocation, { ...allocation, id: 9, status: "ended", starts_on: "2026-01-01", ends_on: "2026-06-30", room_code: "SYN-X", label: "A" }] };
  if (path.startsWith("/resident/me/allocation")) return { ok: true, data: allocation };
  if (path.startsWith("/resident/me/maintenance")) return { ok: true, data: [{ id: 1, request_number: "KSM-MNT-9001", category: "plumbing", priority: "normal", status: "open", title: "Synthetic leak", opened_at: "2026-12-01T00:00:00.000Z", room_code: "SYN-F", bed_label: "A" }] };
  if (path.startsWith("/resident/me/announcements")) return { ok: true, data: [{ id: 3, title: "Synthetic resident notice", body: "For current residents only.", audience: "residents", severity: "normal", published_at: "2026-11-01T00:00:00.000Z" }] };
  if (path.startsWith("/resident/me/messages")) return { ok: true, data: [{ id: 1, status: "unread", subject: "Synthetic hostel message", body: "This is a synthetic portal message.", sent_at: "2026-12-01T00:00:00.000Z", sender_label: "Kissmet Hostel", message_status: "sent" }] };
  if (path.startsWith("/resident/me/documents")) return { ok: true, data: [] };
  if (path.startsWith("/resident/me/internet-access")) return { ok: true, data: { hasAccess: true, status: "active", internetId: "KSM-RES-0112", deviceLimit: 3, syncStatus: "synced" } };
  if (/^\/admin\/applications\/\d+$/.test(path)) return { ok: true, data: application };
  if (path.startsWith("/admin/applications")) return list([application], { submitted: 1, draft: 1 });
  if (/^\/admin\/residents\/\d+$/.test(path)) return { ok: true, data: { id: 112, resident_code: "KSM-RES-0112", first_name: "Synthetic", last_name: "current resident", status: "resident", gender: "female", resident_kind: "student", student_id: "SYN-9112", institution_id: 1 } };
  if (path.startsWith("/admin/residents")) return list([{ id: 112, resident_code: "KSM-RES-0112", first_name: "Synthetic", last_name: "current resident", status: "resident", gender: "female", resident_kind: "student", student_id: "SYN-9112", institution_id: 1 }], { resident: 1, applicant: 11 });
  if (path.startsWith("/admin/bookings")) return list([booking]);
  if (path.startsWith("/admin/rooms")) return list([room], { available: 1, usableBeds: 6, occupiedBeds: 3 });
  if (path.startsWith("/admin/allocations")) return list([{ ...allocation, bed_id: 1, academic_session_id: 1 }]);
  if (path.startsWith("/admin/payments/") && path.endsWith("/refunds")) return { ok: true, data: { refundable: { amountMinor: 220000, refundedMinor: 0, openRefundMinor: 0, refundableMinor: 200000, maintenanceFeeMinor: 20000 }, refunds: [] } };
  if (/^\/admin\/payments\/\d+$/.test(path)) return { ok: true, data: payment };
  if (/^\/admin\/bookings\/\d+$/.test(path)) return { ok: true, data: booking };
  if (path.startsWith("/admin/payments")) return list([payment]);
  if (path.startsWith("/admin/receipts")) return list([{ id: 1, receipt_number: "KSM-RCP-9001", status: "issued", payment_id: 1, issued_at: "2026-11-21T00:00:00.000Z" }], { issuedAmountMinor: 220000 });
  if (path.startsWith("/admin/refunds")) return list([]);
  if (path.startsWith("/admin/maintenance")) return list([{ id: 1, request_number: "KSM-MNT-9001", title: "Synthetic leak", status: "open", priority: "normal", category: "plumbing", resident_id: 112 }]);
  if (path.startsWith("/admin/announcements")) return list([{ id: 3, title: "Synthetic resident notice", body: "For current residents only.", audience: "residents", severity: "normal", status: "published", channels: ["resident_portal"] }]);
  if (path.startsWith("/admin/messages")) return list([{ id: 1, subject: "Synthetic hostel message", status: "sent", target_type: "group", created_at: "2026-12-01T00:00:00.000Z" }], { sent: 1 });
  if (path.startsWith("/admin/enquiries")) return list([{ id: 1, enquiry_number: "KSM-ENQ-9001", contact_name: "Synthetic Enquirer", status: "new", preferred_term: "academic_calendar", message: "Synthetic question about a future stay.", created_at: "2026-12-01T00:00:00.000Z" }], { new: 1 });
  if (path.startsWith("/admin/staff")) return list([{ id: 2, staff_code: "SYN-STF-9002", display_name: "Synthetic Manager", role_code: "manager", status: "active" }], { manager: 1 });
  if (path.startsWith("/admin/institutions")) return list([{ id: 1, code: "synu", name: "Synthetic University", status: "active" }]);
  if (path.startsWith("/admin/academic-sessions")) return list([{ id: 1, code: "SYN-26", name: "Synthetic 2026/27", status: "active", starts_on: "2026-09-01", ends_on: "2027-08-31" }]);
  if (path.startsWith("/admin/lease-periods") || path.startsWith("/admin/rate-cards") || path.startsWith("/admin/room-types") || path.startsWith("/admin/room-rates")) return list([]);
  if (path.startsWith("/admin/documents")) return { ok: true, data: { documents: [], restrictedResidentIds: [] } };
  if (path.startsWith("/admin/reports")) return { ok: true, data: { rows: [], totals: {} } };
  if (path.startsWith("/admin/audit-logs")) return list([]);
  if (path.startsWith("/admin/settings") || path.startsWith("/admin/system-settings")) return { ok: true, data: { organization_name: "Kissmet Hostel", support_email: "staging-support@example.test" } };
  if (path.startsWith("/admin/internet-access")) return list([]);
  if (path.startsWith("/public/")) return { ok: true, data: [] };
  return list([]);
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin ?? "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const token = String(req.headers.authorization ?? "").includes("resident") ? "resident" : "staff";
  const body = JSON.stringify(route(url, token));
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(body);
});

server.listen(8799, "127.0.0.1", () => process.stdout.write("fixture api on 8799\n"));
