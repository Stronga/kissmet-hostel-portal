# Cycle 2A — proposed application authorization test accounts and records

**Proposal only. No account, credential, application or other business record is created or changed.** Live application tests are **BLOCKED — NOT FAILED** pending legitimate identities, approved targets and normal sign-in. Access perimeter results are not application-authorization evidence.

## Minimum recommended fixture matrix

Prefer existing suitable staging-only test identities and records if the owner confirms them. Otherwise the following is a separately approvable synthetic provisioning proposal, not a seed script or permission to provision:

| Label | Application role / record | Purpose | Owner must supply or approve |
|---|---|---|---|
| `CC2A-AUTH-STAFF` | One active staff account with `reception` role | Confirm staff authentication and actual role; exercise an allowed read and a permission-denied read | Existing username and confirmed intended role, or separate authorization to create this named test account; owner-operated normal sign-in |
| `CC2A-AUTH-A` | One active Resident test identity | Own-record and cross-owner tests; rejection from Admin endpoints | Existing account identifier and owner-controlled contact/sign-in method; no invented phone/email or identity documents |
| `CC2A-AUTH-B` | A second, distinct active Resident test identity | Positive owner control for the cross-owner target; reciprocal check | Same requirements; must not reuse A's user/resident identity |
| `APP-A` | One draft application owned by A | Like-for-like successful owner read | Exact existing application ID explicitly approved for this test, or separate authorization to create one ordinary draft for A |
| `APP-B` | One draft application owned by B | Existing-record positive control before A's denied read | Exact existing application ID explicitly approved for this test, or separate authorization to create one ordinary draft for B |
| Optional existing owner-operated manager/super-admin | No new privileged test account required | Privileged positive control if the reviewer wants to compare an allowed settings read | Use an already-authorized identity; do not elevate the reception account |

Recommended minimum: **three application identities and two draft application records**. A fourth privileged identity is optional. Draft applications avoid paid receipts, financial transactions, allocations, real documents and bed holds. Provisioning would still add staging business records and normal audit/workflow metadata; it requires explicit authorization and must follow existing validation. Do not fabricate numeric IDs, bypass onboarding or insert records directly into D1.

Synthetic labels are proposed labels, not claims that these accounts exist. Actual usernames, resident identifiers and returned record IDs must be recorded in an owner-approved manifest before live tests. Contacts must be supplied and controlled by the owner; do not invent reachable contact details. A normal existing academic/lease period may be referenced only after owner confirmation; its settings are not modified. Do not submit/approve the drafts or generate bookings, payments, receipts, uploads, enquiries or allocations.

Keep all synthetic records after testing, clearly labelled. Do not delete/reset them or silently change status. Any later cleanup or deactivation needs separate approval; preserve current staging records throughout.

## What existing documentation establishes

`SECOND_ROUND_READINESS_REPORT.md` records a historical `staging.admin` account whose temporary password was rotated. No current valid session, expected test role or credential availability is established by that report. Do not retry old passwords or reset credentials.

The same historical report records `SYN-SMOKE-0001`, an applicant with no application at the time. It is a possible reuse candidate only after owner confirmation of current state, permitted identity and contact control. It does not establish a second Resident or an approved application pair. Historical local fixture users such as `syn.reception` were not staged; do not treat them as legitimate live accounts.

No live resident-directory enumeration or unrelated resident data access was performed to fill these gaps. Existing identity availability is **not confirmed**, not asserted absent.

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

1. Confirm reuse of **one reception test account, two Resident test accounts and the two approved application IDs**. Supply identifiers/roles/record ownership only, not credentials; perform sign-in privately.
2. If that set does not already exist, separately approve or reject this exact three-account/two-draft provisioning proposal and controlled contact methods. No provisioning is included in release approval by implication.
3. Approve the listed GET-only scope and normal authentication metadata, and decide whether to include the optional existing privileged positive control.

Do not waive application-role/ownership checks on the strength of Access success. No provisioning or test execution is authorized by this document.
