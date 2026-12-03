import type { Context, Next } from "hono";
import type { Env } from "./types/bindings";
import { sha256Hex } from "./auth/crypto";

export const MAINTENANCE_MESSAGE = "Kissmet is temporarily unavailable for scheduled maintenance. Please try again shortly.";
export class MaintenanceError extends Error {
  constructor() { super(MAINTENANCE_MESSAGE); this.name = "MaintenanceError"; }
}

/** No cache: activation must be visible to the next request/job/side effect. */
export async function maintenanceActive(env: Env): Promise<boolean> {
  if (env.MAINTENANCE_MODE && env.MAINTENANCE_MODE !== "0") return true;
  try {
    const state = await env.DB.prepare("SELECT active FROM deployment_maintenance WHERE id=1").first<{ active: number }>();
    if (!state) return env.APP_ENV !== "local";
    return Number(state.active) !== 0;
  } catch {
    // Unmigrated developer fixtures remain usable. Staging/production fail closed.
    return env.APP_ENV !== "local";
  }
}
export async function assertMaintenanceInactive(env: Env) {
  if (await maintenanceActive(env)) throw new MaintenanceError();
}

/** Requests retain this wrapper even if the freeze activates after admission. */
export function maintenanceProtectedBucket(env: Env): R2Bucket {
  const mutators = new Set(["put", "delete", "createMultipartUpload"]);
  const protectUpload = (upload: R2MultipartUpload) => new Proxy(upload, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      return async (...args: unknown[]) => { await assertMaintenanceInactive(env); return value.apply(target, args); };
    }
  });
  return new Proxy(env.DOCUMENTS, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      if (key === "resumeMultipartUpload") return (...args: unknown[]) => protectUpload(value.apply(target, args));
      if (mutators.has(String(key))) return async (...args: unknown[]) => {
        await assertMaintenanceInactive(env);
        const result = await value.apply(target, args);
        return key === "createMultipartUpload" ? protectUpload(result) : result;
      };
      return value.bind(target);
    }
  });
}

async function verificationAuthorized(c: Context<{ Bindings: Env }>) {
  const secret = c.env.MAINTENANCE_VERIFICATION_KEY;
  const supplied = c.req.header("X-Maintenance-Verification-Key");
  if (!secret || secret.length < 32 || !supplied || supplied.length > 256) return false;
  const [expected, actual] = await Promise.all([sha256Hex(secret), sha256Hex(supplied)]);
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ actual.charCodeAt(index);
  return difference === 0;
}

/** Runs before auth, rate limits, audits, uploads, connector and application routes. */
export async function maintenanceGate(c: Context<{ Bindings: Env }>, next: Next) {
  const active = await maintenanceActive(c.env);
  c.header("Cache-Control", "no-store");
  if (c.req.method === "GET" && c.req.path === "/maintenance/status") {
    return c.json({ maintenance: active, message: active ? MAINTENANCE_MESSAGE : null });
  }
  if (c.req.method === "GET" && c.req.path === "/maintenance/verify") {
    if (!(await verificationAuthorized(c))) return c.json({ error: "Forbidden" }, 403);
    // Deliberately fixed SELECT/PRAGMA statements. No auth middleware or audit writes.
    const counts = await c.env.DB.prepare("SELECT (SELECT COUNT(*) FROM residents) residents, (SELECT COUNT(*) FROM applications) applications, (SELECT COUNT(*) FROM bookings) bookings, (SELECT COUNT(*) FROM payments) payments, (SELECT COUNT(*) FROM documents) documents, (SELECT COUNT(*) FROM allocations) allocations").first();
    const links = await c.env.DB.prepare("SELECT (SELECT COUNT(*) FROM bookings b LEFT JOIN applications a ON a.id=b.application_id WHERE b.application_id IS NOT NULL AND a.id IS NULL) orphan_booking_applications, (SELECT COUNT(*) FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.application_id IS NOT NULL AND a.id IS NULL) orphan_document_applications").first();
    const foreignKeys = await c.env.DB.prepare("PRAGMA foreign_key_check").all();
    return c.json({ maintenance: active, counts, links, foreignKeyViolations: foreignKeys.results.length });
  }
  if (!active) {
    if (c.env.DOCUMENTS) c.env = { ...c.env, DOCUMENTS: maintenanceProtectedBucket(c.env) };
    return next();
  }
  if (c.req.method === "GET" && c.req.path === "/health") {
    return c.json({ ok: true, service: c.env.APP_NAME, environment: c.env.APP_ENV, maintenance: true });
  }
  if (c.req.method === "GET" && c.req.path === "/health/db" && await verificationAuthorized(c)) {
    const result = await c.env.DB.prepare("SELECT 1 AS connected").first();
    return c.json({ ok: Boolean(result), maintenance: true });
  }
  c.header("Retry-After", "60");
  return c.json({ ok: false, error: { code: "DEPLOYMENT_MAINTENANCE", message: MAINTENANCE_MESSAGE } }, 503);
}
