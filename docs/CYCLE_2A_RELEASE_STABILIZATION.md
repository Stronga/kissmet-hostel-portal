# Cycle 2A release stabilization — preparation in progress

> Current owner follow-up: [verified existing fixtures, revised minimum proposal and mandatory 0024 safety gate](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md). This supersedes earlier unverified fixture assumptions and three-new-account proposals. No provisioning or live sign-in/testing has been authorized. Staging 0024 must never be replayed; future production retains a separate backup/restore/rehearsal gate.


> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

> CURRENT FOLLOW-UP: [remaining blockers and exact staging CORS diff](CYCLE_2A_REMAINING_BLOCKERS.md). DNS inspection was resolved via the existing authenticated dashboard; the authorized staging domain and new CNAME are active. Exact CORS proposals are locally verified but undeployed; live role/ownership and definitive negative-identity checks remain open. Historical blocker states below are superseded by that report.

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

No merge, remote migration, deployment, DNS change or Cloudflare infrastructure change is authorized or performed. PRs #47–#50 remain drafts. STR2-001–009 remain reserved; no requirements have been inferred for those IDs.

Branded printable HTML receipts are accepted for this release. Native PDF receipt generation is a future enhancement.

## Maintenance implementation

The request gate precedes authentication, audit and rate-limit writes. While frozen it rejects ordinary requests, including GET routes that can have side effects. Fixed health and operator-key-protected verification endpoints remain available. Both portals display the maintenance notice and poll for recovery without deliberately deleting stored sessions.

Migration 0033 adds a singleton operator control and INSERT/UPDATE/DELETE guards on canonical application tables. The staging bootstrap installs guards before migration 0032, including the staging-only OTP inbox. Bootstrap preserves business records. Migration 0033 preserves an already-active freeze. The operator control and migration ledger are intentional operator-only exceptions, not application endpoints.

Scheduled work checks the freeze before enqueueing; connector, SMS and storage dispatches recheck immediately before dispatch. Previously dispatched external operations must drain before backup: no mechanism can recall an already-sent external request. A schema-independent maintenance Worker provides a safe migration/rollback perimeter with no scheduled jobs or external mutation bindings.

Three proposed, isolated staging configurations cover standalone maintenance, frozen full application, and resumed scheduling. The canonical production configuration and original public website are unchanged. Invalid nonempty maintenance environment values fail closed.

## Cloudflare Access findings and proposed impact

Read-only audit: account-level Access application enumeration returned zero applications. Legacy zone-level Access enumeration returned 403. Pages metadata does not establish protection. Coverage is therefore **unverified**, not certified secure. The earlier anonymous 403/error-1010 responses do not prove an Access login policy.

Before any remote action, an authorized Access administrator must reconcile existing applications and approve the reviewer identities. Protect both staging portals' custom domains, root pages.dev names and wildcard deployment/branch aliases. No Everyone or Bypass policy is proposed. Enabling Pages preview Access alone does not protect the root pages.dev name or custom domain. Existing preview hashes must be included, not only the latest deployment.

Proposed new direct-upload Pages project: `kissmet-www-staging`, with a separately approved staging custom domain. Its generated Apply Now link is `https://staging-portal.kissmetgroup.org/register`; enquiry also points to staging. No production domain, source file, Git integration or Pages project is modified. The generated staging artifact is ignored by Git and reproducible with `node cloudflare/release/build-staging-public.mjs`.

The proposed impact is restricted access to staging hostnames and previews for approved reviewers, a separate staging website, and temporarily unavailable staging write operations during release. Access/DNS settings must be snapshotted before changes. Any public staging website exception requires an explicit policy decision; it must not accidentally expose either portal.

References: [Pages preview deployment protection](https://developers.cloudflare.com/pages/configuration/preview-deployments/) and [Pages Access limitations](https://developers.cloudflare.com/pages/platform/known-issues/).

## Exact release order — future execution requires explicit approval

1. Review the stabilization diff, evidence, identity allowlist and hostname inventory. Complete remaining tests, actual-interface screenshots and bootstrap→0032→0033 restoration comparisons. Keep all PRs draft until review is complete. Merge the approved stack in dependency order, then stabilization; pin resulting commit and artifacts.
2. Snapshot staging Worker settings, schedules, secrets **names**, Pages deployment identifiers, Access policies and DNS records. Retain the previous application assets and a schema-independent maintenance artifact. Verify every command targets staging Worker `kissmet-hostel-api-staging` and D1 `958f10b6-a7a6-4943-8c20-afe9b97e6388`.
3. Apply separately approved Access and staging-site configuration. Test anonymous denial and approved reviewer access on custom, root pages.dev, deployment-hash and branch-alias URLs. Stop if any route is unexpectedly public or reviewers cannot enter.
4. Install the operator verification secret securely. Deploy `cloudflare/release/staging-maintenance.wrangler.toml` only after deployment approval. Its cron list is empty. Drain previous Worker requests, scheduled executions and external dispatches; confirm maintenance health and blocked write probes.
5. Apply `cloudflare/release/staging-maintenance-bootstrap.sql` to staging only. Confirm `deployment_maintenance.active=1`, unchanged business counts, clean relationships, and rejected direct application-table writes. Do not run bootstrap on production.
6. While frozen, export a fresh staging backup and record its checksum, time and D1 recovery bookmark. Restore it into a new isolated local database; apply 0032 then 0033 there first. Compare every original business row/column, relationships and schema objects. No seed, reset or destructive cleanup is permitted.
7. After explicit remote-migration approval, apply pending staging migrations in order: 0032, then 0033. Confirm only intended ledger/schema additions, unchanged original business data, clean foreign keys and active freeze. Halt on any mismatch.
8. Deploy the full application using `staging-frozen.wrangler.toml` (environment freeze on, no cron), then approved staging portal/public assets. Confirm both portal maintenance messages, fixed authorized health/verification, blocked writes, no connector/SMS dispatch and protected hostname coverage. Capture actual screenshots and counts.
9. Deploy `staging-resume.wrangler.toml` while the database control **remains active**. The normal cron is restored but skips work because the shared control is still active. Verify this before reopening.
10. Only after successful checks, disable the shared freeze with an operator update of singleton id=1, incrementing generation and recording reason/time. Verify the environment mode is 0, both portals recover and approved read-only smoke checks pass. Any mutation smoke test needs an agreed test record and cleanup plan; never erase existing records.
11. If deployment fails before reopening, keep maintenance active and deploy the standalone maintenance artifact. Restore the matching backup/recovery bookmark only under the forced maintenance perimeter, verify all original rows and relationships, then restore compatible assets. Do not expose an unguarded old Worker during restore. Reopening requires successful verification and approval.
12. If failure occurs after reopening, activate the shared freeze first, return to standalone maintenance and capture a new backup. Do not overwrite legitimate intervening writes with an old backup. Reconcile them and obtain approval for the exact recovery action before proceeding.

Operator activation SQL: `UPDATE deployment_maintenance SET active=1,generation=generation+1,reason='approved release freeze',changed_at=CURRENT_TIMESTAMP WHERE id=1;`

Operator deactivation SQL: `UPDATE deployment_maintenance SET active=0,generation=generation+1,reason='verified deployment or rollback',changed_at=CURRENT_TIMESTAMP WHERE id=1;`

The standalone artifact always forces maintenance regardless of the database flag; deactivation requires the verified resume artifact as well as inactive database control.

## Outstanding release gates

- Access administrator visibility and approved reviewer identities; full current hostname/alias coverage verification.
- CI evidence is complete for implementation head `69b23f74d0fdf55869b915a47f5e191b9a64ea1d`: [all four validation jobs passed](https://github.com/Stronga/kissmet-hostel-portal/actions/runs/47011377238). Final local suites pass: 628 backend, 280 Admin and 198 Resident tests. Both staging builds, backend typecheck and all three Worker configuration dry runs pass.
- A newly captured frozen backup remains mandatory at release execution. Preparation rehearsal using the previously captured fresh staging export passed in isolated SQLite and the actual local D1 runner: all original rows/columns across 50 tables unchanged, original schema objects preserved, all application tables guarded, foreign keys clean and integrity OK. See `review-evidence/cycle2a/kissmet-stabilization-d1-evidence.json`.
- Explicit review and approval of draft stabilization PR #51 and the separate remote infrastructure proposal.

This preparation report is not merge or deployment approval. Earlier 0032-only rehearsal evidence remains valid for that earlier scope and does not substitute for the expanded rehearsal above.

## Actual interface evidence

Local real-application previews used an empty isolated database and no remote bindings. Resident automatic polling recovered to sign-in; Admin Check again recovered to sign-in. The Resident preview had a stale synthetic session, correctly rejected after reopening; this is not evidence of a valid session expiring during maintenance. Notice tests separately cover stored-token retention. Screenshots: `review-evidence/cycle2a/stabilization-admin-maintenance.png`, `stabilization-resident-maintenance.png`, `stabilization-admin-recovered.png`, `stabilization-resident-recovered.png`. Prior Cycle 2A screenshots remain in the same evidence directory.

## Command templates for the approved execution window

These commands are documentation only and must not be run remotely before explicit approval. Run from `cloudflare`; verify account and staging resource identifiers before each step. Secret values are entered securely and never pasted into reports.

```powershell
# Standalone perimeter, then bootstrap; drain old work before the backup.
wrangler secret put MAINTENANCE_VERIFICATION_KEY --config release/staging-maintenance.wrangler.toml
wrangler deploy --config release/staging-maintenance.wrangler.toml
wrangler d1 execute DB --remote --config release/staging-maintenance.wrangler.toml --file release/staging-maintenance-bootstrap.sql
wrangler d1 export DB --remote --config release/staging-maintenance.wrangler.toml --output <private-frozen-backup.sql>
wrangler d1 time-travel info DB --config release/staging-maintenance.wrangler.toml
# Complete a new isolated local restore/comparison before the remote runner.
wrangler d1 migrations list DB --remote --config release/staging-frozen.wrangler.toml
wrangler d1 migrations apply DB --remote --config release/staging-frozen.wrangler.toml
wrangler deploy --config release/staging-frozen.wrangler.toml
# Upload only approved staging portal artifacts, then isolated public artifact.
wrangler pages deploy ../admin-frontend/dist --project-name kissmet-admin-staging --branch main
wrangler pages deploy ../resident-frontend/dist --project-name kissmet-portal-staging --branch main
wrangler pages deploy release/generated/staging-www --project-name kissmet-www-staging --branch staging
# Verify while frozen, deploy resume with DB control still active, verify again.
wrangler deploy --config release/staging-resume.wrangler.toml
# Only then execute the operator deactivation SQL above against staging DB.
# Failure: redeploy standalone perimeter; retain freeze throughout restoration.
wrangler deploy --config release/staging-maintenance.wrangler.toml
# Restore only the approved recorded bookmark after checking intervening writes.
wrangler d1 time-travel restore DB --config release/staging-maintenance.wrangler.toml --bookmark <approved-bookmark>
```

Access/DNS application is deliberately a separate approval step; the proposal file requires reviewer identities and reconciliation of existing policies. No script automatically creates overlapping policies.

## Draft review

Separate stabilization PR: [#51](https://github.com/Stronga/kissmet-hostel-portal/pull/51), based on the validation branch for #50. PRs #47–#50 were verified open and draft. CI must pass before review completion; no merge or deployment is requested.

The recorded CI run includes backend, Admin, Resident and connector tests, typechecks, staging builds where applicable, and full/production dependency audits. No application changes were made after the verified implementation head; this evidence update only records the result.

## Administrator authorization follow-up

The stabilization approach is provisionally accepted. The [Access authorization checklist](CYCLE_2A_ACCESS_AUTHORIZATION_CHECKLIST.md) records pending administrator inventory, reviewer identities, public-site visibility, conditional configuration delta, conflict review and access test matrix. It is not a final go/no-go decision. PRs #47–#51 stay draft; no remote change is authorized.

## Verified administrator inventory received

The owner supplied the verified three-application inventory and sole reviewer allowlist. The [final Access plan](CYCLE_2A_ACCESS_FINAL_PLAN.md) supersedes earlier inventory-pending conclusions and reviewer-only public-site proposals. It includes the supported Pages root/preview dashboard procedure, configuration diff, API Bypass assessment, indexing and anonymous-enquiry blockers, test matrix and current NO-GO checklist. No remote settings or application code were changed.

## Authorized public staging corrections completed locally

The two public-site artifact blockers are resolved locally: generated noindex metadata/headers and an anonymous enquiry form using the existing public staging API and reception workflow. Production files are unchanged. See [corrections and verification evidence](CYCLE_2A_PUBLIC_STAGING_CORRECTIONS.md), including the exact future dashboard steps. Earlier descriptions of these two blockers are historical; deployed verification and administrative changes remain pending explicit approval. The legacy Access API 403 remains a tooling limitation, not evidence of absent applications. STR2-001–009 stay reserved.


## Access corrections applied (2026-12-03)

Pages root and preview Access coverage for `kissmet-admin-staging` and `kissmet-portal-staging` was applied under explicit owner authorization and verified anonymously. Approved-reviewer sign-in is pending the owner. See [CYCLE_2A_ACCESS_APPLIED.md](CYCLE_2A_ACCESS_APPLIED.md). No merges, migrations, deployments, DNS or production changes. Release remains NO-GO pending the outstanding gates.

## Remaining-blocker follow-up

See the current report and scoped evidence. PRs #47–#51 remain draft; no merge, migration, Worker/Pages deployment or business-record mutation is authorized. Existing Access apps and production remain unchanged.
