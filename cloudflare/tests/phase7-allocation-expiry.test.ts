import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { runAllocationExpiry } from "../src/services/allocation-expiry";
import { all, createSqlJsD1, get, openMigratedDatabase, run } from "./apply-migrations";

const manager: AuthUser = { id: 1, userType: "staff", displayName: "Manager", email: null, role: "manager", staffId: 1, residentId: null, sessionId: 1 };

describe("D13 allocation expiry", () => {
  it("queues internet revocation, keeps the bed, and frees it only after departure is confirmed", async () => {
    const raw = await openMigratedDatabase();
    run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'manager', 'Manager', 1)`);
    run(raw, `INSERT INTO users (id, display_name, user_type, status) VALUES (1, 'Manager', 'staff', 'active'), (10, 'Ada', 'resident', 'active'), (11, 'Future', 'resident', 'active')`);
    run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'MGR', 'active')`);
    run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status) VALUES (1, 10, 'KSM-RES-0001', 'Ada', 'One', 'resident'), (2, 11, 'KSM-RES-0002', 'Future', 'Stay', 'applicant')`);
    run(raw, `INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, 'SYN', 'Synthetic', '2026-01-01', '2027-12-31', 'active')`);
    run(raw, `INSERT INTO rooms (id, room_code, capacity, gender_policy, status) VALUES (1, 'SYN-X', 2, 'any', 'available')`);
    run(raw, `INSERT INTO beds (id, room_id, bed_code, label, status) VALUES (1, 1, 'SYN-X-A', 'A', 'available'), (2, 1, 'SYN-X-B', 'B', 'available')`);
    run(raw, `INSERT INTO bookings (id, resident_id, academic_session_id, booking_number, status, total_amount_minor, currency) VALUES (1, 1, 1, 'KSM-BKG-0001', 'confirmed', 100000, 'GHS'), (2, 2, 1, 'KSM-BKG-0002', 'confirmed', 100000, 'GHS')`);
    run(raw, `INSERT INTO allocations (id, booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on) VALUES
      (1, 1, 1, 1, 1, 'active', '2026-01-01', '2026-06-30'),
      (2, 2, 2, 1, 2, 'active', '2099-06-01', '2099-12-31')`);
    run(raw, `INSERT INTO resident_internet_accounts (id, resident_id, router_username, status, sync_status) VALUES (1, 1, 'KSM-RES-0001', 'active', 'synced')`);
    const repo = new AdminRepository(createSqlJsD1(raw));
    const first = await runAllocationExpiry(repo, new Date("2026-12-01T00:30:00.000Z"));
    const second = await runAllocationExpiry(repo, new Date("2026-12-01T00:30:00.000Z"));
    expect(first.expired).toBe(1);
    expect(second.expired).toBe(0);
    expect(get<{ status: string; expired_at: string | null }>(raw, "SELECT status, expired_at FROM allocations WHERE id = 1")).toMatchObject({ status: "active" });
    expect(get<{ status: string }>(raw, "SELECT status FROM allocations WHERE id = 2")?.status).toBe("active");
    expect(get<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 1")?.status).toBe("past_resident");
    expect(get<{ status: string }>(raw, "SELECT status FROM residents WHERE id = 2")?.status).toBe("applicant");
    expect(get<{ sync_status: string; status: string }>(raw, "SELECT sync_status, status FROM resident_internet_accounts WHERE id = 1")).toEqual({ sync_status: "pending", status: "active" });
    const tasks = all<{ kind: string; status: string }>(raw, "SELECT kind, status FROM staff_tasks ORDER BY kind");
    expect(tasks).toContainEqual({ kind: "allocation_departure", status: "open" });
    expect(all(raw, "SELECT action FROM audit_logs WHERE action = 'internet.revocation_queued'")).toHaveLength(1);
    const admin = new AdminService(repo);
    const ended = await admin.confirmAllocationDeparture(manager, 1) as { status: string };
    expect(ended.status).toBe("ended");
    await runAllocationExpiry(repo, new Date("2026-12-01T00:30:00.000Z"));
    expect(get<{ status: string }>(raw, "SELECT status FROM staff_tasks WHERE kind = 'allocation_departure'")?.status).toBe("completed");
  });
});
