import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import type { Env } from "../src/types/bindings";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { RefundService } from "../src/services/refund.service";
import { ResidentService } from "../src/services/resident.service";
import { MockSmsProvider } from "../src/services/sms.service";
import { all, createSqlJsD1, openMigratedDatabase, run } from "./apply-migrations";

function staff(): AuthUser {
  return { id: 1, userType: "staff", displayName: "Manager", email: null, role: "manager", staffId: 1, residentId: null, sessionId: 1 };
}

function resident(): AuthUser {
  return { id: 10, userType: "resident", displayName: "Ada", email: null, role: "resident", staffId: null, residentId: 1, sessionId: 2 };
}

function accounts(): AuthUser {
  return { id: 2, userType: "staff", displayName: "Accounts", email: null, role: "accounts", staffId: 2, residentId: null, sessionId: 3 };
}

async function harness() {
  const raw = await openMigratedDatabase();
  const today = new Date().toISOString().slice(0, 10);
  const future = "2099-01-01";
  run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'manager', 'Manager', 1), (2, 'accounts', 'Accounts', 1)`);
  run(raw, `INSERT INTO users (id, email, display_name, user_type, status) VALUES
    (1, 'mgr@test', 'Manager', 'staff', 'active'),
    (2, 'acc@test', 'Accounts', 'staff', 'active'),
    (10, 'ada@test', 'Ada', 'resident', 'active')`);
  run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'MGR', 'active'), (2, 2, 2, 'ACC', 'active')`);
  run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status, gender) VALUES (1, 10, 'KSM-RES-0001', 'Ada', 'One', 'applicant', 'female')`);
  run(raw, `INSERT INTO lease_periods (id, kind, code, name, starts_on, ends_on, status) VALUES (1, 'short_term', 'ST-SYN', 'Synthetic term', ?, ?, 'active')`, [today, future]);
  run(raw, `INSERT INTO rooms (id, room_code, room_name, capacity, gender_policy, status) VALUES (1, 'SYN-1', 'Synthetic 1', 2, 'female', 'available')`);
  run(raw, `INSERT INTO beds (id, room_id, bed_code, label, status) VALUES (1, 1, 'SYN-1-A', 'A', 'available')`);
  run(raw, `INSERT INTO bookings (id, resident_id, lease_period_id, lease_kind, booking_number, status, total_amount_minor, currency, priced_room_id, starts_on, ends_on, maintenance_fee_minor)
    VALUES (1, 1, 1, 'short_term', 'KSM-BKG-0001', 'confirmed', 100000, 'GHS', 1, ?, ?, 20000)`, [today, future]);
  const db = createSqlJsD1(raw);
  const repo = new AdminRepository(db);
  const admin = new AdminService(repo);
  const env = { DB: db } as Env;
  return {
    raw,
    today,
    future,
    admin,
    refunds: new RefundService(repo, admin),
    resident: new ResidentService(env, new MockSmsProvider(env), undefined, repo)
  };
}

describe("Phase 5 stay status, eligibility, and refund fee", () => {
  it("promotes on a current allocation and returns to past_resident when that stay ends", async () => {
    const { raw, today, future, admin } = await harness();
    await admin.createAllocation(staff(), { bookingId: 1, bedId: 1, startsOn: today, endsOn: future });
    expect(all<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")[0]?.status).toBe("resident");
    const audits = all<{ action: string }>(raw, "SELECT action FROM audit_logs WHERE action = 'resident.stay_status.updated'");
    expect(audits).toHaveLength(1);
    await admin.updateAllocationStatus(staff(), 1, "ended");
    expect(all<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")[0]?.status).toBe("past_resident");
    expect(all(raw, "SELECT COUNT(*) AS n FROM payments")[0]).toEqual({ n: 0 });
  });

  it("keeps a future allocation as an applicant and promotes a later current stay", async () => {
    const { raw, today, future, admin, resident: residents } = await harness();
    await admin.createAllocation(staff(), { bookingId: 1, bedId: 1, startsOn: future, endsOn: future });
    expect(all<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")[0]?.status).toBe("applicant");
    const access = await residents.portalAccess(resident());
    expect(access.stage).toBe("approved_applicant");
    expect(access.modules.maintenance).toBe(false);
    await expect(residents.createMaintenance(resident(), { category: "plumbing", title: "Leak" })).rejects.toThrow(/active allocation/);
    await admin.updateAllocationStatus(staff(), 1, "cancelled");
    expect(all<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")[0]?.status).toBe("applicant");
    await admin.createAllocation(staff(), { bookingId: 1, bedId: 1, startsOn: today, endsOn: future });
    expect(all<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")[0]?.status).toBe("resident");
    expect((await residents.portalAccess(resident())).modules.maintenance).toBe(true);
  });

  it("protects the maintenance fee once across the booking's verified payments", async () => {
    const { raw, refunds } = await harness();
    run(raw, `INSERT INTO payments (id, booking_id, resident_id, payment_reference, status, amount_minor, currency, method) VALUES
      (1, 1, 1, 'KSM-PAY-0001', 'verified', 80000, 'GHS', 'cash'),
      (2, 1, 1, 'KSM-PAY-0002', 'verified', 40000, 'GHS', 'cash')`);
    const first = await refunds.refundable(1);
    expect(first.maintenanceFeeMinor).toBe(20000);
    expect(first.refundableMinor).toBe(80000);
    await refunds.requestRefund(accounts(), 1, { amountMinor: 80000, reason: "Leaving early." });
    const second = await refunds.refundable(2);
    expect(second.refundableMinor).toBe(20000);
    await expect(refunds.requestRefund(staff(), 2, { amountMinor: 20001, reason: "Too much." })).rejects.toThrow(/refundable/);
    await refunds.requestRefund(staff(), 2, { amountMinor: 20000, reason: "Remaining balance above the fee." });
    expect((await refunds.refundable(2)).refundableMinor).toBe(0);
  });

  it("shows a stage announcement only to that stage", async () => {
    const { raw, resident: residents } = await harness();
    run(raw, `INSERT INTO announcements (id, title, body, audience, severity, status, published_at) VALUES
      (1, 'Approved applicants only', 'Agreement next.', 'approved_applicants', 'normal', 'published', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      (2, 'Residents only', 'Quiet hours.', 'residents', 'normal', 'published', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);
    run(raw, `INSERT INTO announcement_channels (announcement_id, channel, status) VALUES (1, 'resident_portal', 'enabled'), (2, 'resident_portal', 'enabled')`);
    const titles = ((await residents.announcements(resident())).results as Array<{ title: string }>).map((row) => row.title);
    expect(titles).toEqual(["Approved applicants only"]);
    await expect(residents.announcement(resident(), 2)).rejects.toThrow(/not found/);
  });
});
