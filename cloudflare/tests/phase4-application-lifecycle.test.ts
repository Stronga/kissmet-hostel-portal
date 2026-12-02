import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import type { Env } from "../src/types/bindings";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { ResidentService } from "../src/services/resident.service";
import { MockSmsProvider } from "../src/services/sms.service";
import { StaffTaskService } from "../src/services/staff-tasks.service";
import { all, createSqlJsD1, openMigratedDatabase, run } from "./apply-migrations";

function staff(): AuthUser {
  return { id: 1, userType: "staff", displayName: "Manager", email: null, role: "manager", staffId: 1, residentId: null, sessionId: 1 };
}

function resident(): AuthUser {
  return { id: 10, userType: "resident", displayName: "Ada One", email: null, role: "resident", staffId: null, residentId: 1, sessionId: 2 };
}

async function harness() {
  const raw = await openMigratedDatabase();
  run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'manager', 'Manager', 1)`);
  run(raw, `INSERT INTO users (id, email, phone, display_name, user_type, status) VALUES
    (1, 'mgr@test', NULL, 'Manager', 'staff', 'active'),
    (10, 'ada@test', '+233000009001', 'Ada One', 'resident', 'active')`);
  run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'MGR', 'active')`);
  run(raw, `INSERT INTO institutions (id, code, name, status) VALUES (1, 'UG', 'University of Ghana', 'active')`);
  run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status, resident_kind, institution_id, student_id, phone_verified_at)
    VALUES (1, 10, 'KSM-RES-0001', 'Ada', 'One', 'applicant', 'student', 1, 'UG-100', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);
  run(raw, `INSERT INTO academic_sessions (id, code, name, starts_on, ends_on, status) VALUES (1, '2026-2027', '2026/2027', '2026-09-01', '2027-06-30', 'active')`);
  run(raw, `INSERT INTO lease_periods (id, kind, code, name, starts_on, ends_on, status, academic_session_id)
    VALUES (1, 'academic_calendar', 'AC-2026', 'Academic 2026', '2026-09-01', '2027-06-30', 'active', 1)`);
  run(raw, `INSERT INTO documents (owner_user_id, resident_id, document_type, status, r2_bucket, r2_key, original_filename, content_type, size_bytes, uploaded_by_user_id)
    VALUES (10, 1, 'student_card', 'uploaded', 'DOCUMENTS', 'a', 'card.pdf', 'application/pdf', 10, 10),
           (10, 1, 'ghana_card', 'verified', 'DOCUMENTS', 'b', 'ghana.pdf', 'application/pdf', 10, 10)`);
  const db = createSqlJsD1(raw);
  const repo = new AdminRepository(db);
  const env = { DB: db } as Env;
  return {
    raw,
    admin: new AdminService(repo),
    resident: new ResidentService(env, new MockSmsProvider(env), undefined, repo),
    tasks: new StaffTaskService(repo)
  };
}

describe("Phase 4 application lifecycle", () => {
  it("requires gender and a preferred type only when the catalog has an active row", async () => {
    const { resident: residents } = await harness();
    const created = await residents.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    await expect(residents.submitApplication(resident(), created.id)).rejects.toThrow(/Incomplete application/);
    await residents.updateMe(resident(), { gender: "female" });
    const submitted = await residents.submitApplication(resident(), created.id) as { status: string };
    expect(submitted.status).toBe("submitted");

    const catalog = await harness();
    await catalog.admin.createRoomType(staff(), { code: "SYN-A", name: "Synthetic A", description: "Fixture only" });
    const second = await catalog.resident.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    await catalog.resident.updateMe(resident(), { gender: "female" });
    await expect(catalog.resident.submitApplication(resident(), second.id)).rejects.toThrow(/Incomplete application/);
    await catalog.resident.setPreferredRoomType(resident(), second.id, 1);
    const ready = await catalog.resident.submitApplication(resident(), second.id) as { status: string; preferred_room_type_id: number };
    expect(ready.status).toBe("submitted");
    expect(ready.preferred_room_type_id).toBe(1);
    const requirements = await catalog.resident.applicationRequirements(resident(), second.id);
    expect(requirements.items.find((item) => item.key === "room_type")?.ready).toBe(true);
  });

  it("opens one review task, completes it for corrections, and opens it again on resubmit", async () => {
    const { admin, resident: residents, tasks } = await harness();
    await residents.updateMe(resident(), { gender: "male" });
    const created = await residents.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    await residents.submitApplication(resident(), created.id);
    await tasks.syncSubject("application", created.id);
    const open = await tasks.list(staff(), "action_required", 20, 0);
    expect(open.results.filter((task) => task.kind === "application_review")).toHaveLength(1);

    await expect(admin.updateApplicationStatus(staff(), created.id, "corrections_required")).rejects.toThrow(/reason is required/);
    await admin.updateApplicationStatus(staff(), created.id, "corrections_required", "Upload a clearer student card.");
    await tasks.syncSubject("application", created.id);
    const waiting = await tasks.list(staff(), "action_required", 20, 0);
    expect(waiting.results.some((task) => task.kind === "application_review")).toBe(false);
    const corrected = await residents.submitApplication(resident(), created.id) as { status: string; application_number: string };
    expect(corrected.status).toBe("submitted");
    await tasks.syncSubject("application", created.id);
    const again = await tasks.list(staff(), "action_required", 20, 0);
    expect(again.results.filter((task) => task.kind === "application_review")).toHaveLength(1);
    expect(corrected.application_number).toMatch(/^KSM-APP-/);
  });

  it("lets an applicant withdraw, keeps history, and allows one new application", async () => {
    const { raw, resident: residents, tasks } = await harness();
    await residents.updateMe(resident(), { gender: "other" });
    const created = await residents.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    await residents.submitApplication(resident(), created.id);
    await tasks.syncSubject("application", created.id);
    await expect(residents.createApplication(resident(), { leasePeriodId: 1 })).rejects.toThrow(/Active application already exists/);
    const withdrawn = await residents.withdrawApplication(resident(), created.id, "Plans changed for this period.") as { status: string };
    expect(withdrawn.status).toBe("withdrawn");
    await tasks.syncSubject("application", created.id);
    const open = await tasks.list(staff(), "action_required", 20, 0);
    expect(open.results.some((task) => task.kind === "application_review")).toBe(false);
    const replacement = await residents.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    expect(replacement.id).not.toBe(created.id);
    const history = await residents.applications(resident());
    expect((history.results as Array<{ status: string }>).map((row) => row.status).sort()).toEqual(["draft", "withdrawn"]);
    const audits = all<{ metadata_json: string | null }>(raw, "SELECT metadata_json FROM audit_logs WHERE action = 'resident.application.withdrawn'");
    expect(JSON.stringify(audits)).not.toContain("Plans changed");
    const access = await residents.portalAccess(resident());
    expect(access.stage).toBe("applicant");
    expect(access.modules.maintenance).toBe(false);
    expect(access.modules.application).toBe(true);
  });

  it("rejects cancellation without a reason and does not touch bookings", async () => {
    const { raw, admin, resident: residents } = await harness();
    await residents.updateMe(resident(), { gender: "not_specified" });
    const created = await residents.createApplication(resident(), { leasePeriodId: 1 }) as { id: number };
    await residents.submitApplication(resident(), created.id);
    await admin.updateApplicationStatus(staff(), created.id, "under_review");
    await expect(admin.updateApplicationStatus(staff(), created.id, "cancelled")).rejects.toThrow(/reason is required/);
    await admin.updateApplicationStatus(staff(), created.id, "cancelled", "Duplicate paper form.");
    const row = all<{ status: string; status_actor: string; status_reason: string }>(raw, "SELECT status, status_actor, status_reason FROM applications WHERE id = 1")[0];
    expect(row).toMatchObject({ status: "cancelled", status_actor: "staff", status_reason: "Duplicate paper form." });
    expect(all(raw, "SELECT COUNT(*) AS n FROM bookings")[0]).toEqual({ n: 0 });
  });
});
