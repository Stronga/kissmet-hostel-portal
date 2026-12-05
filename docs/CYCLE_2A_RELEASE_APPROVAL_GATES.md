# Cycle 2A — prepared staging release authorization gates

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


**Prepared for owner review, not authorized for execution.** No PR is marked ready. No merge, maintenance activation, backup-window operation, migration, deployment or reopening is implied by provisional acceptance of implementation or this document.

## Decisions before release approval

1. Accept or decline the residual limitation: **completed negative Access authentication is UNVERIFIED**. Anonymous 30/30, reviewer 8/8, live portal policy configuration 6/6 and administrative positive controls 6/6 are PASS. Acceptance changes the release treatment of the limitation, not its evidence classification.
2. Supply the minimum legitimate test identities and approved application record IDs in `CYCLE_2A_AUTHORIZATION_TEST_PROPOSAL.md`, or separately approve its provisioning proposal. Creating one Reception identity/two drafts for existing Residents 1 and 3 is not authorized now and is not bundled with merge approval. No credentials or OTPs are to be shared.
3. Complete the baseline GET-only application authorization checks. These remain blocking; Access success is not a substitute. Review and pin the final PR head, CI, artifact/build plan and rollback target.

## Separate execution authorizations

| Gate | Exact permission to request | Preconditions / hold point |
|---|---|---|
| **G1 — Merges and migration safety** | Explicitly authorize draft-to-ready transitions only at the merge window, then merge reviewed #47→#51 with ancestry-preserving merge commits; retarget the next PR and recheck its diff/checks after each dependency | Owner decisions and baseline application checks complete; exact heads pinned. Corrected 0024 in the reviewed stack, populated regressions and isolated pre-0024 local rehearsal verified; see owner follow-up. Stop if correction/evidence absent. Stop on changed heads/conflicts. No remote infrastructure operation included |
| **G2 — Maintenance activation** | Deploy the schema-independent staging maintenance Worker, disable cron, drain previous work, and perform the expressly approved staging maintenance bootstrap/control setup | Approved merged main and CI; pinned maintenance/rollback artifact; correct staging resources. **Bootstrap includes remote maintenance schema/control writes and must be explicitly authorized here**; it is not blanket permission for 0032/0033 or business writes. Verify no writes/dispatches before backup |
| **G3 — Fresh frozen backup and rehearsal** | Export the frozen staging DB to private storage, record checksum/time/bookmark; restore into a fresh isolated local target and rehearse ordered 0032→0033 | Verified enforceable freeze. Compare original rows, relationships, schema objects, migration-ledger prefix, foreign keys and integrity. Abort on mismatch; no remote migration authorized by this gate |
| **G4 — Remote migrations** | Apply only the reviewed pending staging migrations 0032 then 0033, once; compare the actual DB and preserve freeze | Fresh rehearsal and recovery checkpoint pass; staging ledger confirmed. No 0024 replay, resets, guessed repairs or production operations |
| **G5 — Candidate deployments** | Deploy pinned full staging Worker while frozen, then Admin/Resident staging Pages and the separate public staging artifact on their approved project branches | Post-migration integrity and freeze pass; retain prior assets/config. No preview-branch uploads or Access/DNS changes. Capture new immutable hashes; any required exact-origin update is reviewed and specifically approved before applying it. Do not use wildcard CORS |
| **G6 — Candidate verification** | Run agreed read-only/authorized-authentication smoke checks, CORS/preflight/credentials, ownership/roles, noindex and destination checks while service stays frozen where applicable | Explicitly distinguish checks possible during freeze from those needing normal app routes after controlled reopening. No business mutation is authorized. If a write smoke is wanted, specify its synthetic record, exact mutation and separate permission first |
| **G7 — Reopening** | Deploy the reviewed resume configuration with DB freeze still active, verify suppression, then deactivate DB freeze with recorded generation/reason/time; perform agreed normal-route authenticated read smoke immediately | All frozen checks pass; rollback artifact and private backup ready; owner approves controlled reopening. On failure refreeze immediately. Do not claim candidate app-role checks passed while ordinary auth routes were blocked; complete those checks during this controlled stage and keep the release conditional until they pass |

G6/G7 timing is deliberate: the maintenance perimeter blocks ordinary auth/API routes. Use fixed operator read-only verification while frozen; do not add a bypass just to run application smoke tests. Baseline application checks are required before release approval; candidate application checks complete during the controlled reopening stage, with immediate refreeze on failure.

## Recovery authorization boundary

At each gate, stop on failure and retain the freeze. The owner must explicitly approve the recovery action or pre-authorize a bounded rollback package; gate approval alone does not authorize destructive restoration. Before reopening, use the standalone maintenance Worker while restoring only the matched approved backup/bookmark and compatible assets, then compare all data. After reopening, refreeze and capture the new state before considering an older restore; reconcile intervening writes and obtain approval before any overwrite. Never remove Access protection as rollback.

The operational sequence and exact staging-only command templates remain in `CYCLE_2A_RELEASE_STABILIZATION.md`, read together with the current review package. Target account `9265bd10baf9262f5fa79264e8db2d84`, Worker `kissmet-hostel-api-staging`, D1 `958f10b6-a7a6-4943-8c20-afe9b97e6388`, existing two staging portal projects and `kissmet-www-staging`. Production is excluded throughout.

## Prepared owner response format

Record each decision independently: residual acceptance; existing-fixture reuse or separately scoped provisioning; GET-only authentication/test scope; then G1–G7 with exact reviewed SHA/artifact identifiers and any explicitly pre-authorized rollback. A general “implementation accepted” is not release permission. Until such decisions and blocking application tests are complete, all gates remain **NOT AUTHORIZED** and PRs #47–#51 remain draft.

## Mandatory 0024 split: staging versus future production

The existing correction is in PR #47 commit fbe58fc and inherited through #51; no duplicate fix is needed. `0024_application_lifecycle.sql` snapshots and restores both bookings.application_id and documents.application_id around the table rebuild with foreign keys enabled. Two targeted populated regression tests pass. The isolated synthetic local Wrangler rehearsal compares every original column/row across all original application tables through corrected 0024 and the remaining migration chain; see `review-evidence/cycle2a/owner-pre0024-local-rehearsal.json`.

**Staging:** read-only ledger inspection confirms 0024 already applied and the last entry 0031. Never replay 0024, edit its ledger entry or undo the historical relationship repair. At G3/G4 recheck the actual ledger; the approved pending path is 0032 then 0033 only, subject to fresh frozen backup/restoration and explicit authorization.

**Future production — separate, unauthorized:** synthetic local evidence is preparation only. Before any production migration require a fresh production-specific backup, isolated restore, actual ledger inspection, corrected pending migration rehearsal, and full original-value/relationship/FK/integrity comparison. If production is pre-0024, rehearse corrected 0024 explicitly; if already applied, never replay it or infer a repair. Stop for separate review of any historical loss. No staging G1–G7 approval authorizes production access or mutation.
