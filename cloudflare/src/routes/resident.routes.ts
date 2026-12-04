import { ResidentNotifications } from "../services/resident-notifications";
import { Hono } from "hono";
import type { Context } from "hono";
import type { Env } from "../types/bindings";
import type { AuthUser } from "../auth/context";
import { requireAuth, requireResident } from "../middleware/auth.middleware";
import { asObject, intField, stringField } from "../http/input";
import { ok } from "../http/responses";
import { documentDownloadHeaders } from "../http/uploads";
import { routeError } from "../http/safe-error";
import { createSmsProvider } from "../services/sms.service";
import { ResidentService } from "../services/resident.service";
import { AdminRepository } from "../repositories/admin.repository";
import { InternetAccessService } from "../services/internet-access.service";
import { MikroTikConnectorClient } from "../services/mikrotik-connector.client";

type Variables = { authUser: AuthUser };
export const residentRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();

function service(c: { env: Env }) {
  return new ResidentService(c.env, createSmsProvider(c.env), c.env.DOCUMENTS);
}

async function body(c: { req: { json: () => Promise<unknown> } }) {
  return asObject(await c.req.json());
}

function handle(e: unknown) {
  return routeError(e);
}

function internetService(c: { env: Env }) {
  return new InternetAccessService(
    new AdminRepository(c.env.DB),
    MikroTikConnectorClient.fromEnv(c.env)
  );
}

residentRoutes.post("/register/request-otp", async (c) => {
  try {
    const input = await body(c);
    const result = await service(c).requestRegistrationOtp({
      firstName: stringField(input, "firstName")!,
      middleName: stringField(input, "middleName", false),
      lastName: stringField(input, "lastName")!,
      phone: stringField(input, "phone")!,
      email: stringField(input, "email", false),
      institutionCode: stringField(input, "institutionCode")!,
      studentId: stringField(input, "studentId", false),
      ghanaCardNumber: stringField(input, "ghanaCardNumber", false)
    });
    if ("status" in result && result.ok === false) {
      return c.json(result.body, result.status as import("hono/utils/http-status").ContentfulStatusCode);
    }
    return c.json(result);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

residentRoutes.post("/register/verify-otp", async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).verifyRegistrationOtp({
      institutionCode: stringField(input, "institutionCode")!,
      studentId: stringField(input, "studentId", false),
      ghanaCardNumber: stringField(input, "ghanaCardNumber", false),
      otp: stringField(input, "otp")!
    }, c.req.header("User-Agent") ?? undefined)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

residentRoutes.use("/me/*", requireAuth, requireResident());
residentRoutes.get("/me", requireAuth, requireResident(), async (c) => c.json(ok(await service(c).me(c.get("authUser")))));
residentRoutes.patch("/me", requireAuth, requireResident(), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateMe(c.get("authUser"), {
      firstName: stringField(input, "firstName", false),
      middleName: stringField(input, "middleName", false),
      lastName: stringField(input, "lastName", false),
      email: stringField(input, "email", false),
      gender: stringField(input, "gender", false)
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});


residentRoutes.get("/me/internet-access", async (c) => {
  try {
    return c.json(ok(await internetService(c).residentAccess(c.get("authUser"))));
  } catch (e) {
    const h = handle(e);
    return c.json(h.body, h.status);
  }
});

residentRoutes.get("/me/internet-access/sessions", async (c) => {
  try {
    return c.json(ok(await internetService(c).residentActiveSessions(c.get("authUser"))));
  } catch (e) {
    const h = handle(e);
    return c.json(h.body, h.status);
  }
});

residentRoutes.get("/me/notifications", async (c) => {
 try { const before=Number(c.req.query("before")); return c.json(ok(await new ResidentNotifications(new AdminRepository(c.env.DB)).list(c.get("authUser"), Number.isSafeInteger(before) && before>0 ? before : undefined))); }
 catch(e){const h=handle(e); return c.json(h.body,h.status);}
});
residentRoutes.post("/me/notifications/read-all", async (c) => {
 try { return c.json(ok(await new ResidentNotifications(new AdminRepository(c.env.DB)).markAllRead(c.get("authUser")))); }
 catch(e){const h=handle(e); return c.json(h.body,h.status);}
});
residentRoutes.post("/me/notifications/:id/read", async (c) => {
 try { return c.json(ok(await new ResidentNotifications(new AdminRepository(c.env.DB)).markRead(c.get("authUser"),Number(c.req.param("id"))))); }
 catch(e){const h=handle(e); return c.json(h.body,h.status);}
});
residentRoutes.get("/me/documents", async (c) => c.json(ok((await service(c).documentsFor(c.get("authUser"))).results ?? [])));
residentRoutes.post("/me/documents/student-card", async (c) => upload(c, "student_card"));
residentRoutes.post("/me/documents/ghana-card", async (c) => upload(c, "ghana_card"));
residentRoutes.get("/me/documents/:id/content", async (c) => {
  try {
    const result = await service(c).ownDocumentContent(c.get("authUser"), Number(c.req.param("id")));
    const filename = String(result.document.original_filename ?? "document");
    return new Response(result.object.body, { headers: documentDownloadHeaders(filename, result.document.content_type as string | null) });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/documents/:id", async (c) => {
  try { return c.json(ok(await service(c).ownDocument(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

residentRoutes.get("/me/academic-session", async (c) => c.json(ok(await service(c).activeAcademicSession())));
residentRoutes.get("/me/lease-periods", async (c) => c.json(ok((await service(c).activeLeasePeriods()).results ?? [])));
residentRoutes.get("/me/applications", async (c) => c.json(ok((await service(c).applications(c.get("authUser"))).results ?? [])));
residentRoutes.post("/me/applications", async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createApplication(c.get("authUser"), {
      academicSessionId: intField(input, "academicSessionId", false),
      leasePeriodId: intField(input, "leasePeriodId", false),
      roomTypeId: intField(input, "roomTypeId", false)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/applications/:id", async (c) => {
  try { return c.json(ok(await service(c).ownApplication(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.patch("/me/applications/:id", async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateApplication(c.get("authUser"), Number(c.req.param("id")), { notes: stringField(input, "notes", false, 2000) })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/room-types", async (c) => c.json(ok((await service(c).roomTypes()).results ?? [])));
residentRoutes.get("/me/portal-access", async (c) => c.json(ok(await service(c).portalAccess(c.get("authUser")))));
residentRoutes.get("/me/applications/:id/requirements", async (c) => {
  try { return c.json(ok(await service(c).applicationRequirements(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/applications/:id/withdraw", async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).withdrawApplication(c.get("authUser"), id, stringField(input, "reason", true, 2000)!);
    const { AdminRepository } = await import("../repositories/admin.repository");
    const { StaffTaskService } = await import("../services/staff-tasks.service");
    await new StaffTaskService(new AdminRepository(c.env.DB)).syncSubject("application", id);
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/applications/:id/room-type", async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).setPreferredRoomType(c.get("authUser"), Number(c.req.param("id")), intField(input, "roomTypeId")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/applications/:id/submit", async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).submitApplication(c.get("authUser"), id);
    const { AdminRepository } = await import("../repositories/admin.repository");
    const { StaffTaskService } = await import("../services/staff-tasks.service");
    await new StaffTaskService(new AdminRepository(c.env.DB)).syncSubject("application", id);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/bookings", async (c) => c.json(ok((await service(c).bookings(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/payment-instructions",async(c)=>{
 try{return c.json(ok((await new AdminRepository(c.env.DB).all("SELECT method,title,instructions FROM payment_instructions WHERE enabled=1 AND length(trim(title))>0 AND length(trim(instructions))>0 ORDER BY method")).results??[]));}
 catch(e){const h=handle(e);return c.json(h.body,h.status);}
});
residentRoutes.get("/me/payments", async (c) => c.json(ok((await service(c).payments(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/payments/summary", async (c) => c.json(ok(await service(c).paymentSummary(c.get("authUser")))));
residentRoutes.post("/me/payments", async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createPayment(c.get("authUser"), {
      bookingId: intField(input, "bookingId")!,
      amountMinor: intField(input, "amountMinor")!,
      currency: stringField(input, "currency", true, 3)!,
      method: stringField(input, "method")!,
      paidAt: stringField(input, "paidAt", false, 64),
      notes: stringField(input, "notes", false, 1000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/payments/:id/submit", async (c) => {
  try { return c.json(ok(await service(c).submitPayment(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/payments/:id/slip", async (c) => {
  try {
    const file = (await c.req.formData()).get("file");
    if (!file || typeof file !== "object" || !("stream" in file)) throw new Error("file is required");
    return c.json(ok(await service(c).uploadPaymentSlip(c.get("authUser"), Number(c.req.param("id")), file)), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/refunds", async (c) => c.json(ok((await service(c).refunds(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/credit-notes", async (c) => c.json(ok((await service(c).creditNotes(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/receipts", async (c) => c.json(ok((await service(c).receipts(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/receipts/:id", async (c) => {
  try { return c.json(ok(await service(c).receipt(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/allocations", async (c) => c.json(ok((await service(c).allocations(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/allocation", async (c) => c.json(ok(await service(c).allocation(c.get("authUser")))));
residentRoutes.get("/me/maintenance", async (c) => c.json(ok((await service(c).maintenance(c.get("authUser"))).results ?? [])));
residentRoutes.post("/me/maintenance", async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createMaintenance(c.get("authUser"), {
      category: stringField(input, "category")!,
      priority: stringField(input, "priority", false) ?? undefined,
      title: stringField(input, "title")!,
      description: stringField(input, "description", false, 2000)
    }) as { id?: number } | null;
    if (created?.id) {
      const { AdminRepository } = await import("../repositories/admin.repository");
      const { StaffTaskService } = await import("../services/staff-tasks.service");
      await new StaffTaskService(new AdminRepository(c.env.DB)).syncSubject("maintenance", Number(created.id));
    }
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/maintenance/:id", async (c) => {
  try { return c.json(ok(await service(c).ownMaintenance(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/announcements", async (c) => c.json(ok((await service(c).announcements(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/announcements/:id", async (c) => {
  try { return c.json(ok(await service(c).announcement(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.get("/me/messages", async (c) => c.json(ok((await service(c).messages(c.get("authUser"))).results ?? [])));
residentRoutes.get("/me/messages/:id", async (c) => {
  try { return c.json(ok(await service(c).message(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
residentRoutes.post("/me/messages/:id/read", async (c) => {
  try { return c.json(ok(await service(c).markMessageRead(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

async function upload(c: Context<{ Bindings: Env; Variables: Variables }>, type: "student_card" | "ghana_card") {
  try {
    const file = (await c.req.formData()).get("file");
    if (!file || typeof file !== "object" || !("stream" in file)) throw new Error("file is required");
    return c.json(ok(await service(c).uploadIdentityDocument(c.get("authUser"), type, file)), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
}
