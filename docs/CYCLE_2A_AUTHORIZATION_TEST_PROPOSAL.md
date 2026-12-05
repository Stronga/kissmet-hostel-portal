# Cycle 2A — application authorization fixture reuse proposal

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


**Proposal only. Provisioning and live sign-in/testing each require separate authorization. All live application checks remain BLOCKED — NOT FAILED.** No accounts, applications, sessions or business records were created or changed during inspection.

## Verified existing synthetic fixtures — 3 December 2026

Read-only inspection was restricted to the three owner-named Residents at institution 1, Staging University (synthetic), their application relationships, relevant staff role metadata and the migration ledger. Evidence: `review-evidence/cycle2a/owner-fixture-inspection.json`. Contacts and credentials were not retrieved; presence flags only were retained.

| Proposed use | Resident / user ID | Verified state | Preservation / proposed operation |
|---|---|---|---|
| Resident A | KSM-RES-0001; resident 1 / user 2 | Active; existing application 1, KSM-APP-0001, **cancelled**, no linked booking/document; no bookings or payments | Reuse existing identity. Preserve cancelled application 1. Propose one NEW ordinary draft, APP-A; returned ID remains unassigned until separately authorized creation |
| Protected control, excluded from testing | KSM-RES-0002; resident 2 / user 3 | Application 2, KSM-APP-0002, approved; two linked bookings and one payment | Preserve all application, booking, payment and historical data. Do not use or modify this Resident to fit the matrix |
| Resident B | KSM-RES-0003; resident 3 / user 4 | Active; no applications, bookings or payments | Reuse existing identity. Propose one ordinary draft, APP-B; returned ID remains unassigned |

The supplied “0001 has no application” assumption is corrected by inspection: its cancelled application is historical and must remain. Current create-application logic excludes cancelled applications from the active-application duplicate guard (`resident.service.ts`, active status query). Ordinary validation and fresh owner-approved period selection still apply; do not bypass validation or alter period settings.

Both proposed Residents have existing synthetic phone/student identity presence and verified-phone metadata. Worker settings confirm APP_ENV=staging, SMS_PROVIDER=mock and presence of the staging OTP lookup secret; its value was not read. This establishes supported configuration, not successful authentication. Reuse existing synthetic numbers and supported staging OTP lookup privately after authorization. Never invent phone numbers or expose OTPs, credentials, cookies or lookup secrets.

No Reception staff account was returned by the scoped role query. Existing staff 1, STG-STF-001, username staging.admin, is active super_admin with no password-change requirement; it is an optional owner-operated positive control, not proof of an available session. Do not reset its credentials or change its role.

## Exact minimum provisioning proposal — NOT EXECUTED

1. Create **one dedicated synthetic Reception account**, proposed username `cc2a.auth.reception`, through the supported staff-management workflow. Confirm username availability at provisioning time; do not overwrite another account. Use role reception only, owner-controlled normal onboarding and private credential delivery. Owner confirmation of any required contact and completion of ordinary initial password setup are prerequisites; no credential reset is proposed.
2. Create **one ordinary draft application for resident 1** and **one for resident 3**, using an owner-approved existing valid academic/lease period and required supported inputs. Record returned application IDs and owner mappings in a sanitized manifest; do not preassign or guess IDs. Existing cancelled application 1 and approved application 2 remain unchanged.

Total proposed additions: **one staff identity (with its linked user/role metadata), zero Resident identities, two draft applications**, plus normal authentication/audit/workflow metadata. Do not submit/approve drafts, generate bookings/payments/receipts, upload documents, allocate beds or delete fixtures. Preserve records after testing; later cleanup requires separate approval. If valid periods or required inputs are unavailable, stop as BLOCKED rather than extending scope.

## Exact non-destructive verification sequence

Use stable staging custom domains and the staging API. Authenticate to Access only as the existing sole reviewer; then sign into each **separate application account** normally. No Access rule changes or additional IdP are needed. Never copy cookies or session tokens into chat, scripts, screenshots or repository evidence.

| Step | Identity | Request | Expected acceptance |
|---|---|---|---|
| 1 | Staff | `GET /auth/me` | 200; returned user type is staff and actual role is reception. Record only role/status and approved pseudonymous identity reference |
| 2 | Staff | `GET /admin/academic-sessions?limit=1` | 200; proves valid authenticated lower-privilege staff read using non-sensitive academic metadata |
| 3 | Same staff | `GET /admin/settings` | 403: reception lacks `settings:read`. Do not use a write endpoint as a permission probe |
| 4 | Resident A, then B | `GET /auth/me` and `GET /resident/me` | 200; each session maps to its approved, distinct Resident identity |
| 5 | Resident A (optionally also B) | `GET /admin/residents?limit=1` | 403 before returning Admin data; no unrelated residents accessed |
| 6 | A | `GET /resident/me/applications/<APP-A actual approved ID>` | 200; only A's known permitted draft |
| 7 | B | `GET /resident/me/applications/<APP-B actual approved ID>` | 200; proves the cross-owner target exists and B can read it |
| 8 | A | `GET /resident/me/applications/<APP-B actual approved ID>` | 404 with safe “Application not found” response under the current owner-scoped query; no B record fields |
| 9 | B | `GET /resident/me/applications/<APP-A actual approved ID>` | Recommended reciprocal 404 with no A record fields |

Expected statuses are based on the repository's current routes, `rolePermissions`, `requireStaff`, and `ownApplication` query constrained by both application ID and actor resident ID. This is code-inspection evidence, not live proof. A 401/expired session does not count as ownership denial; a 404 without the successful same-ID owner control does not count either. A missing fixture is BLOCKED, not an authorization pass or fail.

Sessions must be active and unexpired, with normal onboarding already complete. A password-change requirement, unavailable contact method or expired session makes the test BLOCKED; do not reset or change credentials to force a result.

Normal sign-in can create authentication/OTP/audit/rate-limit metadata. Confirm that narrow scope before executing. No business-record writes, credential changes, broad staff/resident listings, guessed IDs or changes to reviewed drafts are permitted during the GET-only checks. Retain request path, pseudonymous actor/role, timestamp, HTTP status, owner positive control and redacted response classification; never record other residents' details.

These tests can run against the current live staging baseline when legitimate accounts are available. They must be repeated against the actual released candidate during the approved deployment window; current live results would not prove undeployed Cycle 2A behavior.

## Minimum owner decisions

1. Separately authorize or decline the above one-Reception/two-draft provisioning proposal and confirm reuse of Residents 1 and 3 with existing synthetic contacts. Confirm the academic/lease period and normal staff onboarding; no credentials in chat.
2. After actual new IDs and ownership are confirmed, separately authorize normal supported sign-in (including required OTP/session/audit/rate-limit metadata) and the listed GET-only tests. Optional privileged positive control uses existing staging.admin only. No unrelated record access or credential reset.
3. Keep all missing fixtures/sessions BLOCKED — NOT FAILED. Baseline authorization must pass before G1; repeat against the deployed candidate at G7. Access success never substitutes for application permissions or ownership.
