import { describe, expect, it, vi } from "vitest";
import { ArkeselSmsProvider } from "./arkesel-sms.provider";
import type { Env } from "../types/bindings";
const request = { phone: "0241234567", code: "fixture-only", expiresInMinutes: 10 };
function setup(overrides: Partial<Env> = {}, payload: unknown = { status: "success", data: [{ recipient: "233241234567", id: "fixture-message-id" }] }) {
  const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }));
  const env = { APP_ENV: "staging", ARKESEL_API_KEY: "fixture-key-not-real", ARKESEL_SENDER_ID: "TEST", STAGING_SMS_ALLOWED_RECIPIENTS: "+233241234567", STAGING_SMS_LIVE_UNTIL: new Date(Date.now() + 3600000).toISOString(), DB: { prepare: () => ({ first: async () => ({ active: 0 }) }) }, ...overrides } as unknown as Env;
  return { provider: ArkeselSmsProvider.fromEnv(env, fetcher as typeof fetch), fetcher };
}
describe("staging live OTP safety", () => {
  it("normalizes and sends only the approved destination inside its time window", async () => { const x=setup(); expect((await x.provider.sendOtp(request)).ok).toBe(true); expect(x.fetcher).toHaveBeenCalledTimes(1); });
  it.each([
    { STAGING_SMS_ALLOWED_RECIPIENTS: "" },
    { STAGING_SMS_ALLOWED_RECIPIENTS: "233201234567" },
    { STAGING_SMS_ALLOWED_RECIPIENTS: "not-a-phone" },
    { STAGING_SMS_LIVE_UNTIL: "" },
    { STAGING_SMS_LIVE_UNTIL: "invalid" },
    { STAGING_SMS_LIVE_UNTIL: "1970-01-01T00:00:00Z" },
    { STAGING_SMS_LIVE_UNTIL: "2099-01-01T00:00:00Z" },
  ])("fails closed without sending for missing, disallowed or expired policy %j", async policy => { const x=setup(policy); expect((await x.provider.sendOtp(request)).ok).toBe(false); expect(x.fetcher).not.toHaveBeenCalled(); });
  it("checks maintenance before dispatch even for an allowed phone", async () => { const x=setup({ MAINTENANCE_MODE: "1" }); await expect(x.provider.sendOtp(request)).rejects.toThrow(); expect(x.fetcher).not.toHaveBeenCalled(); });
  it("does not impose a staging-only policy on production configuration", async () => { const x=setup({ APP_ENV: "production", STAGING_SMS_ALLOWED_RECIPIENTS: "", STAGING_SMS_LIVE_UNTIL: "" }); expect((await x.provider.sendOtp(request)).ok).toBe(true); });
  it.each([null, {}, { status: "success", data: 42 }, { status: "success", data: [null] }, { status: "success", data: [{ id: "fixture-id", recipient: 42 }] }, { status: "success", data: [] }, { status: "success", data: [{ "invalid numbers": ["fixture"] }] }, { status: "success", data: [{ id: "fixture-id", recipient: "233201234567" }] }, { data: [{ id: "fixture-id" }] }])("never treats an incomplete/invalid 2xx payload as accepted %j", async payload => { const x=setup({},payload); expect((await x.provider.sendOtp(request)).ok).toBe(false); });
  it("accepts an explicit successful single-message object acknowledgement", async () => { const x=setup({}, { status: "success", data: { id: "fixture-message-id", recipient: "233241234567" } }); expect((await x.provider.sendOtp(request)).ok).toBe(true); });
});
