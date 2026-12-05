/** Schema-independent staging maintenance/rollback artifact. No application handlers or jobs. */
import { Hono } from "hono";
import type { Env } from "./types/bindings";
import { maintenanceGate } from "./maintenance";
import { corsMiddleware } from "./middleware/cors.middleware";
import { securityHeadersMiddleware } from "./middleware/security-headers.middleware";
const app = new Hono<{ Bindings: Env }>();
app.use("*", corsMiddleware);
app.use("*", securityHeadersMiddleware);
app.use("*", async (c, next) => {
  c.env = { ...c.env, MAINTENANCE_MODE: "1" };
  return maintenanceGate(c, next);
});
app.all("*", (c) => c.json({ error: "Maintenance" }, 503));
export default Object.assign(app, { scheduled: async () => undefined });
