# Cycle 2A — final repository and staging release review

> CURRENT CLOSEOUT (6 December 2026): Management presentation complete; staging SMS restored to mock, completed demonstration records preserved. [Post-demonstration backlog and outstanding production gates](POST_DEMONSTRATION_BACKLOG.md) supersede historical active-window readiness statements. No new development or production execution is authorized. STR2-001–009 remain reserved.

> CURRENT STAGING DEMO STATE (5 December 2026, UTC−4): [final readiness and exact deployed evidence](MANAGEMENT_DEMO_FINAL_READINESS.md). Core synthetic walkthrough PASS after explicitly approved PR55 deployment; maintenance reopened and SMS mock. This supersedes earlier staging hold states only for completed approved scopes. Unsuccessful direct SMS tests, negative Access authentication UNVERIFIED, original failed checks and hardware limitations remain preserved. Production remains unauthorized.

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


**Repository dependency review: technically mergeable. Overall staging release: NO-GO pending application authorization evidence and explicit owner decisions.** All five PRs remain drafts; no merge or remote action is authorized by this package.

## Verified implementation

- Reviewed implementation head `66534fbaa8c65f30ae0ccb80b7499b3e80dd44a1`: 642 backend tests; typecheck; four successful [CI jobs](https://github.com/Stronga/kissmet-hostel-portal/actions/runs/47123458362). Earlier Admin/Resident local results are 280/198; current CI also covers connector checks, builds and audits.
- Maintenance perimeter, DB guards, cron/dispatch handling, standalone rollback Worker and safe recovery have local regression evidence. Bootstrap→0032→0033 rehearsal preserved all original rows/columns across 50 tables, schema objects and relationships in the captured backup. This is historical local preparation, not a fresh execution-window backup or live migration test.
- Printable branded HTML receipts are accepted; native PDF is future scope. STR2-001–009 remain reserved.

## Verified infrastructure and Access classification

The supplied `DENIAL_EVIDENCE.md` and `denial-evidence-2026-12-03.json` were reviewed and are preserved byte-for-byte under `review-evidence/cycle2a/denial/`, with source SHA256/byte manifest. They are sanitized external administrative evidence; they do not represent another independent Cloudflare investigation by this agent. No Cloudflare calls, OTP requests, policy changes or permission expansion were made in this review.

| Separate evidence category | Classification | Source and practical limit |
|---|---|---|
| Anonymous portal protection | **PASS — 30/30** | Prior external matrix and independent repetition; no exposed portal HTML/assets |
| Approved reviewer authentication | **PASS — 8/8** | Prior independent browser checks; external logs corroborate the eight recent logins |
| Live portal policy configuration | **PASS — 6/6** | External current inspection: one Allow each, only `lfcoogle@gmail.com`; no portal Everyone/Bypass; OTP/instant/24h retained |
| Administrative positive-control evaluation | **PASS — 6/6** | External per-policy tests approve the existing reviewer; combined test one approved user, zero blocked |
| Completed negative authentication | **UNVERIFIED** | No authentication event for `websstuffs@gmail.com`; not in the Access user directory, so administrative tester cannot evaluate it |

The retained logs contain ten successful reviewer logins in total, including the eight recent verification logins. Absence of a negative event is not a denial event. The policy-config default-deny inference and positive control do not turn this category into PASS.

**Recommendation:** accept the lack of a completed negative authentication event as a documented residual verification limitation, not an independent release blocker, **only if the owner explicitly accepts it**. Acceptance is not yet recorded. Preserve UNVERIFIED even after acceptance; do not relax a policy, add an IdP, repeat the unsuccessful OTP flow or request broader permissions to manufacture evidence. Application-role/ownership testing remains a separate blocking gate and is not waived by this recommendation.

The external operator's successful logs/GraphQL/directory inspection explains this agent's prior log API 403 as credential-environment permissions, not absent applications. Retain the legacy zone Access API 403 as a tooling limitation in this environment. No broader permission is requested.

The four API-created root/wildcard applications and the existing two custom-domain apps remain the baseline. Never enable Pages-managed Access protection or recreate/modify/delete them. The API Bypass remains as approved and does not grant application privileges.

The public `kissmet-www-staging` project is direct upload, no Git integration and zero deployments at last verification. Its authorized custom-domain association and newly added CNAME are verified active. DNS inspection was resolved using the existing dashboard; no credential permission was widened. These prior findings are preserved, not re-investigated here. Production is unchanged.

## Locally tested but undeployed

- Exact staging CORS origins from the retained deployment inventory, including the actual Resident hashes/alias, and separate Admin origins. Credentialed preflight/GET, hostile-origin rejection and real local-browser checks pass. Current live Worker still has the earlier allowlist; the proposed change is not deployed.
- Public staging artifact: noindex/nofollow metadata and response headers; anonymous same-site enquiry through the existing public API/reception workflow; Apply Now to restricted staging Resident; staging-only form/link/API targets. Local artifact and integration evidence passes; nothing uploaded.
- Maintenance and migration artifacts remain unapplied remotely. No live freeze, candidate deployment or migration success is claimed.

## Blocked live application tests — NOT FAILED

Scoped owner-authorized read-only inspection confirms existing Residents 1 and 3 can be proposed for reuse. Resident 1 already has cancelled application 1; preserve it. Resident 3 has no application. Resident 2 has approved application 2, two bookings and one payment and is excluded from tests/provisioning. No Reception account was found in the scoped role query; existing staging.admin is an optional privileged control.

The revised [proposal](CYCLE_2A_AUTHORIZATION_TEST_PROPOSAL.md) requests **one Reception account, no new Residents and two ordinary draft applications for existing Residents 1 and 3**. No actual draft IDs exist yet. Provisioning and subsequent normal authentication/GET-only tests each need separate approval. No session or role/ownership result is claimed from metadata inspection.

## Mandatory migration 0024 safety

Existing PR #47 correction at fbe58fc is present through the stack. Booking and document application links are saved before the applications rebuild and restored afterward with foreign keys enabled. Both populated regression tests pass; the isolated local Wrangler pre-0024 and remaining-chain rehearsal passes original-value/relationship comparisons and integrity/FK checks. See [owner follow-up](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md) and its sanitized evidence. No duplicate correction was implemented.

Staging already applied 0024; preserve the ledger and historical repair, never replay it. Pending staging path remains 0032→0033 after fresh ledger verification and G3/G4 authorization. Future production requires its own fresh backup, isolated restore and corrected pending-path relationship rehearsal; synthetic evidence does not satisfy that gate. Production remains unauthorized.

## Fresh repository review

Fresh owner-follow-up snapshot: `review-evidence/cycle2a/owner-followup-repository-review.json`; prior snapshot retained: `review-evidence/cycle2a/final-repository-review.json`; merge settings: `final-merge-settings.json`. Main head is `5260998fd54cdd1f6d6039ffac1dd66992a339f6`.

| PR | Reviewed head | Current base | GitHub mergeability | Direct head checks |
|---|---|---|---|---|
| #47 | `53d8c6f6a4d42838afc0dd1cfb66c25c1c76dfc4` | main | MERGEABLE / CLEAN; draft | No rollup returned |
| #48 | `bc17efc93834b8e23d3577b837c06a5a371281b8` | safeguards | MERGEABLE / CLEAN; draft | No rollup returned |
| #49 | `4bb604b1e84c90f58e22996412b6ce0671aeb0a6` | admin | MERGEABLE / CLEAN; draft | No rollup returned |
| #50 | `0b1f7ba3152ed7cb81140a9d260a4b924b455b03` | resident | MERGEABLE / CLEAN; draft | Four SUCCESS |
| #51 | `b33fe01d70f988045b890b27288c2580bfbcdd7b` before this owner-follow-up documentation update | validation | MERGEABLE / CLEAN; draft | Four SUCCESS |

Each parent head is an ancestor of its successor, and each successor base matches the preceding branch. No ancestry break or current-target merge conflict was found. The tested stacked #51 head includes earlier changes; this is not a claim of direct current-head CI on #47–#49. Fresh CI on the documentation update must also pass and is linked from the current PR head. These reviewed SHAs are not approval to merge a later changed head.

Merge commits, squash and rebase are technically enabled. Main's API protection flag is false; user approval and release gates are operational requirements, not falsely described as enforced branch protection. No repository setting was changed.

Three cosmetic #51 line-ending/EOF warnings in release metadata were normalized as a formatting-only review cleanup; no CORS value, application implementation or production file is changed by that normalization. Original external evidence is preserved untouched, including its intentional Markdown hard line breaks. No new feature/test development cycle is introduced.

G1 must explicitly authorize the draft-to-ready transitions required by GitHub as well as the merges; no such transition is authorized now. After explicit merge approval, use ancestry-preserving merge commits in order **#47 → #48 → #49 → #50 → #51**. Retarget each next PR only after its dependency merges, recheck its diff/mergeability and CI, and stop on changes or conflicts. Do not mark drafts ready or merge now. Squashing/rebasing the stack requires a separately reviewed rewritten chain; do not silently substitute strategies. Pin the resulting main SHA and successful checks before any remote release action.

## Deployment-window checks

These cannot truthfully pass before the actual approved window:

- Deploy the standalone maintenance perimeter, stop cron, drain prior work and activate the explicitly approved staging maintenance bootstrap/control guards. Verify the freeze before backup.
- Capture a fresh frozen export, checksum, UTC time and recovery bookmark. Restore to a new isolated local target and compare all original records/relationships/schema objects with foreign keys on; rehearse pending 0032 then 0033. Prior backup evidence is supporting evidence only.
- Apply approved pending migrations once, preserve the active freeze and compare the real post-migration data. Do not replay 0024 or guess missing relationships.
- Deploy pinned frozen Worker and staging Pages artifacts without preview-branch uploads; preserve Access. Confirm deployed CORS, noindex, anonymous enquiry/staging destinations, maintenance screens, cron/connector/SMS/storage suppression and operator-key verification.
- Pages uploads create **new immutable deployment hashes**. Read the resulting inventory, review any required exact CORS additions and obtain the bounded configuration approval before claiming those new hash origins support API operations. Do not pre-invent hashes, trust wildcard origins, or change Access. Stable custom/root origins can be checked immediately, but new-hash functional checks cannot be silently waived.
- Repeat authenticated application-role and ownership tests on the actual candidate, with controlled records. Current-baseline testing alone does not verify an undeployed candidate. A public enquiry submission or any other write smoke needs distinct explicit permission and an approved synthetic record plan.
- Deploy resume configuration while DB freeze remains active; verify job suppression; only then use the separately authorized reopening step. Reopening ends the rollback-to-old-backup safety window: refreeze and take a new backup if later failure occurs; never overwrite intervening valid writes.

## Final checklist and owner decisions

- [x] Evidence reviewed/preserved; five Access categories separated accurately.
- [x] Existing infrastructure and local-versus-live evidence distinguished.
- [x] PR dependency, ancestry, current-target mergeability, drafts and available CI reviewed.
- [x] Minimal synthetic fixture proposal and exact non-destructive test scope prepared, not executed.
- [ ] Owner explicitly accepts or declines the **UNVERIFIED negative-authentication residual**. No policy workaround is recommended.
- [ ] Owner supplies suitable existing test identities/records, or separately authorizes the limited fixture proposal; then application checks pass under the agreed scope.
- [ ] Final exact review head/CI is pinned; each authorization gate is approved separately when its preconditions are met.
- [ ] Actual deployment-window checks pass before reopening.

See [separate release approval gates](CYCLE_2A_RELEASE_APPROVAL_GATES.md). This package prepares a request; it does not issue or assume approval. **NO-GO for execution now.** No Cloudflare investigation will be repeated without new evidence of a security defect.
