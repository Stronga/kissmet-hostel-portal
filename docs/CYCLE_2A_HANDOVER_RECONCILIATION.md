# Cycle 2A — external handover reconciliation and release readiness

> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

> CURRENT FOLLOW-UP: [remaining blockers and exact staging CORS diff](CYCLE_2A_REMAINING_BLOCKERS.md). DNS inspection was resolved via the existing authenticated dashboard; the authorized staging domain and new CNAME are active. Exact CORS proposals are locally verified but undeployed; live role/ownership and definitive negative-identity checks remain open. Historical blocker states below are superseded by that report.

## Current verdict

**NO-GO for merge, remote migrations or deployment.** Access perimeter verification has advanced; application readiness and remaining infrastructure gates are not complete. PRs #47–#51 remain drafts. No business records or production resources were modified during this reconciliation.

The branch was fast-forwarded from `785c68c` to the external agent's complete commit `98f528038a2d94b124cc7fa6db27163490bc97a9`. Its report and sanitized evidence are preserved. `/workspace/kissmet-access/REPORT.md` was not accessed; committed evidence is the primary handover source.

## What is completed, and by whom

| Item | Evidence classification | Result |
|---|---|---|
| Four root/wildcard Access applications created | External execution, committed report and before/after snapshots | Completed; retain unchanged |
| Sole reviewer, OTP, instant authentication, 24h and no Bypass/Everyone on the new apps | External policy inspection | Configured; no independent policy-API confirmation possible with this environment's credential |
| No overlapping applications; existing custom-domain and API policies unchanged | External full-inventory comparison | Reported verified by external operator |
| Anonymous protection across 30 recorded URLs | External live test and independent GET-only repetition | 30/30 independently redirect to Access without portal HTML/JS/CSS |
| Approved reviewer on Admin and Resident custom domains, roots, representative deployment hashes and branch aliases | Independent live browser test using owner-supplied OTP | Passes Access and reaches normal application sign-in on all eight representative URLs |
| Normal application authentication remains required | Independent live browser observation and anonymous API GET tests | Staff and Resident sign-in remain; unauthenticated sensitive API requests return 401 |
| Authenticated non-allowlisted identity denial | Policy evidence and external attempted OTP request only | **Live completed-session denial remains unverified**. Non-delivery of an OTP alone does not prove denial |
| Live role/ownership authorization with valid app sessions | Local regression evidence only | Remaining live gate; Access session alone is not an application session |
| Empty public staging Pages project | Created during this reconciliation under explicit handover authorization | Direct upload, no Git source, production branch `staging`, **zero deployments** |
| Public custom-domain configuration | Not completed | Account DNS inventory 403; hold association/DNS changes pending verified conflict check |

New applications, already applied and not to recreate:

| Hostname | Existing application ID |
|---|---|
| `kissmet-admin-staging.pages.dev` | `9d473d67-f2e4-4115-b2c6-01fac8bc4c65` |
| `*.kissmet-admin-staging.pages.dev` | `8f623652-d834-4cbd-a5d3-39fade3d2d5a` |
| `kissmet-portal-staging.pages.dev` | `bde62707-e47a-4576-9d39-3769282bfd7f` |
| `*.kissmet-portal-staging.pages.dev` | `ef8a4e51-529e-4c84-8a94-716038eed806` |

**Do not enable Pages-managed Access policies. Do not create, modify or delete these applications.** The earlier dashboard instructions are superseded and withdrawn. The existing custom-domain applications and API Bypass remain unchanged. The external report's deletion examples are historical recovery notes, not authorized rollback actions; they would expose the protected surfaces. Do not execute them or delete a suspected duplicate without new explicit authorization.

## Independently observed live results

Approved browser destinations reached normal sign-in after reviewer Access authentication: Admin/Resident custom domains, both root pages.dev names, `47de7baa.kissmet-admin-staging.pages.dev`, `400f55ed.kissmet-portal-staging.pages.dev`, and `chore-staging-env` aliases for both projects. This verifies representative matching on all four new applications, not every retained deployment's functional behavior. No staff password, Resident phone OTP or business submission was entered.

GET-only API checks:

| Path | Status | Interpretation |
|---|---|---|
| `/health` | 200 | Staging API reachable under retained Bypass |
| `/auth/me` | 401 | Anonymous application session rejected |
| `/admin/residents` | 401 | No anonymous Admin data exposure in this probe |
| `/resident/me` | 401 | No anonymous Resident data exposure in this probe |
| `/maintenance/verify` | 404 | Current deployed Worker lacks the proposed release endpoint; no candidate deployment occurred |

**New runtime blocker:** Resident root/hash/branch pages load after Access but show “Unable to load institutions.” Independent GET requests to `/public/institutions` return 200 but omit `Access-Control-Allow-Origin` for those three Pages origins; the custom-domain origin receives its exact allow-origin header and the custom-domain form loads normally. This confirms a browser API-origin gap, not an Access policy failure. Do not add a wildcard CORS rule or modify Access to work around it. Scope and approve a specific staging-only origin solution, or explicitly define custom-domain-only functional review, before claiming functional readiness for Pages/preview URLs. No CORS fix or remote settings change was made here.

## Tooling limitation reconciliation

This environment's account Access enumeration still returns 200 with an empty result; the legacy zone endpoint returns 403. Neither means applications are absent. The external operator's stronger credentials successfully read the same legacy endpoint, showing the three pre-existing apps, and then recorded the four additions. Preserve both observations and their credential/environment context. Current limitation: independent policy-level inspection cannot be completed through this environment's API credentials.

Account DNS record inspection also returns 403. Complete Pages inventory (4 projects before creation, one page, no `staging.kissmetgroup.org` association), Worker routes and public DNS were checked. Public A/AAAA/CNAME/TXT queries returned NXDOMAIN. These show no published conflict but are not a substitute for account DNS record inspection. The dashboard was not signed in in the available browser. No credential permissions were expanded.

## Public staging preparation

Created only `kissmet-www-staging`, ID `710b5423-6b58-4466-9d24-6e7604fa344b`, direct-upload project with `source=null`, branch `staging`, subdomain `kissmet-www-staging.pages.dev`; deployment list independently confirmed empty. No build, asset upload, preview publication or Access application was created. `staging.kissmetgroup.org` is not yet associated and DNS remains untouched.

Once the DNS conflict check is available, the existing authorization permits association of that exact staging domain and its intended CNAME, provided no conflict exists. Do not overwrite any existing record or repoint another project. Use the Pages domain association process before any approved DNS step; then record certificate/domain state. If validation needs a deployment, leave it pending rather than deploy outside authorization. See [Cloudflare custom-domain guidance](https://developers.cloudflare.com/pages/configuration/custom-domains/).

The already-implemented public artifact remains the only artifact source: anonymous same-site enquiry using the existing public API/reception workflow; Apply Now to restricted staging Resident; staging-only targets; noindex metadata and X-Robots-Tag. Do not duplicate development. Noindex and anonymous enquiry have local artifact/integration evidence; live site behavior remains untested because nothing is deployed. Do not publish previews.

## Exact future execution order — requires release authorization

1. Close remaining verification gates: negative identity denial, normal application roles/ownership, Pages-origin functionality decision, DNS conflict check/domain association, and final review. Keep Access apps unchanged. Refresh immutable PR head/CI snapshot and artifact hashes immediately before approval; abort if reviewed heads changed.
2. Merge dependency order **#47 → #48 → #49 → #50 → #51** only after explicit merge approval. Preserve stack ancestry with the approved merge strategy; do not silently squash/rebase the stack. Retarget the next PR to main only after its dependency is merged, verify its diff, then merge. If repository rules force history rewriting, stop and obtain review of the resulting commits. Pin the final main commit and require its checks before release.
3. Build pinned staging artifacts and retain their checksums, compatible prior portal assets, prior Worker configuration/schedule/secret names, and the schema-independent maintenance Worker. Revalidate account `9265bd10baf9262f5fa79264e8db2d84`, Worker `kissmet-hostel-api-staging`, D1 `958f10b6-a7a6-4943-8c20-afe9b97e6388` and staging-only R2. Never target production.
4. In the approved window, securely install the operator verification secret if needed, activate the standalone maintenance Worker from `release/staging-maintenance.wrangler.toml` with cron disabled. Verify health, maintenance status and blocked writes. Drain previous requests/jobs and already-dispatched external operations before relying on the freeze.
5. Apply the staging-only `release/staging-maintenance-bootstrap.sql`; verify active singleton, all pre-migration table guards including staging OTP inbox, no business-data change, and suppressed jobs/dispatches. Do not run bootstrap on production or expose the old unguarded Worker.
6. Capture a **new frozen** staging SQL export, SHA256, UTC timestamp and D1 recovery bookmark. Keep raw data outside Git. Restore ordered schema/data into a new isolated local database with foreign keys enabled. Rehearse bootstrap-aware 0032 then 0033 via the actual migration runner. Compare every original table/column/row, original migration ledger prefix, indexes/triggers/views, booking/document application links, orphan counts, foreign keys and integrity. Prior 50-table rehearsal is supporting evidence, not a substitute for this fresh backup. Stop on mismatch; never seed/reset or guess links.
7. After explicit remote-migration authorization, list the staging ledger and confirm exactly pending **0032 then 0033**. Do not replay 0024 or change old ledger entries. Staging's prior relationship repair is preserved. Apply pending migrations while frozen; verify all original records/relationships and active freeze. Only intended additive schema/ledger changes are acceptable.
8. Deploy the pinned full Worker with `release/staging-frozen.wrangler.toml` (mode 1, no cron), then Admin and Resident staging Pages artifacts, then the separate public staging artifact only when its domain/CORS prerequisites are complete. Use the existing portal project branch `main` and new public project's branch `staging`. No preview uploads and no Access policy changes. Check deployed noindex, actual staging destinations and both portal maintenance screens.
9. While frozen, verify fixed authorized health/count/relationship checks, API mutation denial, cron absence, connector/SMS/storage dispatch suppression, retained records and current Access behavior. Any required active write probe needs an explicitly agreed safe procedure; no business record mutation is authorized by this plan.
10. Deploy `release/staging-resume.wrangler.toml` with mode 0 and the normal schedule **while DB control remains active**. Confirm scheduled invocations still skip and writes remain blocked. Only after all checks, deactivate DB maintenance using the recorded operator statement, increment generation and record reason/time. Confirm portal recovery.
11. Conduct approved authenticated smoke tests: Access alone grants no app session; correct staff permissions and Resident ownership; documents/agreement/payment eligibility/receipt views; notifications; public enquiry if a test submission is specifically authorized. Some reads write audit/rate-limit metadata; agree test scope and retain evidence. Do not create test business records or send SMS without explicit authorization. Stop and refreeze on failure.
12. Keep recovery checkpoints: baseline before perimeter; frozen backup/bookmark before migrations; verified post-migration state; deployed-but-frozen candidate; reopened state. Before reopening, failure means remain frozen, deploy standalone maintenance, restore the matched verified database only after recovery approval, and deploy compatible assets. Verify restored data before any reopening. After reopening, refreeze first and take a new backup; do not overwrite legitimate intervening writes with an older snapshot. Reconcile them and obtain approval for the precise recovery. Access remains intact throughout every rollback.

Operator activation/deactivation SQL, exact staging command templates and schedule settings remain in `CYCLE_2A_RELEASE_STABILIZATION.md`. The recovery bookmark is selected from the execution window, not a hard-coded historical value. No command is authorized for immediate execution by this document.

## PR and CI snapshot

| PR | Reviewed head before this documentation reconciliation | Base | Current head checks |
|---|---|---|---|
| #47 | `53d8c6f6a4d42838afc0dd1cfb66c25c1c76dfc4` | main | No direct rollup returned; do not invent a current head pass |
| #48 | `bc17efc93834b8e23d3577b837c06a5a371281b8` | safeguards | No direct rollup returned |
| #49 | `4bb604b1e84c90f58e22996412b6ce0671aeb0a6` | admin | No direct rollup returned |
| #50 | `0b1f7ba3152ed7cb81140a9d260a4b924b455b03` | resident | Four jobs passed |
| #51 | `98f528038a2d94b124cc7fa6db27163490bc97a9` | validation | Four jobs passed; includes prior stack |

The resulting reconciliation commit is documentation/proposal metadata and guard tests only and will have its own PR CI run. Obtain that exact current head and successful checks before any approval; do not treat this table as a floating release pin. The committed PR snapshot includes canonical check URLs. Existing local implementation evidence remains 634 backend / 280 Admin / 198 Resident tests; no application implementation changed in this reconciliation.

## Remaining blockers and final checklist

- [x] External commit synchronized without losing changes; four existing Access IDs recorded and creation operations removed from active proposal.
- [x] Anonymous protection independently repeated: 30/30.
- [x] Reviewer Access pass-through independently verified on eight representative surfaces; normal sign-in still required.
- [x] Anonymous sensitive API GETs denied; health reachable.
- [x] Authorized empty public project created; zero deployments verified.
- [ ] Completed negative-identity live denial, not just policy inspection or OTP non-delivery.
- [ ] Valid application-session role/ownership smoke tests under an agreed non-destructive scope.
- [ ] Pages/preview API-origin runtime gap resolved or explicitly scoped/accepted before claiming functional readiness.
- [ ] Account DNS conflict verification, authorized staging custom-domain association and subsequent validation. No DNS change is made until this gate is met.
- [ ] Approved release heads/CI/artifacts, explicit merge/migration/deployment approval and fresh frozen backup/rehearsal during the approved window.
- [ ] Post-deployment noindex, anonymous public enquiry, staging-only destinations, maintenance/recovery and data-integrity checks.

Evidence under `docs/review-evidence/cycle2a/`: preserved `access-pagesdev-applied-2026-12-03.json` (external), new `handover-live-probes.json`, `handover-readonly-followup.json`, `handover-infrastructure-inspection.json`, `public-project-preparation.json`, `handover-pr-snapshot.json` and independent browser screenshots. No OTPs, cookies or credentials are copied into this evidence.

**Final readiness verdict: Access perimeter passes anonymous and approved-reviewer checks; overall staging release remains NO-GO.** Do not request release authorization as though outstanding gates have passed. Production stays untouched, STR2-001–009 stay reserved, and all five PRs stay draft.

## Remaining-blocker follow-up

See the current report and scoped evidence. PRs #47–#51 remain draft; no merge, migration, Worker/Pages deployment or business-record mutation is authorized. Existing Access apps and production remain unchanged.
