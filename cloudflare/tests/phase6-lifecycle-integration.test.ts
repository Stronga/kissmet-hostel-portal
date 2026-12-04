/**
 * Phase 6 local integration. Migrations 0001–0028 on an in-memory database, then the
 * synthetic lifecycle seed. No remote D1, SMS, payment provider, or connector.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "sql.js";
import app from "../src/index";
import { all, createSqlJsD1, get, listMigrationFiles, openMigratedDatabase, run } from "./apply-migrations";
import { clearDevOtpsForTests, getDevOtpForDestinationForTests } from "../src/services/sms.service";
import { resetRateLimitsForTests } from "../src/auth/rate-limit";
import { samplePdfFile, samplePngFile } from "./upload-samples";
import { buildLifecycleSeed } from "../scripts/lifecycle-synthetic-sql.mjs";
import type { Env } from "../src/types/bindings";

class MemoryR2 {
  store = new Map<string, Uint8Array>();
  async put(key: string, value: ArrayBuffer | ArrayBufferView | string) {
    const data = typeof value === "string" ? new TextEncoder().encode(value) : value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    this.store.set(key, data);
    return {} as R2Object;
  }
  async get(key: string) {
    const data = this.store.get(key);
    if (!data) return null;
    return { body: new Blob([data]).stream(), arrayBuffer: async () => data.slice().buffer } as unknown as R2ObjectBody;
  }
}

let db: Database;
let seed: Awaited<ReturnType<typeof buildLifecycleSeed>>;
const r2 = new MemoryR2();
let ipSeq = 0;

const env = () => ({ APP_NAME: "kissmet-phase6", APP_ENV: "local", DB: createSqlJsD1(db), DOCUMENTS: r2 as unknown as R2Bucket } as unknown as Env);

async function call(method: string, path: string, token?: string, body?: unknown) {
  ipSeq += 1;
  const headers: Record<string, string> = { "CF-Connecting-IP": `198.51.100.${(ipSeq % 200) + 1}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await app.request(`http://worker.test${path}`, { method, headers, body: payload }, env());
  const type = res.headers.get("Content-Type") ?? "";
  const json = type.includes("application/json") ? await res.json() as Record<string, any> : null;
  return { status: res.status, json };
}

function person(key: string) {
  return seed.people.find((row) => row.key === key)!;
}
function staff(role: string) {
  return seed.staff.find((row) => row.role === role)!;
}

describe("Phase 6 lifecycle integration on local migrations 0001–0028", () => {
  beforeAll(async () => {
    resetRateLimitsForTests();
    clearDevOtpsForTests();
    db = await openMigratedDatabase();
    seed = await buildLifecycleSeed();
    db.run(seed.sql);
  });

  it("applies 0001 through 0028 and does not create 0026", () => {
    const files = listMigrationFiles();
    expect(files[0]).toBe("0001_canonical_schema.sql");
    expect(files).toContain("0028_stage_announcements_and_refund_fee.sql");
    expect(files.at(-1)).toBe("0032_document_review_and_notifications.sql");
    expect(files.some((name) => name.startsWith("0026_"))).toBe(false);
    expect(files).toContain("0023_staff_tasks.sql");
    expect(files).toContain("0024_application_lifecycle.sql");
    expect(files).toContain("0025_room_type_catalog.sql");
    expect(files).toContain("0027_accommodation_enquiries.sql");
    expect(get(db, "SELECT code, name FROM room_types WHERE id = 1")).toEqual({
      code: "SYN-SHARED",
      name: "Synthetic shared room"
    });
  });

  it("seeds every lifecycle state and one staff account per role", () => {
    const statuses = all<{ scenario: string; status: string; application_status: string | null }>(db, `
      SELECT r.last_name AS scenario, r.status, a.status AS application_status
      FROM residents r
      LEFT JOIN applications a ON a.resident_id = r.id AND a.status <> 'withdrawn'
      ORDER BY r.id
    `);
    expect(statuses.map((row) => `${row.scenario}:${row.status}:${row.application_status ?? "none"}`)).toEqual([
      "registrant:applicant:none",
      "draft:applicant:draft",
      "submitted:applicant:submitted",
      "under review:applicant:under_review",
      "corrections required:applicant:corrections_required",
      "rejected:applicant:rejected",
      "cancelled:applicant:cancelled",
      "withdrawn:applicant:none",
      "reapplicant:applicant:draft",
      "approved applicant:applicant:approved",
      "future allocation:applicant:approved",
      "current resident:resident:approved",
      "expired allocation:resident:approved",
      "past resident:past_resident:approved"
    ]);
    expect(all<{ code: string }>(db, "SELECT r.code FROM staff s JOIN roles r ON r.id = s.role_id ORDER BY s.id").map((row) => row.code)).toEqual([
      "super_admin", "manager", "reception", "accounts", "maintenance"
    ]);
    const reapply = all<{ status: string }>(db, "SELECT status FROM applications WHERE resident_id = ? ORDER BY id", [person("reapplicant").id]);
    expect(reapply.map((row) => row.status)).toEqual(["withdrawn", "draft"]);
    expect(get<{ status: string }>(db, "SELECT status FROM applications WHERE resident_id = ? AND status = 'withdrawn'", [person("withdrawn").id])!.status).toBe("withdrawn");
  });

  it("reconciles stay status, keeps an expired allocation active, and splits announcements", async () => {
    const centre = await call("GET", "/admin/dashboard/command-centre", staff("manager").token);
    expect(centre.status, JSON.stringify(centre.json)).toBe(200);
    expect(centre.json!.data.summary.activeResidents).toBe(1);
    expect(get<{ status: string }>(db, "SELECT status FROM residents WHERE id = ?", [person("expired_allocation").id])!.status).toBe("past_resident");
    expect(get<{ status: string }>(db, "SELECT status FROM allocations WHERE resident_id = ?", [person("expired_allocation").id])!.status).toBe("active");
    expect(get<{ status: string }>(db, "SELECT status FROM residents WHERE id = ?", [person("future_allocation").id])!.status).toBe("applicant");
    expect(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM payments WHERE resident_id = ?", [person("past_resident").id])!.n).toBe(1);

    const future = await call("GET", "/resident/me/portal-access", person("future_allocation").token);
    expect(future.json!.data).toMatchObject({ stage: "approved_applicant", modules: { booking: true, payments: true, maintenance: false, internet: false, room: false } });
    const current = await call("GET", "/resident/me/portal-access", person("current_resident").token);
    expect(current.json!.data.stage).toBe("resident");
    expect(current.json!.data.modules.maintenance).toBe(true);
    const draft = await call("GET", "/resident/me/announcements", person("draft").token);
    expect(draft.json!.data.map((row: { title: string }) => row.title).sort()).toEqual(["Synthetic applicant notice", "Synthetic everyone notice"]);
    const approved = await call("GET", "/resident/me/announcements", person("approved_applicant").token);
    expect(approved.json!.data.map((row: { title: string }) => row.title).sort()).toEqual(["Synthetic approved notice", "Synthetic everyone notice"]);
    const resident = await call("GET", "/resident/me/announcements", person("current_resident").token);
    expect(resident.json!.data.map((row: { title: string }) => row.title).sort()).toEqual(["Synthetic everyone notice", "Synthetic resident notice"]);
    expect((await call("POST", "/resident/me/maintenance", person("future_allocation").token, { category: "plumbing", title: "Future leak" })).status).toBe(400);
    expect((await call("POST", "/resident/me/maintenance", person("current_resident").token, { category: "plumbing", title: "Current leak" })).status).toBe(201);
  });

  it("keeps finance and internet away from roles that must not see them", async () => {
    expect((await call("GET", "/admin/payments", staff("maintenance").token)).status).toBe(403);
    expect((await call("GET", "/admin/refunds", staff("reception").token)).status).toBe(403);
    expect((await call("GET", "/admin/internet-access/summary", staff("reception").token)).status).toBe(403);
    expect((await call("GET", "/admin/residents", staff("maintenance").token)).status).toBe(403);
    expect((await call("GET", "/admin/maintenance", staff("maintenance").token)).status).toBe(200);
    const login = await call("POST", "/auth/staff/login", undefined, { identifier: "syn.accounts", password: seed.staff[0].password });
    expect(login.status, JSON.stringify(login.json)).toBe(200);
    expect(login.json!.mustChangePassword).toBe(false);
  });

  it("walks registration through a current allocation, then a past stay that keeps the payment", async () => {
    const phone = "0241119001";
    const requested = await call("POST", "/resident/register/request-otp", undefined, {
      firstName: "Synthetic",
      lastName: "Walker",
      phone,
      email: "syn.walker@example.test",
      institutionCode: "synu",
      studentId: "SYN-WALK-1"
    });
    expect(requested.status, JSON.stringify(requested.json)).toBe(200);
    const otp = getDevOtpForDestinationForTests("233241119001");
    expect(otp?.otp).toMatch(/^\d{6}$/);
    const verified = await call("POST", "/resident/register/verify-otp", undefined, { institutionCode: "synu", studentId: "SYN-WALK-1", otp: otp!.otp });
    expect(verified.status, JSON.stringify(verified.json)).toBe(200);
    const token = verified.json!.data.token as string;
    expect((await call("PATCH", "/resident/me", token, { gender: "female" })).status).toBe(200);
    const created = await call("POST", "/resident/me/applications", token, { leasePeriodId: 1, roomTypeId: 1 });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const applicationId = created.json!.data.id as number;
    expect((await call("POST", `/resident/me/applications/${applicationId}/submit`, token)).status).toBe(400);
    const studentCard = new FormData();
    studentCard.append("file", samplePdfFile("student.pdf"));
    expect((await call("POST", "/resident/me/documents/student-card", token, studentCard)).status).toBe(201);
    const ghanaCard = new FormData();
    ghanaCard.append("file", samplePngFile("ghana.png"));
    expect((await call("POST", "/resident/me/documents/ghana-card", token, ghanaCard)).status).toBe(201);
    expect((await call("POST", `/resident/me/applications/${applicationId}/submit`, token)).status).toBe(200);

    const manager = staff("manager").token;
    expect((await call("PATCH", `/admin/applications/${applicationId}/status`, manager, { status: "corrections_required" })).status).toBe(400);
    expect((await call("PATCH", `/admin/applications/${applicationId}/status`, manager, { status: "under_review" })).status).toBe(200);
    expect((await call("PATCH", `/admin/applications/${applicationId}/status`, manager, { status: "corrections_required", notes: "Upload a clearer student card." })).status).toBe(200);
    expect((await call("POST", `/resident/me/applications/${applicationId}/submit`, token)).status).toBe(200);
    expect(get<{ application_number: string }>(db, "SELECT application_number FROM applications WHERE id = ?", [applicationId])!.application_number).toMatch(/^KSM-APP-/);
    expect((await call("PATCH", `/admin/applications/${applicationId}/status`, manager, { status: "under_review" })).status).toBe(200);
    const reviewDocs=all<{id:number}>(db,"SELECT id FROM documents WHERE resident_id=? AND document_type IN ('student_card','ghana_card')",[verified.json!.data.resident.id]);
    for(const doc of reviewDocs)expect((await call("POST",`/admin/documents/${doc.id}/verify`,manager)).status).toBe(200);
    expect((await call("PATCH", `/admin/applications/${applicationId}/status`, manager, { status: "approved" })).status).toBe(200);

    const booking = await call("POST", "/admin/bookings/from-rate-card", manager, { applicationId, roomId: 1, leasePeriodId: 1, maintenanceFeeMinor: 20000 });
    expect(booking.status, JSON.stringify(booking.json)).toBe(201);
    const bookingId = booking.json!.data.booking.id as number;
    const payment = await call("POST", "/admin/payments", manager, { bookingId, residentId: verified.json!.data.resident.id, amountMinor: 220000, method: "cash" });
    expect(payment.status, JSON.stringify(payment.json)).toBe(201);
    const paymentId = payment.json!.data.id as number;
    expect((await call("PATCH", `/admin/payments/${paymentId}/status`, manager, { status: "submitted" })).status).toBe(200);
    expect((await call("POST", `/admin/payments/${paymentId}/verify`, manager, {})).status).toBe(200);
    expect((await call("PATCH", `/admin/bookings/${bookingId}/status`, manager, { status: "confirmed" })).status).toBe(200);
    const allocation = await call("POST", "/admin/allocations", manager, { bookingId, bedId: 1, startsOn: seed.today, endsOn: "2027-08-31" });
    expect(allocation.status, JSON.stringify(allocation.json)).toBe(400);
    const moved = await call("POST", "/admin/allocations", manager, { bookingId, bedId: 2, startsOn: seed.today, endsOn: "2027-08-31" });
    expect(moved.status, JSON.stringify(moved.json)).toBe(201);
    const residentId = verified.json!.data.resident.id as number;
    expect(get<{ status: string }>(db, "SELECT status FROM residents WHERE id = ?", [residentId])!.status).toBe("resident");
    expect((await call("GET", "/resident/me/portal-access", token)).json!.data.stage).toBe("resident");
    expect((await call("GET", "/resident/me/payments", token)).json!.data).toHaveLength(1);

    const allocationId = moved.json!.data.id as number;
    expect((await call("PATCH", `/admin/allocations/${allocationId}/status`, manager, { status: "ended" })).status).toBe(200);
    expect(get<{ status: string }>(db, "SELECT status FROM residents WHERE id = ?", [residentId])!.status).toBe("past_resident");
    expect((await call("GET", "/resident/me/payments", token)).json!.data).toHaveLength(1);
    expect((await call("GET", "/resident/me/receipts", token)).status).toBe(200);
  });

  it("protects the maintenance fee, keeps maker/checker, and rejects a concurrent over-refund", async () => {
    const manager = staff("manager").token;
    const bookingId = person("approved_applicant").bookingId as number;
    const residentId = person("approved_applicant").id;
    const first = await call("POST", "/admin/payments", manager, { bookingId, residentId, amountMinor: 120000, method: "cash" });
    const second = await call("POST", "/admin/payments", manager, { bookingId, residentId, amountMinor: 100000, method: "cash" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    for (const id of [first.json!.data.id, second.json!.data.id]) {
      expect((await call("PATCH", `/admin/payments/${id}/status`, manager, { status: "submitted" })).status).toBe(200);
      expect((await call("POST", `/admin/payments/${id}/verify`, manager, {})).status).toBe(200);
    }
    const state = await call("GET", `/admin/payments/${first.json!.data.id}/refunds`, staff("accounts").token);
    expect(state.json!.data.refundable.maintenanceFeeMinor).toBe(20000);
    expect(state.json!.data.refundable.refundableMinor).toBe(120000);
    const full = await call("POST", `/admin/payments/${first.json!.data.id}/refund`, manager, { amountMinor: 120000, reason: "Synthetic early departure." });
    expect(full.status, JSON.stringify(full.json)).toBe(201);
    const over = await call("POST", `/admin/payments/${second.json!.data.id}/refund`, manager, { amountMinor: 100000, reason: "Would spend the protected fee." });
    expect(over.status).toBe(409);
    const allowed = await call("POST", `/admin/payments/${second.json!.data.id}/refund`, staff("accounts").token, { amountMinor: 80000, reason: "Remainder above the fee." });
    expect(allowed.status, JSON.stringify(allowed.json)).toBe(201);
    expect((await call("POST", `/admin/refunds/${allowed.json!.data.id}/approve`, staff("accounts").token, {})).status).toBe(403);
    expect((await call("POST", `/admin/refunds/${allowed.json!.data.id}/approve`, staff("super_admin").token, {})).status).toBe(200);
    const payout = await call("POST", `/admin/refunds/${allowed.json!.data.id}/payout`, manager, { method: "cash", reference: "SYN-PAYOUT-9001" });
    expect(payout.status, JSON.stringify(payout.json)).toBe(200);
    expect(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM credit_notes WHERE refund_id = ?", [allowed.json!.data.id])!.n).toBe(1);

    const parallelBooking = get<{ id: number }>(db, "SELECT id FROM bookings WHERE id = ?", [person("current_resident").bookingId])!;
    const parallelPayment = get<{ id: number }>(db, "SELECT id FROM payments WHERE booking_id = ? AND status = 'verified'", [parallelBooking.id])!;
    const [left, right] = await Promise.all([
      call("POST", `/admin/payments/${parallelPayment.id}/refund`, manager, { amountMinor: 200000, reason: "Concurrent left." }),
      call("POST", `/admin/payments/${parallelPayment.id}/refund`, staff("accounts").token, { amountMinor: 200000, reason: "Concurrent right." })
    ]);
    expect([left.status, right.status].sort()).toEqual([201, 409]);
  });

  it("creates one enquiry task, shows it to reception, and hides it from accounts", async () => {
    const created = await call("POST", "/public/enquiries", undefined, {
      name: "Synthetic Enquirer",
      email: "walk-in@example.test",
      preferredTerm: "short_term",
      message: "Synthetic question from the public form."
    });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    expect(created.json!.data.reference).toMatch(/^KSM-ENQ-/);
    const honeypot = await call("POST", "/public/enquiries", undefined, {
      name: "Synthetic Bot",
      email: "bot@example.test",
      message: "This should be stored nowhere.",
      website: "https://example.test"
    });
    expect(honeypot.json!.data.reference).toBeNull();
    const reception = await call("GET", "/admin/activity?view=action_required&limit=50", staff("reception").token);
    expect(reception.status).toBe(200);
    expect(reception.json!.data.some((task: { category: string; title: string }) => task.category === "enquiry" && task.title.includes(created.json!.data.reference))).toBe(true);
    const accounts = await call("GET", "/admin/activity?view=all&limit=50", staff("accounts").token);
    expect(accounts.json!.data.some((task: { category: string }) => task.category === "enquiry")).toBe(false);
    const submitted = await call("GET", "/admin/activity?view=action_required&limit=50", staff("manager").token);
    expect(submitted.json!.data.some((task: { category: string; subject_type?: string; kind?: string }) => task.category === "application")).toBe(true);
    const before = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM staff_tasks WHERE category = 'application' AND status = 'open'")!.n;
    await call("GET", "/admin/activity?view=action_required&limit=50", staff("manager").token);
    const after = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM staff_tasks WHERE category = 'application' AND status = 'open'")!.n;
    expect(after).toBe(before);
  });
});
