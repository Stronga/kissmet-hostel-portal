import { Hono } from "hono";
import type { Env } from "../types/bindings";
import { clientIpFromRequest } from "../config/production-secrets";
import { asObject } from "../http/input";
import { routeError } from "../http/safe-error";
import { ok } from "../http/responses";
import { AdminRepository } from "../repositories/admin.repository";
import { AuthRepository } from "../repositories/auth.repository";
import { AdminService } from "../services/admin.service";
import { EnquiryService } from "../services/enquiry.service";
import { StaffTaskService } from "../services/staff-tasks.service";
import { readApplicationAvailability } from "../services/application-availability";

export const publicRoutes = new Hono<{ Bindings: Env }>();

publicRoutes.get("/institutions", async (c) => {
  const rows = await new AdminRepository(c.env.DB).all("SELECT code, name FROM institutions WHERE status = 'active' ORDER BY name");
  return c.json(ok(rows.results ?? []));
});

publicRoutes.get("/application-availability", async (c) => {
  const availability = await readApplicationAvailability(new AdminRepository(c.env.DB));
  return c.json(ok(availability));
});

publicRoutes.get("/announcements", async (c) => {
  const rows = await new AdminService(new AdminRepository(c.env.DB)).publicAnnouncements();
  return c.json(ok(rows.results ?? []));
});

publicRoutes.post("/enquiries", async (c) => {
  try {
    const repo = new AdminRepository(c.env.DB);
    const enquiries = new EnquiryService(repo, new AuthRepository(c.env.DB), new StaffTaskService(repo));
    const input = asObject(await c.req.json());
    const created = await enquiries.createPublic({
      name: input.name,
      email: input.email,
      phone: input.phone,
      preferredTerm: input.preferredTerm,
      message: input.message,
      website: input.website
    }, clientIpFromRequest(c.req.raw));
    return c.json(ok(created), 201);
  } catch (e) {
    const handled = routeError(e);
    return c.json(handled.body, handled.status);
  }
});
