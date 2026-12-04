import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Env } from "../types/bindings";
import type { AuthUser } from "../auth/context";
import { requireAuth, requirePermission, requireRole, requireStaff } from "../middleware/auth.middleware";
import { hasPermission } from "../auth/permissions";
import { AdminRepository } from "../repositories/admin.repository";
import { AdminService } from "../services/admin.service";
import { CommandCentreService, readScope } from "../services/command-centre.service";
import { RefundService } from "../services/refund.service";
import { EnquiryService } from "../services/enquiry.service";
import { AuthRepository } from "../repositories/auth.repository";
import { StaffTaskService, type ActivityView, type TaskSubjectType } from "../services/staff-tasks.service";
import { asObject, intField, pagination, stringField } from "../http/input";
import { error, listOk, ok } from "../http/responses";
import { routeError } from "../http/safe-error";
import { documentDownloadHeaders } from "../http/uploads";
import { adminWriteAbuseMiddleware } from "../middleware/admin-abuse.middleware";
import { internetAccessRoutes } from "./internet-access.routes";

type Variables = { authUser: AuthUser };
const routes = new Hono<{ Bindings: Env; Variables: Variables }>();
routes.use("*", requireAuth);
routes.use("*", requireStaff());
routes.use("*", adminWriteAbuseMiddleware);

function service(c: { env: Env }) {
  return new AdminService(new AdminRepository(c.env.DB), c.env.DOCUMENTS);
}

function enquiries(c: { env: Env }) {
  const repo = new AdminRepository(c.env.DB);
  return new EnquiryService(repo, new AuthRepository(c.env.DB), new StaffTaskService(repo));
}

function refunds(c: { env: Env }) {
  const repo = new AdminRepository(c.env.DB);
  return new RefundService(repo, new AdminService(repo, c.env.DOCUMENTS));
}

function centre(c: { env: Env }) {
  return new CommandCentreService(new AdminRepository(c.env.DB));
}

function taskService(c: { env: Env }) {
  return new StaffTaskService(new AdminRepository(c.env.DB));
}

async function touch(c: { env: Env }, subjects: Array<{ type: TaskSubjectType; id: number }>) {
  await taskService(c).syncMany(subjects);
}

function paged(result: { results: unknown[]; total: number; counts?: unknown }, p: { limit: number; offset: number }) {
  return { ok: true as const, data: result.results, pagination: { ...p, total: result.total }, ...(result.counts ? { counts: result.counts } : {}) };
}

async function body(c: { req: { json: () => Promise<unknown> } }) {
  return asObject(await c.req.json());
}

function handle(e: unknown) {
  return routeError(e);
}

function listRoute(path: string, table: string, permission = "admin:read") {
  routes.get(path, requirePermission(permission), async (c) => {
    const p = pagination(new URL(c.req.url));
    const search = new URL(c.req.url).searchParams.get("search") ?? undefined;
    const result = await service(c).list(table, p.limit, p.offset, search);
    return c.json(listOk((result.results ?? []) as unknown[], p));
  });
}

listRoute("/academic-sessions", "academic_sessions");
listRoute("/institutions", "institutions");
routes.get("/rooms", requirePermission("admin:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await service(c).listRoomsFiltered(p.limit, p.offset, url.searchParams.get("search"), url.searchParams.get("status"), url.searchParams.get("genderPolicy"));
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }, { counts: result.counts }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
listRoute("/room-rates", "room_rates");
listRoute("/lease-periods", "lease_periods");
listRoute("/rate-cards", "rate_cards");
routes.get("/residents", requirePermission("resident:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await service(c).listResidents(p.limit, p.offset, url.searchParams.get("search") ?? undefined, url.searchParams.get("status"));
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }, { counts: result.counts }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
// Staff uses joined users/staff/roles responses below.
listRoute("/roles", "roles");
routes.get("/applications", requirePermission("application:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await centre(c).listApplications({ ...readScope(url), status: url.searchParams.get("status"), queue: url.searchParams.get("queue"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/enquiries", requirePermission("application:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await enquiries(c).list(p.limit, p.offset, url.searchParams.get("search"), url.searchParams.get("status"));
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }, { counts: result.counts }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/enquiries/:id", requirePermission("application:read"), async (c) => {
  try { return c.json(ok(await enquiries(c).get(Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/enquiries/:id/status", requirePermission("application:write"), async (c) => {
  try {
    const input = await body(c);
    const updated = await enquiries(c).updateStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!, stringField(input, "note", false, 2000));
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/bookings", requirePermission("booking:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await centre(c).listBookings({ ...readScope(url), status: url.searchParams.get("status"), queue: url.searchParams.get("queue"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/allocations", requirePermission("allocation:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const sessionRaw = url.searchParams.get("academicSessionId");
    const unscoped = sessionRaw === "none";
    if (unscoped && url.searchParams.get("leasePeriodId")) throw new Error("Invalid scope: choose an academic session or an accommodation period, not both");
    const scope = unscoped ? { academicSessionId: null, leasePeriodId: null } : readScope(url);
    const result = await centre(c).listAllocations({ ...scope, unscoped, status: url.searchParams.get("status"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/payments", requirePermission("payment:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const bookingId=Number(url.searchParams.get("bookingId")??0);
    if(url.searchParams.has("bookingId")&&(!Number.isSafeInteger(bookingId)||bookingId<=0))throw new Error("Invalid booking scope");
    const result = await centre(c).listPayments({ bookingId:bookingId||undefined, ...readScope(url), status: url.searchParams.get("status"), queue: url.searchParams.get("queue"), method: url.searchParams.get("method"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/receipts", requirePermission("receipt:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await centre(c).listReceipts({ status: url.searchParams.get("status"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/dashboard", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).dashboard())));
routes.get("/dashboard/command-centre", async (c) => {
  try { return c.json(ok(await centre(c).commandCentre(c.get("authUser"), readScope(new URL(c.req.url))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/dashboard/occupancy/rooms", async (c) => {
  const role = c.get("authUser").role;
  if (!hasPermission(role, "allocation:read") && !hasPermission(role, "admin:read")) return c.json(error("Forbidden", "forbidden"), 403);
  try { return c.json(ok(await centre(c).occupancyRooms(readScope(new URL(c.req.url))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/activity/unread-count", async (c) => {
  try {
    await taskService(c).reconcile();
    return c.json(ok({ unreadCount: await taskService(c).unreadCount(c.get("authUser")) }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/activity", async (c) => {
  try {
    const url = new URL(c.req.url);
    const view = (url.searchParams.get("view") ?? "action_required") as ActivityView;
    if (!["action_required", "all", "completed"].includes(view)) throw new Error("Invalid activity view");
    const p = pagination(url);
    await taskService(c).reconcile();
    const result = await taskService(c).list(c.get("authUser"), view, p.limit, p.offset);
    return c.json({ ok: true, data: result.results, pagination: { ...p, total: result.total }, unreadCount: result.unreadCount });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/activity/:id/read", async (c) => {
  try { return c.json(ok(await taskService(c).markRead(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/workflows/:subjectType/:id", async (c) => {
  try { return c.json(ok(await centre(c).workflow(c.get("authUser"), c.req.param("subjectType"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/dashboard/overview", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).operationalOverview())));
routes.get("/dashboard/occupancy", requirePermission("admin:read"), async (c) => {
  const id = new URL(c.req.url).searchParams.get("academicSessionId");
  return c.json(ok(await service(c).occupancyReport(id ? Number(id) : null)));
});
routes.get("/dashboard/finance", requirePermission("payment:read"), async (c) => c.json(ok(await service(c).financialReport())));
routes.get("/dashboard/applications", requirePermission("application:read"), async (c) => {
  const id = new URL(c.req.url).searchParams.get("academicSessionId");
  return c.json(ok(await service(c).applicationBookingReport(id ? Number(id) : null)));
});
routes.get("/dashboard/maintenance", requirePermission("maintenance:read"), async (c) => c.json(ok(await service(c).maintenanceReport())));
routes.get("/dashboard/announcements", requirePermission("announcement:read"), async (c) => c.json(ok(await service(c).announcementReport())));

function reportFilters(url: URL) {
  return {
    academicSessionId: url.searchParams.get("academicSessionId") ? Number(url.searchParams.get("academicSessionId")) : null,
    dateFrom: url.searchParams.get("dateFrom"),
    dateTo: url.searchParams.get("dateTo"),
    status: url.searchParams.get("residentStatus"),
    bookingStatus: url.searchParams.get("bookingStatus")
  };
}

routes.get("/reports/overview", requirePermission("report:read"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportOverview({ academicSessionId: filters.academicSessionId })));
});
routes.get("/reports/occupancy", requirePermission("report:read"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportOccupancy({ academicSessionId: filters.academicSessionId })));
});
routes.get("/reports/residents", requirePermission("report:read"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportResidents({ status: filters.status, academicSessionId: filters.academicSessionId })));
});
routes.get("/reports/applications-bookings", requirePermission("report:read"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportApplicationsBookings({ academicSessionId: filters.academicSessionId, bookingStatus: filters.bookingStatus })));
});
routes.get("/reports/finance", requirePermission("report:finance"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportFinance({ academicSessionId: filters.academicSessionId, dateFrom: filters.dateFrom, dateTo: filters.dateTo })));
});
routes.get("/reports/outstanding", requirePermission("report:finance"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportOutstanding({ academicSessionId: filters.academicSessionId })));
});
routes.get("/reports/maintenance", requirePermission("report:read"), async (c) => {
  const filters = reportFilters(new URL(c.req.url));
  return c.json(ok(await service(c).reportMaintenance({ dateFrom: filters.dateFrom, dateTo: filters.dateTo })));
});

routes.get("/settings", requirePermission("settings:read"), async (c) => c.json(ok(await service(c).settingsOverview())));
routes.patch("/settings/general", requireRole("super_admin"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateGeneralSettings(c.get("authUser"), {
      organizationName: stringField(input, "organizationName", true, 160)!,
      adminPortalTitle: stringField(input, "adminPortalTitle", true, 160)!,
      residentPortalTitle: stringField(input, "residentPortalTitle", true, 160)!,
      supportEmail: stringField(input, "supportEmail", false, 160),
      supportPhone: stringField(input, "supportPhone", false, 64),
      addressText: stringField(input, "addressText", false, 500),
      defaultCurrency: stringField(input, "defaultCurrency", false, 3)
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/settings/application-availability", requireRole("super_admin"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateApplicationAvailability(c.get("authUser"), {
      status: stringField(input, "status")!,
      note: stringField(input, "note", false, 500),
      opensOn: stringField(input, "opensOn", false, 10)
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/settings/allocation-notice", requireRole("super_admin"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateAllocationNoticeDays(c.get("authUser"), intField(input, "days")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/settings/payment-confirmation", requireRole("super_admin"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updatePaymentConfirmationSettings(c.get("authUser"), {
      requirementType: stringField(input, "requirementType")!,
      fixedAmountMinor: intField(input, "fixedAmountMinor", false),
      percentageBasisPoints: intField(input, "percentageBasisPoints", false),
      currency: stringField(input, "currency", false, 3)
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/academic-sessions", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    const data = await service(c).createAcademicSession(c.get("authUser"), {
      code: stringField(input, "code")!,
      name: stringField(input, "name")!,
      startsOn: stringField(input, "startsOn", true, 32)!,
      endsOn: stringField(input, "endsOn", true, 32)!,
      status: stringField(input, "status", false) ?? undefined
    });
    return c.json(ok(data), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/academic-sessions/:id", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).get("academic_sessions", Number(c.req.param("id"))))));
routes.patch("/academic-sessions/:id/status", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateStatus(c.get("authUser"), "academic_sessions", Number(c.req.param("id")), stringField(input, "status")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/institutions", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createInstitution(c.get("authUser"), {
      code: stringField(input, "code")!,
      name: stringField(input, "name")!,
      status: stringField(input, "status", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/institutions/:id", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).get("institutions", Number(c.req.param("id"))))));
routes.patch("/institutions/:id/status", requirePermission("admin:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateStatus(c.get("authUser"), "institutions", Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/rooms", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createRoom(c.get("authUser"), {
      roomCode: stringField(input, "roomCode")!,
      roomName: stringField(input, "roomName", false),
      floor: stringField(input, "floor", false),
      capacity: intField(input, "capacity")!,
      genderPolicy: stringField(input, "genderPolicy", false) ?? undefined,
      status: stringField(input, "status", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/rooms/:id", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).room(Number(c.req.param("id"))))));
routes.patch("/rooms/:id/status", requirePermission("admin:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateStatus(c.get("authUser"), "rooms", Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/rooms/:id/capacity", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).changeRoomCapacity(c.get("authUser"), Number(c.req.param("id")), {
      capacity: intField(input, "capacity")!,
      reason: stringField(input, "reason")!
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/rooms/:roomId/beds", requirePermission("admin:read"), async (c) => {
  const p = pagination(new URL(c.req.url));
  const rows = await new AdminRepository(c.env.DB).all("SELECT * FROM beds WHERE room_id = ? ORDER BY label LIMIT ? OFFSET ?", Number(c.req.param("roomId")), p.limit, p.offset);
  return c.json(listOk((rows.results ?? []) as unknown[], p));
});
routes.post("/beds", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createBed(c.get("authUser"), {
      roomId: intField(input, "roomId")!,
      bedCode: stringField(input, "bedCode")!,
      label: stringField(input, "label")!,
      status: stringField(input, "status", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/beds/:id/status", requirePermission("admin:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateStatus(c.get("authUser"), "beds", Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/room-rates", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createRoomRate(c.get("authUser"), {
      roomId: intField(input, "roomId")!,
      academicSessionId: intField(input, "academicSessionId")!,
      rateCode: stringField(input, "rateCode")!,
      amountMinor: intField(input, "amountMinor")!,
      currency: stringField(input, "currency", false, 3) ?? undefined,
      status: stringField(input, "status", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/room-rates/:id/status", requirePermission("admin:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateStatus(c.get("authUser"), "room_rates", Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/lease-periods", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createLeasePeriod(c.get("authUser"), {
      kind: stringField(input, "kind")!,
      code: stringField(input, "code")!,
      name: stringField(input, "name")!,
      startsOn: stringField(input, "startsOn", true, 32)!,
      endsOn: stringField(input, "endsOn", true, 32)!,
      status: stringField(input, "status", false) ?? undefined,
      academicSessionId: intField(input, "academicSessionId", false),
      notes: stringField(input, "notes", false, 2000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/lease-periods/:id", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).get("lease_periods", Number(c.req.param("id"))))));
routes.patch("/lease-periods/:id", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateLeasePeriod(c.get("authUser"), Number(c.req.param("id")), {
      name: stringField(input, "name", false) ?? undefined,
      startsOn: stringField(input, "startsOn", false, 32) ?? undefined,
      endsOn: stringField(input, "endsOn", false, 32) ?? undefined,
      academicSessionId: Object.prototype.hasOwnProperty.call(input, "academicSessionId")
        ? intField(input, "academicSessionId", false)
        : undefined,
      notes: Object.prototype.hasOwnProperty.call(input, "notes")
        ? stringField(input, "notes", false, 2000)
        : undefined
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/lease-periods/:id/status", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateLeasePeriodStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/rate-cards", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createRateCard(c.get("authUser"), {
      leasePeriodId: intField(input, "leasePeriodId")!,
      occupancyCapacity: intField(input, "occupancyCapacity")!,
      rateCode: stringField(input, "rateCode")!,
      amountMinor: intField(input, "amountMinor")!,
      currency: stringField(input, "currency", false, 3) ?? undefined,
      packageMonths: intField(input, "packageMonths", false),
      status: stringField(input, "status", false) ?? undefined,
      effectiveFrom: stringField(input, "effectiveFrom", false, 32),
      effectiveTo: stringField(input, "effectiveTo", false, 32),
      notes: stringField(input, "notes", false, 2000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/rate-cards/resolve", requirePermission("admin:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const leasePeriodId = Number(url.searchParams.get("leasePeriodId"));
    const occupancyCapacity = Number(url.searchParams.get("occupancyCapacity"));
    const asOfDate = url.searchParams.get("asOfDate");
    return c.json(ok(await service(c).resolveActiveRateCard(leasePeriodId, occupancyCapacity, asOfDate)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/rate-cards/:id", requirePermission("admin:read"), async (c) => c.json(ok(await service(c).get("rate_cards", Number(c.req.param("id"))))));
routes.patch("/rate-cards/:id", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateRateCard(c.get("authUser"), Number(c.req.param("id")), {
      amountMinor: intField(input, "amountMinor", false) ?? undefined,
      packageMonths: Object.prototype.hasOwnProperty.call(input, "packageMonths")
        ? intField(input, "packageMonths", false)
        : undefined,
      effectiveFrom: Object.prototype.hasOwnProperty.call(input, "effectiveFrom")
        ? stringField(input, "effectiveFrom", false, 32)
        : undefined,
      effectiveTo: Object.prototype.hasOwnProperty.call(input, "effectiveTo")
        ? stringField(input, "effectiveTo", false, 32)
        : undefined,
      notes: Object.prototype.hasOwnProperty.call(input, "notes")
        ? stringField(input, "notes", false, 2000)
        : undefined
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/rate-cards/:id/status", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateRateCardStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});


routes.post("/residents", requirePermission("resident:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createResident(c.get("authUser"), {
      email: stringField(input, "email", false),
      phone: stringField(input, "phone", false),
      displayName: stringField(input, "displayName")!,
      // Optional; derived from institutionId (listed vs Other) when omitted.
      residentKind: stringField(input, "residentKind", false) ?? undefined,
      institutionId: intField(input, "institutionId", false),
      studentId: stringField(input, "studentId", false),
      ghanaCardNumber: stringField(input, "ghanaCardNumber", false),
      firstName: stringField(input, "firstName")!,
      lastName: stringField(input, "lastName")!,
      gender: stringField(input, "gender", false),
      status: stringField(input, "status", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/residents/:id", requirePermission("resident:read"), async (c) => c.json(ok(await service(c).getResident(Number(c.req.param("id"))))));
routes.post("/residents/:id/gender-correction", requirePermission("resident:gender_correct"), async (c) => {
  try {
    const input = await body(c);
    const result = await service(c).correctResidentGender(c.get("authUser"), Number(c.req.param("id")), {
      gender: input.gender,
      reasonCode: input.reasonCode,
      acknowledgeConflicts: input.acknowledgeConflicts === true
    });
    if (!result.applied) {
      return c.json({ ok: false, error: { code: "GENDER_CORRECTION_CONFLICTS", message: "Correction would leave active placements in single-gender rooms the resident is not eligible for. Review and acknowledge to apply and flag them." }, data: result }, 409);
    }
    return c.json(ok(result));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/gender-placement-conflicts", requirePermission("allocation:read"), async (c) => c.json(ok(await service(c).genderPlacementConflicts())));

routes.get("/staff", requirePermission("staff:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await service(c).listStaff(p.limit, p.offset, url.searchParams.get("search") ?? undefined);
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }, { counts: result.counts }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/staff", requireRole("super_admin"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createStaff(c.get("authUser"), {
      email: stringField(input, "email")!,
      username: stringField(input, "username")!,
      phone: stringField(input, "phone", false),
      displayName: stringField(input, "displayName")!,
      roleId: intField(input, "roleId")!,
      staffCode: stringField(input, "staffCode")!,
      jobTitle: stringField(input, "jobTitle", false),
      password: stringField(input, "password", false) ?? undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/staff/:id", requirePermission("staff:read"), async (c) => c.json(ok(await service(c).staffMember(Number(c.req.param("id"))))));
routes.patch("/staff/:id/status", requireRole("super_admin"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).changeStaffStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/staff/:id/role", requireRole("super_admin"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).changeStaffRole(c.get("authUser"), Number(c.req.param("id")), intField(input, "roleId")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/staff/:id/account-status", requireRole("super_admin"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).changeStaffAccountStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/staff/:id/reset-password", requireRole("super_admin"), async (c) => {
  try { return c.json(ok(await service(c).resetStaffPassword(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/room-types", requirePermission("admin:read"), async (c) => {
  const rows = await service(c).listRoomTypes();
  return c.json(ok(rows.results ?? []));
});
routes.post("/room-types", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createRoomType(c.get("authUser"), {
      code: stringField(input, "code")!,
      name: stringField(input, "name")!,
      description: stringField(input, "description", false, 500)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/room-types/:id/status", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).updateRoomTypeStatus(c.get("authUser"), Number(c.req.param("id")), stringField(input, "status")!)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/applications", requirePermission("application:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createApplication(c.get("authUser"), {
      residentId: intField(input, "residentId")!,
      academicSessionId: intField(input, "academicSessionId", false),
      leasePeriodId: intField(input, "leasePeriodId", false),
      notes: stringField(input, "notes", false, 2000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/applications/legacy-document-reviews",requirePermission("application:read"),async(c)=>{
 try{return c.json(ok((await new AdminRepository(c.env.DB).all(`SELECT a.id,a.application_number,r.first_name,r.last_name,lr.status
 FROM legacy_document_reviews lr JOIN applications a ON a.id=lr.application_id JOIN residents r ON r.id=a.resident_id WHERE lr.status='needs_review' ORDER BY a.id`)).results??[]));}
 catch(e){const h=handle(e);return c.json(h.body,h.status);}
});
routes.post("/applications/:id/legacy-document-review",requirePermission("application:write"),async(c)=>{
 try{const input=await body(c);return c.json(ok(await service(c).completeLegacyDocumentReview(c.get("authUser"),Number(c.req.param("id")),stringField(input,"reason",true,2000)!)));}
 catch(e){const h=handle(e);return c.json(h.body,h.status);}
});
routes.get("/applications/:id", requirePermission("application:read"), async (c) => c.json(ok(await service(c).applicationReviewDetails(Number(c.req.param("id"))))));
routes.patch("/applications/:id/status", requirePermission("application:write"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateApplicationStatus(c.get("authUser"), id, stringField(input, "status")! as never, stringField(input, "notes", false, 2000));
    await touch(c, [{ type: "application", id }]);
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/bookings", requirePermission("booking:write"), async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createBooking(c.get("authUser"), {
      applicationId: intField(input, "applicationId")!,
      roomId: intField(input, "roomId")!,
      expiresAt: stringField(input, "expiresAt", false, 64)
    }) as { id?: number } | null;
    if (created?.id) await touch(c, [{ type: "booking", id: Number(created.id) }]);
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/bookings/from-rate-card", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createBookingFromRateCard(c.get("authUser"), {
      applicationId: intField(input, "applicationId")!,
      roomTypeId: intField(input,"roomTypeId",false),
      roomId: intField(input, "roomId", false),
      leasePeriodId: intField(input, "leasePeriodId")!,
      occupancyCapacity: intField(input, "occupancyCapacity", false) ?? undefined,
      maintenanceFeeMinor: intField(input, "maintenanceFeeMinor", false),
      agreedAmountMinor: intField(input, "agreedAmountMinor", false),
      overrideReason: stringField(input, "overrideReason", false, 2000),
      startsOn: stringField(input, "startsOn", false, 32),
      endsOn: stringField(input, "endsOn", false, 32),
      expiresAt: stringField(input, "expiresAt", false, 64),
      paymentRequirementType: stringField(input, "paymentRequirementType", false),
      paymentFixedAmountMinor: intField(input, "paymentFixedAmountMinor", false),
      paymentPercentageBasisPoints: intField(input, "paymentPercentageBasisPoints", false),
      priorBookingId: intField(input, "priorBookingId", false)
    });
    const bookingId = Number((created as { booking?: { id?: number } }).booking?.id);
    if (bookingId) await touch(c, [{ type: "booking", id: bookingId }, { type: "application", id: intField(input, "applicationId")! }]);
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/bookings/:id", requirePermission("booking:read"), async (c) => c.json(ok(await service(c).get("bookings", Number(c.req.param("id"))))));
routes.get("/bookings/:id/agreement", requirePermission("booking:read"), async (c) => {
  try { return c.json(ok(await service(c).getBookingAgreement(Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/bookings/:id/agreement", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).overrideBookingAgreementTerms(c.get("authUser"), Number(c.req.param("id")), {
      totalAmountMinor: intField(input, "totalAmountMinor", false) ?? undefined,
      maintenanceFeeMinor: Object.prototype.hasOwnProperty.call(input, "maintenanceFeeMinor")
        ? intField(input, "maintenanceFeeMinor", false)
        : undefined,
      startsOn: Object.prototype.hasOwnProperty.call(input, "startsOn")
        ? stringField(input, "startsOn", false, 32)
        : undefined,
      endsOn: Object.prototype.hasOwnProperty.call(input, "endsOn")
        ? stringField(input, "endsOn", false, 32)
        : undefined,
      paymentRequirementType: Object.prototype.hasOwnProperty.call(input, "paymentRequirementType")
        ? stringField(input, "paymentRequirementType", false)
        : undefined,
      paymentFixedAmountMinor: Object.prototype.hasOwnProperty.call(input, "paymentFixedAmountMinor")
        ? intField(input, "paymentFixedAmountMinor", false)
        : undefined,
      paymentPercentageBasisPoints: Object.prototype.hasOwnProperty.call(input, "paymentPercentageBasisPoints")
        ? intField(input, "paymentPercentageBasisPoints", false)
        : undefined,
      overrideReason: stringField(input, "overrideReason", true, 2000)!
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/bookings/:id/payment-policy", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    const authorizedRaw = input.partialPaymentAuthorized;
    if (typeof authorizedRaw !== "boolean") throw new Error("partialPaymentAuthorized must be a boolean");
    return c.json(ok(await service(c).setBookingPaymentPolicy(c.get("authUser"), Number(c.req.param("id")), {
      partialPaymentAuthorized: authorizedRaw,
      paymentRequirementType: Object.prototype.hasOwnProperty.call(input, "paymentRequirementType")
        ? stringField(input, "paymentRequirementType", false)
        : undefined,
      paymentFixedAmountMinor: Object.prototype.hasOwnProperty.call(input, "paymentFixedAmountMinor")
        ? intField(input, "paymentFixedAmountMinor", false)
        : undefined,
      paymentPercentageBasisPoints: Object.prototype.hasOwnProperty.call(input, "paymentPercentageBasisPoints")
        ? intField(input, "paymentPercentageBasisPoints", false)
        : undefined,
      reason: stringField(input, "reason", true, 2000)!
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/bookings/:id/renew", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).renewBooking(c.get("authUser"), Number(c.req.param("id")), {
      roomId: intField(input, "roomId")!,
      leasePeriodId: intField(input, "leasePeriodId")!,
      occupancyCapacity: intField(input, "occupancyCapacity", false) ?? undefined,
      maintenanceFeeMinor: intField(input, "maintenanceFeeMinor", false),
      agreedAmountMinor: intField(input, "agreedAmountMinor", false),
      overrideReason: stringField(input, "overrideReason", false, 2000),
      startsOn: stringField(input, "startsOn", false, 32),
      endsOn: stringField(input, "endsOn", false, 32),
      expiresAt: stringField(input, "expiresAt", false, 64),
      reason: stringField(input, "reason", false, 2000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/bookings/:id/extend", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    const extendAllocation = Object.prototype.hasOwnProperty.call(input, "extendAllocation")
      ? Boolean(input.extendAllocation)
      : undefined;
    return c.json(ok(await service(c).extendBookingAgreement(c.get("authUser"), Number(c.req.param("id")), {
      endsOn: stringField(input, "endsOn", true, 32)!,
      totalAmountMinor: intField(input, "totalAmountMinor", false) ?? undefined,
      maintenanceFeeMinor: Object.prototype.hasOwnProperty.call(input, "maintenanceFeeMinor")
        ? intField(input, "maintenanceFeeMinor", false)
        : undefined,
      reason: stringField(input, "reason", true, 2000)!,
      extendAllocation
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/bookings/:id/status", async (c) => {
  try {
    const input = await body(c);
    const status = stringField(input, "status")!;
    const permission = status === "confirmed" ? "booking:confirm" : "booking:write";
    if (!hasPermission(c.get("authUser").role, permission)) return c.json(error("Forbidden", "forbidden"), 403);
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateBookingStatus(c.get("authUser"), id, status as never);
    await touch(c, [{ type: "booking", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/bookings/:id/payment-summary", requirePermission("booking:read"), async (c) => {
  try { return c.json(ok(await service(c).bookingPaymentSummary(Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/availability", requirePermission("allocation:read"), async (c) => {
  const url = new URL(c.req.url);
  const bookingId = url.searchParams.get("bookingId") ? Number(url.searchParams.get("bookingId")) : null;
  const startsOn = url.searchParams.get("startsOn");
  const endsOnParam = url.searchParams.get("endsOn");
  const sessionId = url.searchParams.get("academicSessionId") ? Number(url.searchParams.get("academicSessionId")) : null;
  const residentId = url.searchParams.get("residentId") ? Number(url.searchParams.get("residentId")) : null;
  try {
    if (bookingId) {
      if (!startsOn) throw new Error("startsOn is required for agreement availability");
      return c.json(ok(await service(c).availabilityForAgreement(
        bookingId,
        startsOn,
        endsOnParam === null || endsOnParam === "" ? null : endsOnParam,
      )));
    }
    if (!sessionId) throw new Error("academicSessionId or bookingId is required");
    return c.json(ok(await service(c).availability(sessionId, residentId)));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/allocations", requirePermission("allocation:write"), async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createAllocation(c.get("authUser"), {
      bookingId: intField(input, "bookingId")!,
      bedId: intField(input, "bedId")!,
      startsOn: stringField(input, "startsOn", true, 32)!,
      endsOn: stringField(input, "endsOn", false, 32),
      notes: stringField(input, "notes", false, 2000),
      residentId: intField(input, "residentId", false),
      academicSessionId: intField(input, "academicSessionId", false),
    }) as { id?: number; booking_id?: number } | null;
    const subjects: Array<{ type: TaskSubjectType; id: number }> = [];
    if (created?.id) subjects.push({ type: "allocation", id: Number(created.id) });
    if (created?.booking_id) subjects.push({ type: "booking", id: Number(created.booking_id) });
    if (subjects.length) await touch(c, subjects);
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/allocations/:id", requirePermission("allocation:read"), async (c) => c.json(ok(await service(c).get("allocations", Number(c.req.param("id"))))));
routes.post("/allocations/:id/transfer", requirePermission("allocation:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).transferAllocation(c.get("authUser"), Number(c.req.param("id")), {
      destinationBedId: intField(input, "destinationBedId")!,
      startsOn: stringField(input, "startsOn", true, 32)!,
      endsOn: stringField(input, "endsOn", false, 32),
      notes: stringField(input, "notes", false, 2000)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/allocations/:id/cross-room-transfer", requirePermission("admin:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).crossRoomTransferAllocation(c.get("authUser"), Number(c.req.param("id")), {
      destinationBedId: intField(input, "destinationBedId")!,
      startsOn: stringField(input, "startsOn", true, 32)!,
      endsOn: stringField(input, "endsOn", false, 32),
      notes: stringField(input, "notes", false, 2000),
      reason: stringField(input, "reason", true, 2000)!,
      agreedAmountMinor: intField(input, "agreedAmountMinor", false) ?? undefined,
      maintenanceFeeMinor: Object.prototype.hasOwnProperty.call(input, "maintenanceFeeMinor")
        ? intField(input, "maintenanceFeeMinor", false)
        : undefined
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/allocations/:id/confirm-departure", requirePermission("allocation:write"), async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).confirmAllocationDeparture(c.get("authUser"), id);
    await touch(c, [{ type: "allocation", id }]);
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.patch("/allocations/:id/status", requirePermission("allocation:write"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateAllocationStatus(c.get("authUser"), id, stringField(input, "status")! as never);
    await touch(c, [{ type: "allocation", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.post("/payments", requirePermission("payment:write"), async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createPayment(c.get("authUser"), {
      bookingId: intField(input, "bookingId")!,
      residentId: intField(input, "residentId")!,
      amountMinor: intField(input, "amountMinor")!,
      currency: stringField(input, "currency", false, 3) ?? undefined,
      method: stringField(input, "method")!,
      paidAt: stringField(input, "paidAt", false, 64),
      notes: stringField(input, "notes", false, 2000),
      historicalSettlementReason: stringField(input, "historicalSettlementReason", false, 2000)
    }) as { id?: number } | null;
    if (created?.id) await touch(c, [{ type: "payment", id: Number(created.id) }]);
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/payments/:id", requirePermission("payment:read"), async (c) => c.json(ok(await service(c).get("payments", Number(c.req.param("id"))))));
routes.patch("/payments/:id/status", async (c) => {
  try {
    const input = await body(c);
    const status = stringField(input, "status")!;
    // Reject requires payment:verify (same gate as the dedicated reject route). `refunded` keeps the
    // payment:verify gate and is then refused by the service: refunds must use POST /payments/:id/refund,
    // the single authoritative refund path (receipt void + booking payment-attention + audit).
    const permission = status === "rejected" || status === "refunded" ? "payment:verify" : "payment:write";
    if (!hasPermission(c.get("authUser").role, permission)) return c.json(error("Forbidden", "forbidden"), 403);
    const id = Number(c.req.param("id"));
    const updated = await service(c).updatePaymentStatus(c.get("authUser"), id, status as never, stringField(input, "notes", false, 2000));
    await touch(c, [{ type: "payment", id }]);
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/payments/:id/verify", requirePermission("payment:verify"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).verifyPayment(c.get("authUser"), id, stringField(input, "notes", false, 2000));
    await touch(c, [{ type: "payment", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/payments/:id/reject", requirePermission("payment:verify"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).updatePaymentStatus(c.get("authUser"), id, "rejected", stringField(input, "notes", false, 2000));
    await touch(c, [{ type: "payment", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
// Refund redesign milestone 2. Creating a refund is only possible here (the status endpoint refuses
// `refunded`); approval/rejection/cancellation/payout live under /refunds/:id/*.
routes.post("/payments/:id/refund", requirePermission("refund:request"), async (c) => {
  try {
    const input = await body(c);
    // `reason` is preferred; `notes` is accepted for backward compatibility with existing clients.
    const reason = stringField(input, "reason", false, 2000) ?? stringField(input, "notes", false, 2000);
    const paymentId = Number(c.req.param("id"));
    const refund = await refunds(c).requestRefund(c.get("authUser"), paymentId, { amountMinor: intField(input, "amountMinor", false), reason, exceptional: input.exceptional === true }) as { id?: number };
    await touch(c, [{ type: "payment", id: paymentId }, ...(refund?.id ? [{ type: "refund" as const, id: Number(refund.id) }] : [])]);
    return c.json(ok(refund), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/payments/:id/refunds", requirePermission("refund:read"), async (c) => {
  try {
    const paymentId = Number(c.req.param("id"));
    const svc = refunds(c);
    return c.json(ok({ refundable: await svc.refundable(paymentId), refunds: await svc.listRefunds({ paymentId, limit: 200 }) }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/refunds", requirePermission("refund:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const status = url.searchParams.get("status");
    const rows = await refunds(c).listRefunds({ status, limit: p.limit, offset: p.offset });
    const total = await refunds(c).countRefunds({ status });
    return c.json({ ok: true, data: rows, pagination: { ...p, total } });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/refunds/:id", requirePermission("refund:read"), async (c) => {
  try { return c.json(ok(await refunds(c).refund(Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/refunds/:id/approve", requirePermission("refund:approve"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await refunds(c).approveRefund(c.get("authUser"), id, stringField(input, "note", false, 2000));
    await touch(c, [{ type: "refund", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/refunds/:id/reject", requirePermission("refund:approve"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await refunds(c).rejectRefund(c.get("authUser"), id, stringField(input, "note", false, 2000));
    await touch(c, [{ type: "refund", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/refunds/:id/cancel", requirePermission("refund:request"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await refunds(c).cancelRefund(c.get("authUser"), id, stringField(input, "note", false, 2000));
    await touch(c, [{ type: "refund", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/refunds/:id/payout", requirePermission("refund:payout"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await refunds(c).payoutRefund(c.get("authUser"), id, { method: stringField(input, "method", false, 32), reference: stringField(input, "reference", false, 120) });
    await touch(c, [{ type: "refund", id }]);
    return c.json(ok(updated));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/credit-notes", requirePermission("credit_note:read"), async (c) => {
  const p = pagination(new URL(c.req.url));
  return c.json(ok(await refunds(c).listCreditNotes({ limit: p.limit, offset: p.offset })));
});
routes.get("/credit-notes/:id", requirePermission("credit_note:read"), async (c) => {
  try { return c.json(ok(await refunds(c).creditNote(Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/reports/refunds", requirePermission("report:finance"), async (c) => {
  try {
    const url = new URL(c.req.url);
    return c.json(ok(await refunds(c).reportRefunds({ dateFrom: url.searchParams.get("dateFrom"), dateTo: url.searchParams.get("dateTo"), status: url.searchParams.get("status") })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/payments/:id/slip", requirePermission("payment:write"), async (c) => {
  try {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!file || typeof file !== "object" || !("stream" in file)) throw new Error("file is required");
    return c.json(ok(await service(c).uploadPaymentSlip(c.get("authUser"), Number(c.req.param("id")), file)), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/payments/:id/slip/content", requirePermission("payment:read"), async (c) => {
  try {
    const result = await service(c).paymentSlipContent(c.get("authUser"), Number(c.req.param("id")));
    const filename = String(result.document.original_filename ?? "payment-slip");
    return new Response(result.object.body, { headers: documentDownloadHeaders(filename, result.document.content_type) });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/payments/:id/receipt", requirePermission("receipt:write"), async (c) => {
  try { return c.json(ok(await service(c).issueReceipt(c.get("authUser"), Number(c.req.param("id")))), 201); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/receipts/:id/pdf", requirePermission("receipt:read"), async (c) => {
  try {
    const result = await service(c).receiptPdfContent(c.get("authUser"), Number(c.req.param("id")));
    const filename = String(result.document.original_filename ?? "receipt.pdf");
    return new Response(result.object.body, { headers: documentDownloadHeaders(filename, result.document.content_type) });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/receipts/:id", requirePermission("receipt:read"), async (c) => c.json(ok(await service(c).receipt(Number(c.req.param("id"))))));
routes.post("/receipts/:id/void", requirePermission("receipt:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).voidReceipt(c.get("authUser"), Number(c.req.param("id")), stringField(input, "reason", false, 1000)))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/payment-instructions", requirePermission("settings:read"), async(c)=> {
 try{return c.json(ok((await new AdminRepository(c.env.DB).all("SELECT method,title,instructions,enabled,updated_at FROM payment_instructions ORDER BY method")).results??[]));}
 catch(e){const h=handle(e);return c.json(h.body,h.status);}
});
routes.put("/payment-instructions/:method",requirePermission("admin:write"),async(c)=>{
 try{
  const input=await body(c);const method=c.req.param("method")??"";
  if(!["cash","bank_transfer","mobile_money","card","other"].includes(method))throw new Error("Invalid payment method");
  if(typeof input.enabled!=="boolean")throw new Error("Invalid enabled value");
  const title=stringField(input,"title",true,120)!.trim();const instructions=stringField(input,"instructions",true,4000)!.trim();
  if(!title||!instructions)throw new Error("Payment instructions and title are required");
  const repo=new AdminRepository(c.env.DB);const actor=c.get("authUser");
  await repo.run(`INSERT INTO payment_instructions(method,title,instructions,enabled,updated_by_staff_id)
    VALUES(?,?,?,?,?) ON CONFLICT(method) DO UPDATE SET title=excluded.title,instructions=excluded.instructions,
    enabled=excluded.enabled,updated_by_staff_id=excluded.updated_by_staff_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`,method,title,instructions,input.enabled?1:0,actor.staffId);
  await repo.audit(actor.id,actor.staffId,"admin.payment_instructions.updated","payment_instructions",null,{method,enabled:input.enabled});
  return c.json(ok({method,enabled:input.enabled}));
 }catch(e){const h=handle(e);return c.json(h.body,h.status);}
});
routes.get("/documents", requirePermission("document:read"), async (c) => {
  try {
    const allowGhana = hasPermission(c.get("authUser").role, "document:ghana_card");
    return c.json(ok(await service(c).listIdentityDocuments(c.get("authUser"), allowGhana)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/documents/:id", requirePermission("document:read"), async (c) => {
  try {
    const allowGhana = hasPermission(c.get("authUser").role, "document:ghana_card");
    return c.json(ok(await service(c).identityDocument(c.get("authUser"), Number(c.req.param("id")), allowGhana)));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/documents/:id/content", requirePermission("document:read"), async (c) => {
  try {
    const allowGhana = hasPermission(c.get("authUser").role, "document:ghana_card");
    const result = await service(c).identityDocumentContent(c.get("authUser"), Number(c.req.param("id")), allowGhana);
    const filename = String(result.document.original_filename ?? "document");
    return new Response(result.object.body, { headers: documentDownloadHeaders(filename, result.document.content_type as string | null) });
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/documents/:id/history", requirePermission("document:read"), async (c) => {
  try { return c.json(ok((await service(c).documentHistory(c.get("authUser"), Number(c.req.param("id")))).results ?? [])); }
  catch (e) { const h=handle(e); return c.json(h.body,h.status); }
});
routes.post("/documents/:id/verify", requirePermission("document:write"), async (c) => {
  try { return c.json(ok(await service(c).updateIdentityDocumentStatus(c.get("authUser"), Number(c.req.param("id")), "verified"))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/documents/:id/reject", requirePermission("document:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateIdentityDocumentStatus(c.get("authUser"), Number(c.req.param("id")), "rejected", stringField(input, "reason", true, 1000)))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/maintenance", requirePermission("maintenance:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await centre(c).listMaintenance({ status: url.searchParams.get("status"), priority: url.searchParams.get("priority"), search: url.searchParams.get("search"), ...p });
    return c.json(paged(result, p));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/maintenance/:id", requirePermission("maintenance:read"), async (c) => c.json(ok(await service(c).get("maintenance_requests", Number(c.req.param("id"))))));
routes.post("/maintenance", requirePermission("maintenance:create"), async (c) => {
  try {
    const input = await body(c);
    const created = await service(c).createMaintenance(c.get("authUser"), {
      residentId: intField(input, "residentId", false),
      roomId: intField(input, "roomId", false),
      bedId: intField(input, "bedId", false),
      category: stringField(input, "category")!,
      priority: stringField(input, "priority", false) ?? undefined,
      title: stringField(input, "title")!,
      description: stringField(input, "description", false, 2000)
    }) as { id?: number } | null;
    if (created?.id) await touch(c, [{ type: "maintenance", id: Number(created.id) }]);
    return c.json(ok(created), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/maintenance/:id/assign", requirePermission("maintenance:assign"), async (c) => {
  try {
    const input = await body(c);
    const id = Number(c.req.param("id"));
    const updated = await service(c).assignMaintenance(c.get("authUser"), id, intField(input, "staffId")!);
    await touch(c, [{ type: "maintenance", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/maintenance/:id/start", requirePermission("maintenance:update"), async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateMaintenanceStatus(c.get("authUser"), id, "in_progress");
    await touch(c, [{ type: "maintenance", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/maintenance/:id/resolve", requirePermission("maintenance:resolve"), async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateMaintenanceStatus(c.get("authUser"), id, "resolved");
    await touch(c, [{ type: "maintenance", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/maintenance/:id/close", requirePermission("maintenance:close"), async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateMaintenanceStatus(c.get("authUser"), id, "closed");
    await touch(c, [{ type: "maintenance", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/maintenance/:id/cancel", requirePermission("maintenance:update"), async (c) => {
  try {
    const id = Number(c.req.param("id"));
    const updated = await service(c).updateMaintenanceStatus(c.get("authUser"), id, "cancelled");
    await touch(c, [{ type: "maintenance", id }]);
    return c.json(ok(updated));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/announcements", requirePermission("announcement:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await service(c).listAnnouncements(p.limit, p.offset, url.searchParams.get("search") ?? undefined, url.searchParams.get("status"), url.searchParams.get("severity"));
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/announcements", requirePermission("announcement:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createAnnouncement(c.get("authUser"), {
      title: stringField(input, "title")!,
      body: stringField(input, "body", true, 5000)!,
      audience: stringField(input, "audience", false) ?? undefined,
      severity: stringField(input, "severity", false) ?? undefined,
      channels: Array.isArray(input.channels) ? input.channels.map(String) : undefined,
      startsAt: stringField(input, "startsAt", false, 64),
      expiresAt: stringField(input, "expiresAt", false, 64)
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/announcements/:id", requirePermission("announcement:read"), async (c) => c.json(ok(await service(c).announcement(Number(c.req.param("id"))))));
routes.patch("/announcements/:id", requirePermission("announcement:write"), async (c) => {
  try { const input = await body(c); return c.json(ok(await service(c).updateAnnouncement(c.get("authUser"), Number(c.req.param("id")), { title: stringField(input, "title", false), body: stringField(input, "body", false, 5000), audience: stringField(input, "audience", false), severity: stringField(input, "severity", false), channels: Array.isArray(input.channels) ? input.channels.map(String) : undefined, startsAt: stringField(input, "startsAt", false, 64), expiresAt: stringField(input, "expiresAt", false, 64) }))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/announcements/:id/publish", requirePermission("announcement:publish"), async (c) => {
  try {
    const input = await body(c);
    const ann = await service(c).announcement(Number(c.req.param("id"))) as Record<string, unknown> & { channels?: string[] };
    const hasExternal = (ann.channels ?? []).some((channel) => channel === "sms" || channel === "email");
    if (hasExternal && !hasPermission(c.get("authUser").role, "announcement:external_delivery")) return c.json(error("Forbidden", "forbidden"), 403);
    return c.json(ok(await service(c).publishAnnouncement(c.get("authUser"), Number(c.req.param("id")), { confirmHighAlert: Boolean(input.confirmHighAlert), idempotencyKey: stringField(input, "idempotencyKey", false, 128) ?? undefined })));
  }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/announcements/:id/expire", requirePermission("announcement:publish"), async (c) => {
  try { return c.json(ok(await service(c).updateAnnouncementStatus(c.get("authUser"), Number(c.req.param("id")), "expired"))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/announcements/:id/archive", requirePermission("announcement:write"), async (c) => {
  try { return c.json(ok(await service(c).updateAnnouncementStatus(c.get("authUser"), Number(c.req.param("id")), "archived"))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/messages", requirePermission("message:read"), async (c) => {
  try {
    const url = new URL(c.req.url);
    const p = pagination(url);
    const result = await service(c).listMessages(p.limit, p.offset, {
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status"),
      targetType: url.searchParams.get("targetType"),
      channel: url.searchParams.get("channel")
    });
    return c.json(listOk((result.results ?? []) as unknown[], { ...p, total: result.total }, { counts: result.counts }));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/messages/preview", requirePermission("message:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).previewMessageTarget({
      targetType: stringField(input, "targetType")!,
      targetIds: Array.isArray(input.targetIds) ? input.targetIds.map(Number) : undefined,
      group: stringField(input, "group", false),
      academicSessionId: intField(input, "academicSessionId", false),
      staffRoleCodes: Array.isArray(input.staffRoleCodes) ? input.staffRoleCodes.map(String) : undefined,
      staffIds: Array.isArray(input.staffIds) ? input.staffIds.map(Number) : undefined
    })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/messages", requirePermission("message:write"), async (c) => {
  try {
    const input = await body(c);
    return c.json(ok(await service(c).createMessage(c.get("authUser"), {
      subject: stringField(input, "subject", true, 200)!,
      body: stringField(input, "body", true, 5000)!,
      targetType: stringField(input, "targetType")!,
      targetIds: Array.isArray(input.targetIds) ? input.targetIds.map(Number) : undefined,
      group: stringField(input, "group", false),
      academicSessionId: intField(input, "academicSessionId", false),
      staffRoleCodes: Array.isArray(input.staffRoleCodes) ? input.staffRoleCodes.map(String) : undefined,
      staffIds: Array.isArray(input.staffIds) ? input.staffIds.map(Number) : undefined,
      channels: Array.isArray(input.channels) ? input.channels.map(String) : ["portal"]
    })), 201);
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.get("/messages/:id", requirePermission("message:read"), async (c) => c.json(ok(await service(c).message(Number(c.req.param("id")), hasPermission(c.get("authUser").role, "message:read")))));
routes.post("/messages/:id/send", requirePermission("message:send"), async (c) => {
  try {
    const input = await body(c);
    const msg = await service(c).message(Number(c.req.param("id"))) as Record<string, unknown> & { channels?: string[] };
    if ((msg.channels ?? []).some((channel) => channel === "sms" || channel === "email") && !hasPermission(c.get("authUser").role, "message:external_delivery")) return c.json(error("Forbidden", "forbidden"), 403);
    return c.json(ok(await service(c).sendMessage(c.get("authUser"), Number(c.req.param("id")), { idempotencyKey: stringField(input, "idempotencyKey", true, 128)! })));
  } catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});
routes.post("/messages/:id/archive", requirePermission("message:write"), async (c) => {
  try { return c.json(ok(await service(c).archiveMessage(c.get("authUser"), Number(c.req.param("id"))))); }
  catch (e) { const h = handle(e); return c.json(h.body, h.status); }
});

routes.get("/audit-logs", requirePermission("audit:read"), async (c) => {
  const url = new URL(c.req.url);
  const p = pagination(url);
  const result = await service(c).auditLogs(c.get("authUser"), {
    search: url.searchParams.get("search"),
    action: url.searchParams.get("action"),
    entityType: url.searchParams.get("entityType"),
    actorUserId: url.searchParams.get("actorUserId") ? Number(url.searchParams.get("actorUserId")) : null,
    actorStaffId: url.searchParams.get("actorStaffId") ? Number(url.searchParams.get("actorStaffId")) : null,
    dateFrom: url.searchParams.get("dateFrom"),
    dateTo: url.searchParams.get("dateTo")
  }, p.limit, p.offset);
  return c.json({ ...listOk((result.results ?? []) as unknown[], p), pagination: { ...p, total: result.total } });
});
routes.get("/audit-logs/:id", requirePermission("audit:read"), async (c) => c.json(ok(await service(c).auditLog(c.get("authUser"), Number(c.req.param("id"))))));

routes.route("/", internetAccessRoutes);

export const adminRoutes = routes;
