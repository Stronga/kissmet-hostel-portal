import { describe, expect, it } from "vitest";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { CommandCentreService } from "../src/services/command-centre.service";
import { createSqlJsD1, openMigratedDatabase, run } from "./apply-migrations";

async function database() {
  const raw = await openMigratedDatabase();
  run(raw, `INSERT INTO users (id, email, display_name, user_type, status) VALUES
    (1, 'a@test', 'Ada', 'resident', 'active'),
    (2, 'b@test', 'Bo', 'resident', 'active'),
    (3, 'c@test', 'Cy', 'resident', 'active')`);
  run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status) VALUES
    (1, 1, 'KSM-RES-0001', 'Ada', 'One', 'applicant'),
    (2, 2, 'KSM-RES-0002', 'Bo', 'Two', 'resident'),
    (3, 3, 'KSM-RES-0003', 'Cy', 'Three', 'resident')`);
  run(raw, `INSERT INTO rooms (id, room_code, capacity, gender_policy, status) VALUES
    (1, 'ROOM-A', 2, 'female', 'available'),
    (2, 'ROOM-B', 1, 'male', 'maintenance')`);
  run(raw, `INSERT INTO beds (id, room_id, bed_code, label, status) VALUES (1, 1, 'ROOM-A-1', 'A', 'available')`);
  run(raw, `INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, '2026', '2026/2027', '2026-09-01', '2027-06-30', 'active')`);
  run(raw, `INSERT INTO bookings (id, resident_id, academic_session_id, booking_number, status, total_amount_minor, currency) VALUES
    (1, 2, 1, 'KSM-BKG-0001', 'confirmed', 100000, 'GHS')`);
  run(raw, `INSERT INTO payments (id, booking_id, resident_id, payment_reference, status, amount_minor, currency, method) VALUES
    (1, 1, 2, 'KSM-PAY-0001', 'verified', 100000, 'GHS', 'cash'),
    (2, 1, 2, 'KSM-PAY-0002', 'pending', 5000, 'GHS', 'cash')`);
  run(raw, `INSERT INTO receipts (id, payment_id, receipt_number, status) VALUES (1, 1, 'KSM-RCT-0001', 'issued')`);
  return raw;
}

describe("Phase 3 module lists", () => {
  it("filters residents on the server and counts the full set, not the page", async () => {
    const raw = await database();
    const svc = new AdminService(new AdminRepository(createSqlJsD1(raw)));
    const page = await svc.listResidents(1, 0, undefined, "resident");
    expect(page.total).toBe(2);
    expect(page.results).toHaveLength(1);
    expect(page.counts.resident).toBe(2);
    expect(page.counts.applicant).toBe(1);
    expect(page.counts.total).toBe(3);
    expect(JSON.stringify(page)).not.toMatch(/GHA-/);
    expect(page.results[0]?.ghana_card_number).toBeUndefined();
    const second = await svc.listResidents(1, 1, undefined, "resident");
    expect(second.results).toHaveLength(1);
    expect(second.results[0]?.id).not.toBe(page.results[0]?.id);
  });

  it("filters rooms on the server and returns inventory totals", async () => {
    const raw = await database();
    const svc = new AdminService(new AdminRepository(createSqlJsD1(raw)));
    const female = await svc.listRoomsFiltered(25, 0, undefined, "available", "female");
    expect(female.total).toBe(1);
    expect(female.counts.total).toBe(2);
    expect(female.counts.usableBeds).toBe(1);
    expect(female.counts.occupiedBeds).toBe(0);
    await expect(svc.listRoomsFiltered(25, 0, undefined, "nope", null)).rejects.toThrow("Invalid room status");
  });

  it("attaches payment receipts and refunds in one read and sums issued receipt value", async () => {
    const raw = await database();
    const repo = new AdminRepository(createSqlJsD1(raw));
    const centre = new CommandCentreService(repo);
    const payments = await centre.listPayments({ academicSessionId: null, leasePeriodId: null, limit: 25, offset: 0 });
    const verified = (payments.results as Array<{ payment_reference: string; nest: { receipts: unknown[]; refunds: unknown[] } }>).find((row) => row.payment_reference === "KSM-PAY-0001");
    expect(verified?.nest.receipts).toHaveLength(1);
    expect(verified?.nest.refunds).toHaveLength(0);
    const receipts = await centre.listReceipts({ limit: 25, offset: 0 });
    expect(receipts.counts.issued).toBe(1);
    expect(receipts.counts.issuedAmountMinor).toBe(100000);
    expect(receipts.counts.total).toBe(1);
  });
});
