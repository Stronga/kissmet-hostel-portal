import { describe, expect, it } from "vitest";
import { AdminRepository } from "../src/repositories/admin.repository";
import { AdminService } from "../src/services/admin.service";
import { ResidentService } from "../src/services/resident.service";
import { ResidentNotifications } from "../src/services/resident-notifications";
import { MockSmsProvider } from "../src/services/sms.service";
import type { AuthUser } from "../src/auth/context";
import type { Env } from "../src/types/bindings";
import {
  all,
  createSqlJsD1,
  get,
  openMigratedDatabase,
  readMigrationSql,
  run,
} from "./apply-migrations";
import type { Database } from "sql.js";

const manager: AuthUser = {
  id: 1,
  userType: "staff",
  displayName: "Manager",
  email: null,
  role: "super_admin",
  staffId: 1,
  residentId: null,
  sessionId: 1,
};
const resident: AuthUser = {
  id: 10,
  userType: "resident",
  displayName: "Resident",
  email: null,
  role: "resident",
  staffId: null,
  residentId: 1,
  sessionId: 2,
};
function seed(db: Database) {

  run(
    db,
    `INSERT INTO roles(id,code,name) VALUES(1,'super_admin','Super Admin')`,
  );
  run(
    db,
    `INSERT INTO users(id,display_name,user_type,status) VALUES(1,'Manager','staff','active'),(10,'Resident','resident','active'),(20,'Other','resident','active')`,
  );
  run(
    db,
    `INSERT INTO staff(id,user_id,role_id,staff_code,status) VALUES(1,1,1,'MANAGER','active')`,
  );
  run(
    db,
    `INSERT INTO residents(id,user_id,resident_code,first_name,last_name,resident_kind,status) VALUES(1,10,'SYN-ONE','One','Resident','non_student','applicant'),(2,20,'SYN-TWO','Two','Resident','non_student','applicant')`,
  );
  run(
    db,
    `INSERT INTO academic_sessions(id,code,name,starts_on,ends_on,status) VALUES(1,'SYN-AC','Synthetic session','2026-01-01','2099-12-31','active')`,
  );
  run(
    db,
    `INSERT INTO lease_periods(id,kind,academic_session_id,code,name,starts_on,ends_on,status) VALUES(1,'academic_calendar',1,'SYN-PERIOD','Synthetic period','2026-01-01','2099-12-31','active')`,
  );
  run(
    db,
    `INSERT INTO applications(id,resident_id,academic_session_id,application_number,status) VALUES(1,1,1,'SYN-APP-1','approved'),(2,2,1,'SYN-APP-2','under_review')`,
  );
  run(
    db,
    `INSERT INTO bookings(id,resident_id,academic_session_id,application_id,booking_number,status,total_amount_minor,maintenance_fee_minor,lease_period_id,currency) VALUES(1,1,1,1,'SYN-BKG-1','pending',100000,1000,1,'GHS')`,
  );
  run(
    db,
    `INSERT INTO documents(id,owner_user_id,resident_id,application_id,document_type,status,r2_bucket,r2_key,original_filename,content_type) VALUES(1,10,1,1,'ghana_card','uploaded','DOCUMENTS','one','one.pdf','application/pdf'),(2,20,2,2,'ghana_card','uploaded','DOCUMENTS','two','two.pdf','application/pdf')`,
  );
}
async function setup() {
  const raw = await openMigratedDatabase();
  seed(raw);
  run(raw,`INSERT INTO payment_instructions(method,title,instructions,enabled) VALUES('bank_transfer','Synthetic local bank','Synthetic instructions only',1)`);
  const db = createSqlJsD1(raw);
  const repo = new AdminRepository(db);
  return {
    raw,
    repo,
    admin: new AdminService(repo),
    residents: new ResidentService(
      { DB: db } as Env,
      new MockSmsProvider(),
      undefined,
      repo,
    ),
    notifications: new ResidentNotifications(repo),
  };
}
const payment = {
  bookingId: 1,
  amountMinor: 101000,
  currency: "GHS",
  method: "bank_transfer",
};

describe("STR2-027,056–059 agreement-dependent payment safeguards", () => {
  it("allocates a room-independent rate-card agreement without legacy room rates and preserves its financial snapshot", async () => {
    const { raw, admin } = await setup();
    run(raw, "INSERT INTO rate_cards(id,lease_period_id,occupancy_capacity,rate_code,amount_minor,currency,status) VALUES(1,1,1,'SYN-SINGLE',100000,'GHS','active')");
    run(raw, "INSERT INTO rooms(id,room_code,capacity,gender_policy,status) VALUES(1,'SYN-SINGLE',1,'any','available'),(2,'SYN-DOUBLE',2,'any','available'),(3,'SYN-FEMALE',1,'female','available')");
    run(raw, "INSERT INTO beds(id,room_id,bed_code,label,status) VALUES(1,1,'SYN-1','One','available'),(2,2,'SYN-2','Two','available'),(3,3,'SYN-3','Three','available')");
    await admin.updateIdentityDocumentStatus(manager, 2, "verified");
    await admin.updateApplicationStatus(manager, 2, "approved");
    const result = await admin.createBookingFromRateCard(manager, { applicationId: 2, leasePeriodId: 1, occupancyCapacity: 1, maintenanceFeeMinor: 1000 });
    const bookingId = Number(result.booking.id);
    await expect(admin.availabilityForAgreement(bookingId, "2026-12-01", "2027-06-30")).rejects.toThrow(/not eligible/);
    run(raw, "UPDATE bookings SET status='confirmed' WHERE id=?", [bookingId]);
    expect(all(raw, "SELECT id FROM room_rates")).toHaveLength(0);
    const before = get(raw, "SELECT * FROM bookings WHERE id=?", [bookingId]);
    expect(await admin.availabilityForAgreement(bookingId, "2026-12-01", "2027-06-30"))
      .toEqual([expect.objectContaining({ bed_id: 1, room_id: 1, capacity: 1, amount_minor: 100000, currency: "GHS" })]);
    await expect(admin.createAllocation(manager, { bookingId, bedId: 2, startsOn: "2026-12-01", endsOn: "2027-06-30" })).rejects.toThrow(/capacity differs/);
    await expect(admin.createAllocation(manager, { bookingId, bedId: 3, startsOn: "2026-12-01", endsOn: "2027-06-30" })).rejects.toThrow();
    await expect(admin.createAllocation(manager, { bookingId, bedId: 1, startsOn: "2025-12-01", endsOn: "2027-06-30" })).rejects.toThrow(/before agreement/);
    await expect(admin.createAllocation(manager, { bookingId, bedId: 1, startsOn: "2026-12-01", endsOn: "2100-01-01" })).rejects.toThrow(/after agreement/);
    expect(all(raw, "SELECT id FROM allocations")).toHaveLength(0);
    await expect(admin.createAllocation(manager, { bookingId, bedId: 1, startsOn: "2026-12-01", endsOn: "2027-06-30" }))
      .resolves.toMatchObject({ resident_id: 2, booking_id: bookingId, bed_id: 1, status: "active" });
    expect(await admin.availabilityForAgreement(bookingId, "2026-12-01", "2027-06-30")).toEqual([]);
    await expect(admin.createAllocation(manager, { bookingId, bedId: 1, startsOn: "2026-12-01", endsOn: "2027-06-30" })).rejects.toThrow();
    expect(get(raw, "SELECT * FROM bookings WHERE id=?", [bookingId])).toEqual(before);
    expect(all(raw, "SELECT id FROM allocations")).toHaveLength(1);
    raw.close();
  });
  it("does not treat an unpriced legacy booking as a room-independent rate-card agreement", async () => {
    const { raw, admin } = await setup();
    run(raw, "UPDATE bookings SET status='confirmed' WHERE id=1");
    await expect(admin.availabilityForAgreement(1, "2026-12-01", "2027-06-30")).rejects.toThrow("Booking has no approved room");
    run(raw, "INSERT INTO rooms(id,room_code,capacity,gender_policy,status) VALUES(1,'SYN-LEGACY',1,'any','available')");
    run(raw, "INSERT INTO beds(id,room_id,bed_code,label,status) VALUES(1,1,'SYN-LEGACY-1','One','available')");
    await expect(admin.createAllocation(manager, { bookingId: 1, bedId: 1, startsOn: "2026-12-01", endsOn: "2027-06-30" })).rejects.toThrow(/Destination room rate differs/);
    expect(all(raw, "SELECT id FROM allocations")).toHaveLength(0);
    raw.close();
  });
  it("creates a priced agreement without selecting or allocating a physical room", async () => {
    const { raw, admin } = await setup();
    run(
      raw,
      "INSERT INTO rate_cards(id,lease_period_id,occupancy_capacity,rate_code,amount_minor,currency,status) VALUES(1,1,2,'SYN-TWO',100000,'GHS','active')",
    );
    await admin.updateIdentityDocumentStatus(manager, 2, "verified");
    await admin.updateApplicationStatus(manager, 2, "approved");
    const result = await admin.createBookingFromRateCard(manager, {
      applicationId: 2,
      leasePeriodId: 1,
      occupancyCapacity: 2,
      maintenanceFeeMinor: 1000,
    });
    expect(result.booking).toMatchObject({
      priced_room_id: null,
      approved_occupancy_capacity: 2,
      pricing_rate_card_id: 1,
    });
    expect(result.financial.total_obligation_minor).toBe(101000);
    expect(
      get<{ n: number }>(raw, "SELECT COUNT(*) n FROM allocations")?.n,
    ).toBe(0);
    raw.close();
  });
  it("rejects missing, disabled and blank instructions, including after draft creation",async()=>{
    const {raw,residents}=await setup();
    run(raw,"DELETE FROM payment_instructions");
    await expect(residents.createPayment(resident,payment)).rejects.toThrow(/method is unavailable/);
    run(raw,"INSERT INTO payment_instructions(method,title,instructions,enabled) VALUES('bank_transfer','Synthetic','Synthetic',0)");
    await expect(residents.createPayment(resident,payment)).rejects.toThrow(/method is unavailable/);
    run(raw,"UPDATE payment_instructions SET enabled=1,instructions=' '");
    await expect(residents.createPayment(resident,payment)).rejects.toThrow(/method is unavailable/);
    run(raw,"UPDATE payment_instructions SET instructions='Synthetic'");
    const draft=await residents.createPayment(resident,payment) as {id:number};
    run(raw,"UPDATE payment_instructions SET enabled=0");
    await expect(residents.submitPayment(resident,draft.id)).rejects.toThrow(/method is unavailable/);
    await expect(residents.uploadPaymentSlip(resident,draft.id,new File(["synthetic"],"slip.pdf",{type:"application/pdf"}))).rejects.toThrow(/method is unavailable/);
    expect(get(raw,"SELECT status FROM payments WHERE id=?",[draft.id])).toEqual({status:"pending"});raw.close();
  });
  it("deduplicates durable event retries while retaining legitimate recurring decisions",async()=>{
    const {raw,admin}=await setup();
    await admin.updateIdentityDocumentStatus(manager,1,"verified");
    await admin.updateIdentityDocumentStatus(manager,1,"rejected","Synthetic replacement reason");
    await admin.updateIdentityDocumentStatus(manager,1,"verified");
    const events=all(raw,"SELECT event_key FROM resident_notification_events WHERE subject_type='document' AND subject_id=1");
    expect(events).toHaveLength(3);
    run(raw,"INSERT OR IGNORE INTO resident_notification_events SELECT * FROM resident_notification_events");
    run(raw,`INSERT INTO resident_notifications(resident_id,event_key,subject_type,subject_id,title,detail,action_label,href,created_at) SELECT resident_id,event_key,subject_type,subject_id,title,detail,action_label,href,created_at FROM resident_notification_events WHERE 1 ON CONFLICT(event_key) DO NOTHING`);
    expect(all(raw,"SELECT event_key FROM resident_notifications WHERE subject_type='document' AND subject_id=1")).toHaveLength(3);
    await admin.updateIdentityDocumentStatus(manager,1,"verified");
    expect(all(raw,"SELECT event_key FROM resident_notification_events WHERE subject_type='document' AND subject_id=1")).toHaveLength(3);raw.close();
  });
  it("STR2-055 blocks self-service verified identity changes while allowing unchanged identity and email", async()=>{
    const {raw,residents}=await setup();
    run(raw,"UPDATE residents SET gender='male' WHERE id=1");
    run(raw,"UPDATE documents SET status='verified',verified_by_staff_id=1 WHERE id=1");
    await expect(residents.updateMe(resident,{firstName:"Changed"})).rejects.toThrow(/management review/);
    await expect(residents.updateMe(resident,{gender:"female"})).rejects.toThrow(/management review/);
    await residents.updateMe(resident,{firstName:"One",lastName:"Resident",email:"synthetic@example.invalid"});
    expect(get(raw,"SELECT first_name FROM residents WHERE id=1")).toEqual({first_name:"One"});raw.close();
  });
  it("emits payment and receipt notifications from actual verification", async () => {
    const { raw, admin, residents, notifications } = await setup();
    const record = (await residents.createPayment(resident, payment)) as {
      id: number;
    };
    await residents.submitPayment(resident, record.id);
    await admin.verifyPayment(manager, record.id);
    await admin.issueReceipt(manager, record.id);
    const feed = await notifications.list(resident);
    expect(feed.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subject_type: "payment",
          subject_id: record.id,
        }),
        expect.objectContaining({ subject_type: "receipt" }),
      ]),
    );
    await notifications.markAllRead(resident);
    expect((await notifications.list(resident)).unreadCount).toBe(0);
    expect(
      get(raw, "SELECT status FROM payments WHERE id=?", [record.id]),
    ).toEqual({ status: "verified" });
    raw.close();
  });
  it("includes maintenance in full confirmation without altering the agreement", async () => {
    const { raw, admin, residents } = await setup();
    expect(await admin.bookingPaymentSummary(1)).toMatchObject({
      requiredConfirmationAmountMinor: 101000,
      agreementObligationMinor: 101000,
    });
    expect(await residents.paymentSummary(resident)).toMatchObject({
      requiredConfirmationAmountMinor: 101000,
    });
    expect(
      get(
        raw,
        "SELECT total_amount_minor,maintenance_fee_minor FROM bookings WHERE id=1",
      ),
    ).toEqual({ total_amount_minor: 100000, maintenance_fee_minor: 1000 });
    raw.close();
  });
  it("accepts only one of two concurrent full-balance submissions", async () => {
    const { raw, residents } = await setup();
    const results = await Promise.allSettled([
      residents.createPayment(resident, payment),
      residents.createPayment(resident, payment),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      get<{ n: number }>(raw, "SELECT COUNT(*) AS n FROM payments")?.n,
    ).toBe(1);
    raw.close();
  });
  it.each(["cancelled", "expired", "archived"])(
    "blocks %s bookings without hiding history",
    async (status) => {
      const { raw, residents } = await setup();
      run(raw, "UPDATE bookings SET status=? WHERE id=1", [status]);
      await expect(
        residents.createPayment(resident, payment),
      ).rejects.toThrow();
      expect((await residents.payments(resident)).results).toEqual([]);
      raw.close();
    },
  );
  it("rejects missing agreement, unrelated owner and fully settled obligation", async () => {
    const { raw, residents } = await setup();
    await expect(
      residents.createPayment({ ...resident, residentId: 2 }, payment),
    ).rejects.toThrow();
    run(raw, "UPDATE bookings SET application_id=NULL WHERE id=1");
    await expect(residents.createPayment(resident, payment)).rejects.toThrow(
      /agreement/,
    );
    run(raw, "UPDATE bookings SET application_id=1 WHERE id=1");
    run(
      raw,
      `INSERT INTO payments(booking_id,resident_id,payment_reference,status,amount_minor,currency,method) VALUES(1,1,'SYN-PAID','verified',101000,'GHS','cash')`,
    );
    await expect(residents.createPayment(resident, payment)).rejects.toThrow(
      /exceed/,
    );
    raw.close();
  });
  it("blocks submission when a previously pending booking has been cancelled", async () => {
    const { raw, residents } = await setup();
    const p = (await residents.createPayment(resident, payment)) as {
      id: number;
    };
    run(raw, "UPDATE bookings SET status='cancelled' WHERE id=1");
    await expect(residents.submitPayment(resident, p.id)).rejects.toThrow(
      /status/,
    );
    raw.close();
  });
  it("preserves explicit staff settlement of completed historical debt", async () => {
    const { raw, admin } = await setup();
    run(raw, "UPDATE bookings SET status='completed' WHERE id=1");
    await expect(
      admin.createPayment(manager, { ...payment, residentId: 1 }),
    ).rejects.toThrow(/status/);
    await expect(
      admin.createPayment(manager, {
        ...payment,
        residentId: 1,
        historicalSettlementReason:
          "Approved collection of outstanding historical debt",
      }),
    ).resolves.toMatchObject({ booking_id: 1 });
    raw.close();
  });
  it("rejects identical concurrent partial evidence while allowing distinct installments", async () => {
    const { raw, residents } = await setup();
    run(
      raw,
      "UPDATE bookings SET partial_payment_authorized=1,payment_requirement_type='fixed',payment_fixed_amount_minor=20000 WHERE id=1",
    );
    const partial = {
      ...payment,
      amountMinor: 20000,
      notes: "Transfer SYN-ONE",
    };
    const outcomes = await Promise.allSettled([
      residents.createPayment(resident, partial),
      residents.createPayment(resident, partial),
    ]);
    expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(
      residents.createPayment(resident, {
        ...partial,
        notes: "Transfer SYN-TWO",
      }),
    ).resolves.toMatchObject({ amount_minor: 20000 });
    raw.close();
  });
  it("preserves the per-agreement approved installment threshold", async () => {
    const { raw, admin } = await setup();
    run(
      raw,
      "UPDATE bookings SET partial_payment_authorized=1,payment_requirement_type='fixed',payment_fixed_amount_minor=40000 WHERE id=1",
    );
    expect(await admin.bookingPaymentSummary(1)).toMatchObject({
      requiredConfirmationAmountMinor: 40000,
      agreementObligationMinor: 101000,
    });
    raw.close();
  });
});

describe("STR2-010,014,036–039,052–053 document review and notifications", () => {
  it("completes and audits a decision when D1 counts its history and notification trigger writes", async () => {
    const { raw, admin } = await setup();
    const before = get<{ n: number }>(raw, "SELECT total_changes() n")!.n;
    await expect(admin.updateIdentityDocumentStatus(manager, 1, "verified"))
      .resolves.toMatchObject({ id: 1, status: "verified" });
    expect(get<{ n: number }>(raw, "SELECT total_changes() n")!.n - before).toBeGreaterThan(1);
    expect(all(raw, "SELECT id FROM document_decisions WHERE document_id=1")).toHaveLength(1);
    expect(all(raw, "SELECT id FROM resident_notifications WHERE subject_type='document' AND subject_id=1")).toHaveLength(1);
    expect(all(raw, "SELECT id FROM audit_logs WHERE entity_type='document' AND entity_id=1 AND action='admin.identity_document.verified'")).toHaveLength(1);
    await admin.updateIdentityDocumentStatus(manager, 1, "verified");
    expect(all(raw, "SELECT id FROM document_decisions WHERE document_id=1")).toHaveLength(1);
    expect(all(raw, "SELECT id FROM audit_logs WHERE entity_type='document' AND entity_id=1 AND action='admin.identity_document.verified'")).toHaveLength(1);
    raw.close();
  });
  it("still rejects a zero-row decision without audit or notification side effects", async () => {
    const { raw, admin } = await setup();
    run(raw, "CREATE TRIGGER test_lost_document_update BEFORE UPDATE OF status ON documents WHEN OLD.id=1 BEGIN SELECT RAISE(IGNORE); END");
    await expect(admin.updateIdentityDocumentStatus(manager, 1, "verified"))
      .rejects.toThrow("Document changed; refresh before reviewing again");
    expect(get(raw, "SELECT status FROM documents WHERE id=1")).toEqual({ status: "uploaded" });
    expect(all(raw, "SELECT id FROM document_decisions WHERE document_id=1")).toHaveLength(0);
    expect(all(raw, "SELECT id FROM resident_notifications WHERE subject_type='document' AND subject_id=1")).toHaveLength(0);
    expect(all(raw, "SELECT id FROM audit_logs WHERE entity_type='document' AND entity_id=1")).toHaveLength(0);
    raw.close();
  });
  it("requires a rejection reason, enforces sensitive-document permission, and retains decision history", async () => {
    const { raw, admin } = await setup();
    await expect(
      admin.updateIdentityDocumentStatus(manager, 1, "rejected", ""),
    ).rejects.toThrow(/reason/);
    await expect(
      admin.updateIdentityDocumentStatus(
        { ...manager, role: "reception" },
        1,
        "verified",
      ),
    ).rejects.toThrow("Forbidden");
    await admin.updateIdentityDocumentStatus(
      manager,
      1,
      "rejected",
      "Please upload a clearer image",
    );
    expect(
      all(
        raw,
        "SELECT status,reason FROM document_decisions WHERE document_id=1",
      ),
    ).toEqual([
      { status: "rejected", reason: "Please upload a clearer image" },
    ]);
    raw.close();
  });
  it("blocks approval in both service and SQL until required documents are verified", async () => {
    const { raw, admin } = await setup();
    await expect(
      admin.updateApplicationStatus(manager, 2, "approved"),
    ).rejects.toThrow(/verified mandatory/);
    expect(() =>
      run(raw, "UPDATE applications SET status='approved' WHERE id=2"),
    ).toThrow(/verified mandatory/);
    await admin.updateIdentityDocumentStatus(manager, 2, "verified");
    await expect(
      admin.updateApplicationStatus(manager, 2, "approved"),
    ).resolves.toMatchObject({ status: "approved" });
    raw.close();
  });
  it("deduplicates unchanged decisions and scopes read state independently of workflow", async () => {
    const { raw, admin, notifications } = await setup();
    await admin.updateIdentityDocumentStatus(
      manager,
      1,
      "rejected",
      "Clearer image required",
    );
    await admin.updateIdentityDocumentStatus(
      manager,
      1,
      "rejected",
      "Clearer image required",
    );
    const feed = await notifications.list(resident);
    expect(feed.items).toHaveLength(2); // agreement + document
    const document = feed.items.find(
      (n: any) => n.subject_type === "document",
    ) as { id: number; href: string };
    expect(document.href).toBe("/documents?record=1");
    await expect(
      notifications.markRead({ ...resident, residentId: 2 }, document.id),
    ).rejects.toThrow(/not found/);
    await notifications.markRead(resident, document.id);
    expect((await notifications.list(resident)).unreadCount).toBe(1);
    expect(get(raw, "SELECT status FROM documents WHERE id=1")).toEqual({
      status: "rejected",
    });
    raw.close();
  });
});

describe("0024 D1 transaction relationship preservation", () => {
  it("keeps both inbound application references and all existing financial rows", async () => {
    const raw = await openMigratedDatabase("0023_staff_tasks.sql");
    seed(raw);
    const booking = get(raw, "SELECT * FROM bookings WHERE id=1");
    const doc = get(raw, "SELECT * FROM documents WHERE id=1");
    raw.run("BEGIN");
    raw.run(readMigrationSql("0024_application_lifecycle.sql"));
    raw.run("COMMIT");
    expect(get(raw, "SELECT * FROM bookings WHERE id=1")).toEqual(booking);
    expect(get(raw, "SELECT * FROM documents WHERE id=1")).toEqual(doc);
    expect(all(raw, "PRAGMA foreign_key_check")).toEqual([]);
    expect(
      all(
        raw,
        "SELECT name FROM sqlite_master WHERE name LIKE '_migration_0024_%'",
      ),
    ).toEqual([]);
    raw.close();
  });
  it("flags existing approvals for review without silently invalidating them", async () => {
    const raw = await openMigratedDatabase("0031_allocation_expiry.sql");
    seed(raw);
    raw.run(readMigrationSql("0032_document_review_and_notifications.sql"));
    expect(get(raw, "SELECT status FROM applications WHERE id=1")).toEqual({
      status: "approved",
    });
    expect(
      get(
        raw,
        "SELECT status FROM legacy_document_reviews WHERE application_id=1",
      ),
    ).toEqual({ status: "needs_review" });
    raw.close();
  });
});
