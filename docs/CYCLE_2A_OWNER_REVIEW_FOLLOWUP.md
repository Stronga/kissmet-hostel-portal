# Cycle 2A — owner follow-up verification, 3 December 2026

> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


**Release NO-GO. PRs #47–#51 remain drafts.** This update contains documentation and sanitized evidence only; no implementation defect was found and no duplicate migration fix was made.

## Existing fixtures and minimum proposal

The read-only inspection verified only the owner-named synthetic Residents and their relationships, relevant staff metadata, staging ledger and non-secret auth-configuration indicators. Evidence: `review-evidence/cycle2a/owner-fixture-inspection.json`.

- A: KSM-RES-0001, resident 1 / user 2, active, has **cancelled application 1** (KSM-APP-0001), no bookings/payments. Preserve that history; propose one new ordinary draft for this existing identity.
- Protected: KSM-RES-0002, resident 2 / user 3, approved application 2 (KSM-APP-0002), two linked bookings and one payment. No modification or test access proposed.
- B: KSM-RES-0003, resident 3 / user 4, active, no applications/bookings/payments. Propose one ordinary draft for this existing identity.
- No Reception account returned. Existing active super_admin staging.admin (staff 1, STG-STF-001) may be the optional owner-operated positive control; no session/credential availability is established.

**Minimum proposed additions: one synthetic Reception staff identity, zero new Resident identities, two drafts for Residents 1 and 3.** Actual draft IDs must be returned by authorized creation and owner-confirmed before GET tests; existing applications 1/2 are not the proposed draft pair. Reuse supported existing synthetic contacts/mock SMS/staging OTP lookup privately; never invent numbers or expose secrets. Ordinary period/input validation and staff onboarding must be satisfied. See the revised authorization proposal for exact workflow and GET matrix. Provisioning and live authentication/testing are separate, currently unauthorized operations.

## 0024 correction and local regression evidence

Correction origin: PR #47 commit `fbe58fc`; parent head 53d8c6f contains it and verified ancestry carries it through #51. Relevant code: `cloudflare/migrations/0024_application_lifecycle.sql` snapshots inbound links at lines 9–12 and restores them at lines 69–76; foreign keys enabled at line 1. Existing `cloudflare/tests/cycle2a-safeguards.test.ts`, describe “0024 D1 transaction relationship preservation”, supplies populated application/booking/document regression coverage.

Targeted run: **2 passed, 18 unrelated skipped**. Additional fresh isolated local Wrangler rehearsal applies actual migrations through 0023, loads synthetic populated applications/bookings/documents, applies corrected 0024 with the real local migration runner, compares every original row and original column, then applies the remaining chain through 0033 and repeats comparisons. All checks PASS; inbound application FK inventory includes bookings.application_id and documents.application_id; FK checks empty, integrity ok, 0024 ledger entry exactly once, no scratch tables left. Sanitized aggregate evidence: `review-evidence/cycle2a/owner-pre0024-local-rehearsal.json`. This is a synthetic pre-0024 migration-path rehearsal, **not a production backup restore**; empty financial tables do not constitute populated-payment coverage.

Staging ledger read confirms last migration 0031 and existing 0024 entry. **Never replay 0024, alter its ledger or undo prior relationship repair.** Fresh frozen staging rehearsal and authorized migration path remain 0032 then 0033. Future production requires its own fresh backup/isolated restore, actual pending-path corrected rehearsal, all-row/value/link comparisons and FK/integrity checks. Production is excluded from every staging gate.

## Review and remaining decisions

Fresh repository evidence: `review-evidence/cycle2a/owner-followup-repository-review.json`. #47→#51 bases and ancestry intact; all OPEN/DRAFT, MERGEABLE/CLEAN against current targets. #50 and reviewed #51 b33fe01 each have four successful CI jobs; #47–#49 return no direct check rollup. Intentional Markdown hard breaks in byte-preserved external denial evidence explain whitespace-only diff warnings; those sources remain untouched. Final follow-up commit and fresh CI are linked in PR #51.

Access remains anonymous PASS30/30, reviewer PASS8/8, configuration PASS6/6, administrative positive controls PASS6/6, completed negative authentication **UNVERIFIED**. Owner provisionally accepted configuration; explicit residual acceptance is still outstanding. No repeated OTP flow or Cloudflare investigation was performed.

Owner decisions next: (1) accept/decline the negative-auth residual without changing its classification; (2) authorize/decline the exact fixture additions and existing-identity reuse, with normal inputs/onboarding; (3) separately authorize supported authentication and scoped GET tests after real draft IDs are confirmed. Baseline application-role/ownership tests remain BLOCKED — NOT FAILED. No release execution approval is requested before they pass.

G1–G7 remain separate NOT AUTHORIZED gates: reviewed merges plus 0024 safety; maintenance/write freeze; fresh frozen backup/isolated rehearsal; only pending approved remote migrations; pinned candidate deployments; frozen verification; controlled reopening and authenticated candidate smoke. See `CYCLE_2A_RELEASE_APPROVAL_GATES.md`. No account/application creation, live sign-in/test, business write, credential reset, merge, maintenance activation, remote migration, deployment, DNS/Access change or production operation occurred. Existing Access applications remain unchanged; Pages-managed Access must never be enabled. STR2-001–009 remain reserved.
