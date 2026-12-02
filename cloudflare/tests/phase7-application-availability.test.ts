import { describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/context";
import type { Env } from "../src/types/bindings";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { ResidentService } from "../src/services/resident.service";
import { MockSmsProvider } from "../src/services/sms.service";
import { effectiveAvailability } from "../src/services/application-availability";
import app from "../src/index";
import { createSqlJsD1, get, openMigratedDatabase, run } from "./apply-migrations";

function manager(): AuthUser {
  return { id: 1, userType: "staff", displayName: "Manager", email: null, role: "super_admin", staffId: 1, residentId: null, sessionId: 1 };
}

function resident(): AuthUser {
  return { id: 10, userType: "resident", displayName: "Ada", email: null, role: "resident", staffId: null, residentId: 1, sessionId: 2 };
}

describe("D11 application availability", () => {
  it("treats a reached opening date as open and keeps a future date closed to new starts", () => {
    expect(effectiveAvailability({ status: "upcoming", opensOn: "2026-12-01", note: null }, "2026-12-01").canStart).toBe(true);
    expect(effectiveAvailability({ status: "upcoming", opensOn: "2027-01-15", note: "Soon" }, "2026-12-01")).toMatchObject({ status: "upcoming", canStart: false });
    expect(effectiveAvailability({ status: "closed", note: "Paused", opensOn: null }, "2026-12-01").canStart).toBe(false);
  });

  it("refuses a new resident application when closed and still allows corrections on an existing one", async () => {
    const raw = await openMigratedDatabase();
    run(raw, `INSERT INTO roles (id, code, name, is_system) VALUES (1, 'super_admin', 'Super Admin', 1)`);
    run(raw, `INSERT INTO users (id, email, display_name, user_type, status) VALUES (1, 'root@test', 'Root', 'staff', 'active'), (10, 'ada@test', 'Ada', 'resident', 'active')`);
    run(raw, `INSERT INTO staff (id, user_id, role_id, staff_code, status) VALUES (1, 1, 1, 'ROOT', 'active')`);
    run(raw, `INSERT INTO residents (id, user_id, resident_code, first_name, last_name, status, gender, phone_verified_at) VALUES (1, 10, 'KSM-RES-0001', 'Ada', 'One', 'applicant', 'female', '2026-11-01T00:00:00.000Z')`);
    run(raw, `INSERT INTO lease_periods (id, kind, code, name, starts_on, ends_on, status) VALUES (1, 'short_term', 'ST', 'Synthetic', '2026-01-01', '2026-03-31', 'active')`);
    run(raw, `INSERT INTO applications (resident_id, lease_period_id, lease_kind, application_number, status, correction_request) VALUES (1, 1, 'short_term', 'KSM-APP-0001', 'corrections_required', 'Clearer card')`);
    const db = createSqlJsD1(raw);
    const repo = new AdminRepository(db);
    const admin = new AdminService(repo);
    const residents = new ResidentService({ DB: db } as Env, new MockSmsProvider(), undefined, repo);
    await admin.updateApplicationAvailability(manager(), { status: "closed", note: "Applications are paused for the break." });
    await expect(residents.createApplication(resident(), { leasePeriodId: 1 })).rejects.toThrow(/paused/);
    const submitted = await residents.submitApplication(resident(), 1).catch((error: Error) => error);
    expect(String(submitted)).not.toMatch(/paused|closed/);
    expect(get<{ status: string }>(raw, "SELECT status FROM applications WHERE id = 1")?.status).not.toBe("draft");
  });

  it("publishes availability without an account", async () => {
    const raw = await openMigratedDatabase();
    run(raw, `UPDATE system_settings SET application_availability = 'upcoming', application_opens_on = '2099-01-01', application_availability_note = 'Opens next year.' WHERE id = 1`);
    const response = await app.request("http://worker.test/public/application-availability", {}, { APP_ENV: "local", DB: createSqlJsD1(raw) });
    expect(response.status).toBe(200);
    const body = await response.json() as { data: { canStart: boolean; status: string } };
    expect(body.data).toMatchObject({ status: "upcoming", canStart: false });
  });
});
