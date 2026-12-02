import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { RefundService } from "../src/services/refund.service";
import { StaffTaskService } from "../src/services/staff-tasks.service";
import { all, createSqlJsD1, get, openMigratedDatabase, run } from "./apply-migrations";

const manager: AuthUser = { id: 1, userType: "staff", displayName: "Manager", email: null, role: "manager", staffId: 1, residentId: null, sessionId: 1 };
const accounts: AuthUser = { id: 2, userType: "staff", displayName: "Accounts", email: null, role: "accounts", staffId: 2, residentId: null, sessionId: 2 };
const root: AuthUser = { id: 3, userType: "staff", displayName: "Root", email: null, role: "super_admin", staffId: 3, residentId: null, sessionId: 3 };

describe("D12 exceptional maintenance-fee refund", () => {
  it("keeps the fee out of an ordinary refund and allows one approved exceptional refund", async () => {
    const raw = await openMigratedDatabase();
    run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'manager', 'Manager', 1), (2, 'accounts', 'Accounts', 1), (3, 'super_admin', 'Super Admin', 1)`);
    run(raw, `INSERT INTO users (id, display_name, user_type, status) VALUES (1, 'Manager', 'staff', 'active'), (2, 'Accounts', 'staff', 'active'), (3, 'Root', 'staff', 'active'), (10, 'Ada', 'resident', 'active')`);
    run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'MGR', 'active'), (2, 2, 2, 'ACC', 'active'), (3, 3, 3, 'ROOT', 'active')`);
    run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status) VALUES (1, 10, 'KSM-RES-0001', 'Ada', 'One', 'resident')`);
    run(raw, `INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, 'SYN', 'Synthetic', '2026-01-01', '2026-12-31', 'active')`);
    run(raw, `INSERT INTO bookings (id, resident_id, academic_session_id, booking_number, status, total_amount_minor, currency, maintenance_fee_minor) VALUES (1, 1, 1, 'KSM-BKG-0001', 'confirmed', 100000, 'GHS', 20000)`);
    run(raw, `INSERT INTO payments (id, booking_id, resident_id, payment_reference, status, amount_minor, currency, method) VALUES (1, 1, 1, 'KSM-PAY-0001', 'verified', 120000, 'GHS', 'cash')`);
    const repo = new AdminRepository(createSqlJsD1(raw));
    const refunds = new RefundService(repo, new AdminService(repo));
    const state = await refunds.refundable(1);
    expect(state.refundableMinor).toBe(100000);
    expect(state.exceptionalRefundableMinor).toBe(120000);
    await expect(refunds.requestRefund(accounts, 1, { amountMinor: 120000, reason: "Ordinary cannot spend the fee.", exceptional: true })).rejects.toThrow(/Forbidden/);
    await expect(refunds.requestRefund(manager, 1, { amountMinor: 120000, reason: "Ordinary full amount." })).rejects.toThrow(/refundable/);
    const created = await refunds.requestRefund(root, 1, { amountMinor: 120000, reason: "Authorised exception for a cancelled stay.", exceptional: true }) as { id: number };
    expect(get<{ exceptional: number }>(raw, "SELECT exceptional FROM refunds WHERE id = ?", [created.id])?.exceptional).toBe(1);
    await expect(refunds.approveRefund(root, created.id)).rejects.toThrow(/forbidden/i);
    await refunds.approveRefund(accounts, created.id);
    await refunds.payoutRefund(manager, created.id, { method: "bank_transfer", reference: "SYN-EXC-0001" });
    expect(get<{ n: number }>(raw, "SELECT COUNT(*) AS n FROM credit_notes WHERE refund_id = ?", [created.id])?.n).toBe(1);
    const tasks = new StaffTaskService(repo);
    await tasks.syncSubject("refund", created.id);
    const audit = all<{ metadata_json: string }>(raw, "SELECT metadata_json FROM audit_logs WHERE action = 'admin.refund.requested'");
    expect(audit[0]?.metadata_json).toContain("exceptional");
    expect(audit[0]?.metadata_json).not.toContain("Authorised exception");
  });
});
