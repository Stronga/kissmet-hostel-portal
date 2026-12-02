import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import { resetRateLimitsForTests } from "../src/auth/rate-limit";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AuthRepository } from "../src/repositories/auth.repository";
import { CommandCentreService } from "../src/services/command-centre.service";
import { EnquiryService } from "../src/services/enquiry.service";
import { StaffTaskService } from "../src/services/staff-tasks.service";
import { all, createSqlJsD1, openMigratedDatabase, run } from "./apply-migrations";

function user(role: AuthUser["role"], staffId: number): AuthUser {
  return { id: staffId, userType: "staff", displayName: role, email: null, role, staffId, residentId: null, sessionId: 1 };
}

async function database() {
  const raw = await openMigratedDatabase();
  run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'manager', 'Manager', 1), (2, 'reception', 'Reception', 1), (3, 'accounts', 'Accounts', 1)`);
  run(raw, `INSERT INTO users (id, email, display_name, user_type, status) VALUES (1, 'mgr@test', 'Manager', 'staff', 'active'), (2, 'rec@test', 'Reception', 'staff', 'active'), (3, 'acc@test', 'Accounts', 'staff', 'active')`);
  run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'MGR', 'active'), (2, 2, 2, 'REC', 'active'), (3, 3, 3, 'ACC', 'active')`);
  run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status) VALUES (1, 1, 'KSM-RES-0001', 'Ada', 'One', 'resident')`);
  run(raw, `INSERT INTO payments (id, resident_id, payment_reference, status, amount_minor, currency, method) VALUES
    (1, 1, 'KSM-PAY-0001', 'verified', 10000, 'GHS', 'cash'),
    (2, 1, 'KSM-PAY-0002', 'verified', 20000, 'GHS', 'cash'),
    (3, 1, 'KSM-PAY-0003', 'pending', 3000, 'GHS', 'cash')`);
  run(raw, `INSERT INTO receipts (id, payment_id, receipt_number, status) VALUES (1, 1, 'KSM-RCT-0001', 'issued'), (2, 2, 'KSM-RCT-0002', 'voided')`);
  return raw;
}

function service(raw: Awaited<ReturnType<typeof database>>) {
  const db = createSqlJsD1(raw);
  const repo = new AdminRepository(db);
  return { raw, repo, enquiries: new EnquiryService(repo, new AuthRepository(db), new StaffTaskService(repo)), tasks: new StaffTaskService(repo) };
}

const valid = { name: "Ama Mensah", email: "ama@example.test", phone: null, preferredTerm: "short_term", message: "I would like a short stay next term.", website: "" };

describe("Phase 3b public enquiries and receipt search", () => {
  it("stores one enquiry, opens one reception task, and keeps contact details out of the audit row", async () => {
    resetRateLimitsForTests();
    const { raw, enquiries, tasks } = service(await database());
    const created = await enquiries.createPublic(valid, "203.0.113.10");
    expect(created.reference).toBe("KSM-ENQ-0001");
    const again = await enquiries.createPublic({ ...valid, email: "other@example.test" }, "203.0.113.11");
    expect(again.reference).toBe("KSM-ENQ-0002");
    const reception = await tasks.list(user("reception", 2), "action_required", 20, 0);
    const enquiryTasks = reception.results.filter((task) => task.category === "enquiry");
    expect(enquiryTasks).toHaveLength(2);
    expect(enquiryTasks[0]?.href).toContain("/enquiries?record=");
    expect(JSON.stringify(enquiryTasks)).not.toContain("ama@example.test");
    const accounts = await tasks.list(user("accounts", 3), "action_required", 20, 0);
    expect(accounts.results.some((task) => task.category === "enquiry")).toBe(false);
    const audits = all<{ metadata_json: string | null }>(raw, "SELECT metadata_json FROM audit_logs WHERE action = 'public.enquiry.created'");
    expect(JSON.stringify(audits)).not.toContain("ama@example.test");
    expect(JSON.stringify(audits)).not.toContain("short stay");
  });

  it("rejects a second open task when review starts and completes the task when resolved", async () => {
    resetRateLimitsForTests();
    const { enquiries, tasks } = service(await database());
    await enquiries.createPublic(valid, "203.0.113.20");
    await enquiries.updateStatus(user("reception", 2), 1, "in_review");
    const open = await tasks.list(user("manager", 1), "action_required", 20, 0);
    expect(open.results.filter((task) => task.category === "enquiry")).toHaveLength(1);
    await enquiries.updateStatus(user("reception", 2), 1, "responded", "Called the enquirer and explained availability.");
    await enquiries.updateStatus(user("manager", 1), 1, "resolved", "They will apply next term.");
    const after = await tasks.list(user("reception", 2), "action_required", 20, 0);
    expect(after.results.some((task) => task.category === "enquiry")).toBe(false);
    const done = await tasks.list(user("reception", 2), "completed", 20, 0);
    expect(done.results.some((task) => task.category === "enquiry" && task.status === "completed")).toBe(true);
  });

  it("drops honeypot submissions and rate-limits an address", async () => {
    resetRateLimitsForTests();
    const { raw, enquiries } = service(await database());
    const dropped = await enquiries.createPublic({ ...valid, website: "https://spam.example" }, "203.0.113.30");
    expect(dropped.reference).toBeNull();
    expect(all(raw, "SELECT COUNT(*) AS n FROM accommodation_enquiries")[0]).toEqual({ n: 0 });
    for (let i = 0; i < 5; i += 1) {
      await enquiries.createPublic({ ...valid, email: `p${i}@example.test` }, "203.0.113.40");
    }
    await expect(enquiries.createPublic(valid, "203.0.113.40")).rejects.toThrow(/Too many/);
  });

  it("lists verified payments that do not already have an issued receipt", async () => {
    const raw = await database();
    const centre = new CommandCentreService(new AdminRepository(createSqlJsD1(raw)));
    const page = await centre.listPayments({ academicSessionId: null, leasePeriodId: null, queue: "needs_receipt", limit: 25, offset: 0 });
    const references = (page.results as Array<{ payment_reference: string }>).map((row) => row.payment_reference);
    expect(references).toEqual(["KSM-PAY-0002"]);
  });
});
