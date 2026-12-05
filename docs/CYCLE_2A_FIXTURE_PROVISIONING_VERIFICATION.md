# Cycle 2A — controlled staging fixture verification, 4 December 2026

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


**Authorized provisioning complete. Stop before the application authorization test matrix. Release NO-GO; G1–G7 NOT AUTHORIZED; PRs #47–#51 remain drafts.** No implementation changes or deployment were made.

## Generated fixture manifest — owner approval requested for subsequent tests

| Fixture | Actual IDs and reference | Verified state |
|---|---|---|
| Dedicated Reception | Staff **2**, user **5**, code **CC2A-AUTH-STAFF**, username **cc2a.auth.reception** | Active staff/account; single role reception; must_change_password=1. Normal first-login rotation remains pending. Owner privately saved the generated temporary credential; no credential retained in evidence |
| APP-A | Application **3**, **KSM-APP-0003**, resident **1** / KSM-RES-0001, user **2** | Draft; academic session 1; lease_kind academic_calendar; lease_period_id NULL, inherited session-context Start application workflow; not submitted/reviewed |
| APP-B | Application **4**, **KSM-APP-0004**, resident **3** / KSM-RES-0003, user **4** | Draft; academic session 1; active lease period 1 STG-AY-2026; not submitted/reviewed |

The two ordinary draft paths use the same staging academic session but have different optional lease-period linkage, as returned by the deployed supported UI. Do not normalize them with extra writes. Owner-scoped GETs use application ID plus resident ID; this difference does not require another fixture or business mutation.

## Exact operations and boundaries

1. Owner signed into existing staging.admin privately. Inspected normal Add Staff form, selected Reception only, entered synthetic label/code/username and non-deliverable `cc2a.auth.reception@staging.kissmet.test`, left phone and initial password blank. Submitted Create Staff once. Backend generated the temporary credential and required rotation; owner privately saved it. No Reception sign-in, credential reset or rotation was performed.
2. Owner initially signed into protected Resident 0002 by mistake. On seeing the Home identity, agent stopped and requested the correct identity; no further record navigation or business mutation was performed on 0002. See incidental authentication events below.
3. Owner signed into existing Resident 0001 privately. Confirmed its code and cancelled application. Used Application → Start application once; the supported workflow generated draft 3. Did not click Submit, Withdraw, upload or any finance/booking action.
4. Owner signed into existing Resident 0003 privately. Confirmed its code, selected existing active Staging Academic Year 2026-2027 (period 1), then Start application once; generated draft 4. No submission, approval, agreement, booking, payment or allocation action.

All business writes used normal application UI/API workflows and validation. D1 tools issued SELECT statements only for baseline and verification; no direct database mutation, schema change or migration was used. Existing SMS mock configuration was preserved; no settings, DNS, Access, integration or production changes were made. No role/ownership test matrix was executed. Resident Home/application reads were necessary provisioning identity/result checks, not acceptance-test results.

## Before/after comparisons and expected audit writes

Sanitized evidence stores record IDs and full-row SHA256 fingerprints, not raw original record fields, contacts, credential hashes, OTPs, sessions or lookup secrets: `review-evidence/cycle2a/provision-before.json`, `provision-after-staff.json`, `provision-after.json` and `provision-audit-check.json`.

| Count | Before | After | Result |
|---|---:|---:|---|
| Resident records / Resident users | 3 / 3 | 3 / 3 | No new Resident identities |
| Staff | 1 | 2 | Exactly one addition; Reception role only |
| Applications | 2 | 4 | Exactly two new drafts, ownership verified above |
| Bookings | 2 | 2 | No additions; all original row fingerprints match |
| Payments | 1 | 1 | No additions; all original row fingerprints match |
| Audit rows | 95 | 105 | Three expected fixture actions plus seven authentication events |

All original resident, application, booking, payment and document row fingerprints match. Cancelled application 1 remains unchanged. Protected approved application 2 and both booking rows/payment row remain unchanged. Existing staff 1 metadata, lease-period configuration and the entire migration ledger remain unchanged. The new staff's linked user is the expected single additional staff identity.

Expected fixture audits: **96 admin.staff.create → staff 2**, **102 resident.application.created → application 3 / actor user 2**, **105 resident.application.created → application 4 / actor user 4**. No additional business-action audit appears in the captured interval.

Authentication incidental writes include ordinary OTP request/inbox/attempt/rate-limit metadata, application sessions and login audits; no secret values were retrieved for verification. Captured audits 100/101 and 103/104 show the two intended Resident OTP/login pairs. **Unexpected identity detour:** audit 97 records an identity-hidden OTP request, and 98/99 record the owner-operated OTP/login for Resident 0002 before correction. These are explicitly disclosed authentication-side effects; no change to that Resident's business records was observed. No authentication was performed for the new Reception account. Earlier owner Admin sign-in preceded the baseline; this report does not claim a before/after session or OTP-row comparison, nor treat owner sign-in as application-authorization proof.

## Notifications / integration observations and limits

Since the pre-provisioning baseline, **zero new rows** were found in message_channels, message_delivery_attempts, message_recipient_snapshots, messages, portal_message_deliveries and resident_internet_accounts. No business notification/send or integration-triggering workflow was selected. The draft-create service records the application and audit without SMS/payment/connector dispatch. Existing staging mock SMS was retained; ordinary login OTP metadata is expected. `resident_notifications` is not yet installed because migration 0032 is pending; its absence is not a feature failure.

No unexpected notification/delivery or internet-account record was observed. This is scoped database/code/workflow evidence, not a claim of exhaustive provider, R2 or connector runtime telemetry; no unrelated Cloudflare investigation or permission expansion was performed. Connector heartbeat operational telemetry was not used as a provisioning pass/fail signal. Any later externally observed side effect must be reported before testing proceeds.

## Access residual and migration safety

Owner explicitly accepts the completed-negative-authentication gap for restricted staging testing and the proposed staging release only. Classification remains **UNVERIFIED**, never PASS. Production is excluded. Existing anonymous PASS30/30, reviewer PASS8/8, live configuration PASS6/6 and administrative positive controls PASS6/6 remain unchanged; source evidence and all existing Access applications preserved. No further OTP denial attempt, policy weakening, IdP or Pages-managed Access change.

Owner accepted existing corrected 0024/local evidence for staging preparation; no new implementation work. Never replay 0024 on staging or change its ledger/previous repair. Pending path remains 0032→0033 after the separate release gates. Future production needs its own fresh backup, isolated restoration and corrected pending migration rehearsal, **including populated financial-record comparisons where applicable**; the prior synthetic rehearsal does not establish populated-payment coverage.

## Stop point and precise next owner approval

Approve the above actual fixtures and ownership mapping, then separately authorize supported authentication and the existing scoped GET-only role/ownership matrix: Reception actual-role/permitted-read/restricted-read denial; Resident rejection from Admin; application 3 own-read by Resident 1 and application 4 own-read by Resident 3; cross-owner and reciprocal denial with same-ID owner positive controls. No new business writes or changed drafts during tests.

Reception normal first-login password rotation remains required. The owner must complete it privately as a separately approved normal onboarding step before Reception read tests; no reset or credential sharing is proposed. Authentication produces ordinary OTP/session/audit/rate-limit metadata. Missing/expired session or pending onboarding means BLOCKED — NOT FAILED. Application authorization remains unverified until those separately approved tests pass, and must be repeated against the actual released candidate at G7.

All G1–G7 execution permissions remain NOT AUTHORIZED. No merge, maintenance activation, remote migration, deployment, DNS/Access change, unrelated business mutation or production operation is authorized. STR2-001–009 remain reserved.
