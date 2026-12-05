import { maintenanceGate, maintenanceActive } from "./maintenance";
import { Hono } from "hono";
import type { Env } from "./types/bindings";
import { healthRoutes } from "./routes/health.routes";
import { authRoutes } from "./routes/auth.routes";
import { adminRoutes } from "./routes/admin.routes";
import { publicRoutes } from "./routes/public.routes";
import { residentRoutes } from "./routes/resident.routes";
import { connectorRoutes } from "./routes/connector.routes";
import { stagingRoutes } from "./routes/staging.routes";
import { corsMiddleware } from "./middleware/cors.middleware";
import { securityHeadersMiddleware } from "./middleware/security-headers.middleware";
import { AdminRepository } from "./repositories/admin.repository";
import { runAllocationExpiry } from "./services/allocation-expiry";

const app = new Hono<{ Bindings: Env }>();

app.use("*", corsMiddleware);
app.use("*", securityHeadersMiddleware);
app.use("*", maintenanceGate);

app.get("/", (c) => {
  return c.json({
    ok: true,
    service: c.env.APP_NAME,
    environment: c.env.APP_ENV,
    endpoints: ["/health", "/health/db"]
  });
});

app.route("/", healthRoutes);
app.route("/public", publicRoutes);
app.route("/auth", authRoutes);
app.route("/admin", adminRoutes);
app.route("/resident", residentRoutes);
app.route("/connector", connectorRoutes);
app.route("/staging", stagingRoutes);

export async function scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
  if (await maintenanceActive(env)) return;
  const repo = new AdminRepository(env.DB);
  ctx.waitUntil(runAllocationExpiry(repo));
}

Object.assign(app, { scheduled });

export default app;
