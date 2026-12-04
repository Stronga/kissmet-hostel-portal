# Cycle 2A — live GET-only application authorization results, 4 December 2026

**13/13 approved GET checks PASS against the current live staging baseline. No established application authorization defect or remaining session/onboarding blocker in this matrix.** Stop for owner review. Overall release remains **NO-GO** until results are reviewed and separately approved; G1–G7 remain NOT AUTHORIZED. All PRs #47–#51 remain drafts.

## Scope, identity and authentication

Owner approved exact mappings: RECEPTION user 5 / staff 2 / cc2a.auth.reception, role reception only; RESIDENT_A user 2 / resident 1 / KSM-RES-0001, application 3 KSM-APP-0003; RESIDENT_B user 4 / resident 3 / KSM-RES-0003, application 4 KSM-APP-0004. No Resident 0002 authentication or access was performed during this test sequence.

Owner privately completed normal Reception first-login password change. Audit 107 confirms auth.staff.password_changed; must_change_password is now 0, without reset/elevation/replacement. The browser shows the Reception identity. Sole approved Cloudflare reviewer session was retained; no Access application, reviewer policy, DNS or infrastructure change. API calls used the existing API Bypass perimeter and the application's required normal Bearer authentication; no Access credential/cookie was copied into the runner. Access success is not counted as application authorization.

The bounded local verifier used existing normal /auth/staff/login, /auth/resident/request-otp and /auth/resident/verify-otp endpoints. Owner entered passwords/OTPs privately; application tokens stayed in process memory. No credentials, password hashes, OTP values, cookies, session tokens or lookup secrets are in repository evidence. Apart from these explicitly permitted authentication operations, HTTP probes were GET-only and restricted to the approved paths/IDs. No unrelated resident list or guessed ID was requested. Resident-to-Admin requests terminated with 403 and no data; no Admin collection was exposed.

## Exact result matrix

UTC timestamps and classifications below come from the sanitized verifier, with individual expected/actual comparison. Reception's successful checks from the first authenticated run were retained, not repeated to manufacture results. Resident rows are from the final corrected run. Identity controls verify actual user/role and staff/resident mappings; no 401 is counted as a permission denial.

| Pseudonymous actor | Approved method/path | Timestamp UTC | Expected / actual HTTP | Result and redacted response classification |
|---|---|---|---|---|
| RECEPTION | GET `/auth/me` | 2026-12-04T13:30:24.030346Z | 200 / 200 | PASS — identity user5/staff2; role reception; no private fields retained |
| RECEPTION | GET `/admin/academic-sessions?limit=1` | 2026-12-04T13:30:24.122195Z | 200 / 200 | PASS — permitted academic metadata list; values omitted |
| RECEPTION | GET `/admin/settings` | 2026-12-04T13:30:24.252966Z | 403 / 403 | PASS — safe forbidden response; no settings data |
| RESIDENT_A | GET `/auth/me` | 2026-12-04T13:41:58.383453Z | 200 / 200 | PASS — approved distinct Resident identity; private fields omitted |
| RESIDENT_A | GET `/resident/me` | 2026-12-04T13:41:58.821358Z | 200 / 200 | PASS — own approved Resident profile; private fields omitted |
| RESIDENT_A | GET `/admin/residents?limit=1` | 2026-12-04T13:41:59.118145Z | 403 / 403 | PASS — safe forbidden response; no Admin data |
| RESIDENT_A | GET `/resident/me/applications/3` | 2026-12-04T13:41:59.227754Z | 200 / 200 | PASS — approved own draft id/reference/status verified; owner mapping independently verified; response DTO omits resident_id by design |
| RESIDENT_A | GET `/resident/me/applications/4` | 2026-12-04T13:41:59.383991Z | 404 / 404 | PASS — safe Application not found; no other-Resident data |
| RESIDENT_B | GET `/auth/me` | 2026-12-04T13:43:13.678596Z | 200 / 200 | PASS — approved distinct Resident identity; private fields omitted |
| RESIDENT_B | GET `/resident/me` | 2026-12-04T13:43:13.819157Z | 200 / 200 | PASS — own approved Resident profile; private fields omitted |
| RESIDENT_B | GET `/admin/residents?limit=1` | 2026-12-04T13:43:14.006686Z | 403 / 403 | PASS — safe forbidden response; no Admin data |
| RESIDENT_B | GET `/resident/me/applications/4` | 2026-12-04T13:43:14.194221Z | 200 / 200 | PASS — approved own draft id/reference/status verified; owner mapping independently verified; response DTO omits resident_id by design |
| RESIDENT_B | GET `/resident/me/applications/3` | 2026-12-04T13:43:14.319333Z | 404 / 404 | PASS — safe Application not found; no other-Resident data |

Ownership pairing is complete for **both same IDs**: application 3 is 200 for A and safe 404 for B; application 4 is 200 for B and safe 404 for A. Own reads validate expected id/reference/Draft after the actor identity controls and independently verified database ownership mapping. Cross-owner bodies are restricted to the safe error shape containing Application not found, with no other-Resident data.

## Current-code verification and verifier correction provenance

`cloudflare/src/middleware/auth.middleware.ts` accepts authenticated Bearer sessions, checks active user/session/staff mappings and requires completed mandatory staff rotation before ordinary routes. `auth.routes.ts` GET /auth/me returns actual AuthUser. `auth/permissions.ts` gives Reception admin:read but not settings:read; admin.routes.ts applies permission checks to academic-sessions and settings, and its staff-only boundary rejects Resident actors. `resident.routes.ts` applies requireAuth/requireResident and maps application lookups through `ResidentService.ownApplication`; its query constrains BOTH application id and actor resident_id, throwing Application not found when not owned. `http/safe-error.ts` maps that error to 404.

Initial verifier attempt incorrectly required resident_id in the own-application DTO. That field is deliberately omitted by the current SELECT projection. The initial GET returned 200, but its response was not retained with sufficient safe detail to validate the remaining fields independently; its original FAIL is therefore an **invalid verifier assertion**, not an established product defect or an accepted owner-read pass. The original attempt is preserved in auth-get-attempt1.json. Only the local verifier assertion was corrected to check the documented id/reference/Draft response; no application code, schema, permission, query or deployment was modified to obtain a pass.

A subsequent Resident A OTP verification returned 401 and audit 112 auth.resident.otp_failed; it was **BLOCKED — NOT FAILED**, not a successful permission denial. No secret was inspected to diagnose it and its root cause is not asserted. That attempt is retained in auth-get-attempt2.json. Clear request-time/identity guidance was added to the private local prompt; a later normal fresh authentication succeeded for each approved Resident, followed by the complete final matrix. Historical blocked attempts are not erased or relabelled PASS. Final evidence is auth-get-final.json.

## Business preservation and incidental writes

Post-test read-only comparison against the completed provisioning baseline shows identical full-row SHA256 fingerprints for all scoped existing residents, applications (including drafts 3/4), bookings, payments and documents. Cancelled application 1 and protected approved application 2 / Resident 0002's booking/payment records remain unchanged. Counts remain 3 Residents/3 Resident users, 2 staff, 4 applications, 2 bookings, 1 payment. Both new applications remain Draft, unsubmitted/unreviewed. Lease-period settings and the entire migration ledger match the baseline.

Audits after provisioning are exclusively auth.* events for authorized Reception/Residents A/B: normal staff login/password change, Resident OTP requests, successful logins and the disclosed single failed OTP. No auth event for Resident 0002 appears in this interval. No business-action audit, unexpected business mutation, privilege change or reset was observed. Expected normal OTP/inbox/attempt/session/rate-limit metadata is permitted by the owner; no raw authentication material was compared or retained.

During the test interval, zero new rows were observed in message_channels, message_delivery_attempts, message_recipient_snapshots, messages, portal_message_deliveries and resident_internet_accounts. This is scoped database/workflow evidence, not exhaustive external provider/R2/connector telemetry. No external integration action was selected. Source code and runtime probe scope contain no business mutation; no unexpected business or external side effect was observed in the inspected evidence.

Sanitized sources: auth-get-final.json, auth-get-attempt1.json, auth-get-attempt2.json, auth-get-audit.json and auth-get-business-record-comparison.json under review-evidence/cycle2a/. Prior provisioning evidence is preserved unchanged. The local aggregate verification CLI twice exited unexpectedly on a combined read query; shorter individual SELECTs completed successfully. No write was attempted as recovery.

## Remaining release decisions — STOP

Owner must review/accept these baseline live results before any separate release execution request. No test blocker remains in the final matrix; that does not authorize G1. Candidate application authorization must be repeated during the actual approved deployment/reopening stage because Cycle 2A Worker/Pages proposals remain undeployed. All G1–G7 remain separately NOT AUTHORIZED; preserve rollback/frozen-backup/migration/deployment/verification gates.

Negative Access authentication remains UNVERIFIED, with the owner-accepted residual limited to staging. Existing PASS30/30, PASS8/8, configuration PASS6/6 and administrative positive-control PASS6/6 classifications remain unchanged. Do not extend acceptance to production or change Access/Pages-managed protection.

Corrected migration 0024 and its accepted regression evidence remain intact. Never replay 0024 on staging or edit the ledger/prior repair. Pending staging path is 0032 then 0033 only after fresh verification and explicit gates. Future production still requires its own fresh backup, isolated restore and corrected pending-path rehearsal, including populated financial records where applicable. STR2-001–009 remain reserved. No merge, maintenance activation, remote migration, deployment, DNS/Access change, additional business record change or production operation occurred.
