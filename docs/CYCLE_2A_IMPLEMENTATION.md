# Correction Cycle 2A — implementation and review evidence

> CURRENT STAGING DEMO STATE (5 December 2026, UTC−4): [final readiness, walkthrough and preserved evidence](MANAGEMENT_DEMO_FINAL_READINESS.md). Approved PR55 is merged/deployed at `56fcadea7011d77b3154686639381d450c8ef79a`; core synthetic workflow, receipt download, allocation and eight notification actions PASS. Staging reopened; SMS mock; protected records and financial history preserved. Earlier holds/authorization statements below remain historical. Live reviewer SMS and hardware verification remain unresolved; production is not authorized. STR2-001–009 remain reserved.

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


> Current owner follow-up: [verified existing fixtures, revised minimum proposal and mandatory 0024 safety gate](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md). This supersedes earlier unverified fixture assumptions and three-new-account proposals. No provisioning or live sign-in/testing has been authorized. Staging 0024 must never be replayed; future production retains a separate backup/restore/rehearsal gate.


> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

> CURRENT FOLLOW-UP: [remaining blockers and exact staging CORS diff](CYCLE_2A_REMAINING_BLOCKERS.md). DNS inspection was resolved via the existing authenticated dashboard; the authorized staging domain and new CNAME are active. Exact CORS proposals are locally verified but undeployed; live role/ownership and definitive negative-identity checks remain open. Historical blocker states below are superseded by that report.

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

**Review corrections:** see [Cycle 2A review follow-up](CYCLE_2A_REVIEW_FOLLOWUP.md) for the eight review points, updated evidence and unresolved infrastructure blockers.

Baseline: `5260998`. Review only: nothing merged, migrated remotely or deployed.
The supplied register, specification and HTML remain the requirement sources.
The owner waived HTML browser interaction after source review. Actual application
screens below were exercised in a browser against the real Worker routes and
services, using isolated in-memory SQL/R2 adapters and synthetic local records.
They are not staging screenshots or approved design replacements.

## Traceability

| Requirements | Implementation / evidence | Review state |
|---|---|---|
| STR2-001–009 | Original wording unavailable; unchanged reserved entries | Pending reconciliation |
| STR2-010,013,014,016,052,053 | Per-file authorized verification/rejection; mandatory rejection reasons; staff names and transactional decision history; private image/PDF preview and download; server and SQL approval gates; separate legacy approval review queue; replacement lineage | Implemented; reviewer acceptance pending |
| STR2-011,012 | Existing staff registration/account routes and permission boundaries retained; backend integration regressions run | Regression checked; live authenticated acceptance pending |
| STR2-015,017–022,024,025 | Connected workflow states; actual blockers/responsible roles; session names; agreement editor replaces details surface; save refreshes application/tasks and exposes exact View Agreement link | Implemented; local browser creation walkthrough passed |
| STR2-023,026–028,034,035 | GHS decimal editor with safe integer minor units; occupancy rate snapshot separate from physical room/bed; fee-inclusive full threshold; approved partial policy retained; real pending totals; booking metrics, tabs and fixed contextual footer | Implemented; financial/concurrency regressions passed |
| STR2-029–032 | Independent Admin scroll containers, navigation scroll reset, fixed dialog headers/footers, responsive layouts | Implemented; desktop and Resident mobile observed; primary Admin mobile/keyboard checks are recorded in the review follow-up |
| STR2-033,036–039 | Resident-scoped persisted event/read state; transactional lifecycle triggers; exact owned application/booking/document/payment/receipt/refund/maintenance/allocation links; shared bell count | Implemented; agreement notification opened exact booking, unread 5 to 4 without completing work |
| STR2-040–044 | Full obligation on dashboard, active record selection ahead of archived records, agreement-ready next action and approved-application review link; application history and operational empty states | Implemented; desktop/mobile walkthrough and automated regressions |
| STR2-045,046,056–059 | Booking-scoped current/history finance; backend ownership/status/agreement checks; atomic outstanding capacity including reserved evidence; identical pending evidence protection; explicit audited historical staff settlement reason; historical reads remain | Implemented; staging relationship investigated read-only, no transfer |
| STR2-047–051 | Management-configurable external instructions, evidence-specific actions, owned slip/document previews, authorized receipt view and printable HTML download | Implemented; no invented payment destination; local receipt download inspected |
| STR2-054,055 | Profile removes internal codes; server protects changes to verified names and existing gender, retaining initial gender capture; active allocation gender corrections remain staff-only | Implemented; regression coverage added |

## Verification

- Backend: 622 tests passed; suite includes migration,
  payment concurrency/eligibility, permission, ownership, event/read-state and
  verified identity regressions in `cloudflare/tests/cycle2a-safeguards.test.ts`.
- Admin: 278 tests passed. Resident: 196 tests passed. Connector: 349 passed,
  20 hardware-dependent tests skipped. No hardware was contacted.
- All application typechecks passed; both `build:staging` bundles built locally.
- Full and production-only dependency audits: zero vulnerabilities in API,
  Admin, Resident and connector packages.
- Windows build-guard tests now invoke Vite's JavaScript entry with Node.
- CI validates all four packages on Node 22; no deploy step is included.
- Synthetic migration regression exercises 0024 in a transaction with foreign
  keys enabled and proves booking/document application links survive. The fresh actual-backup rehearsal is now recorded separately in the review follow-up.

## Actual interface evidence

![Admin document review](review-evidence/cycle2a/admin-application-review.jpg)
![Private document preview](review-evidence/cycle2a/admin-document-preview.jpg)
![Agreement editor](review-evidence/cycle2a/admin-agreement-editor.jpg)
![Booking details](review-evidence/cycle2a/admin-booking-details.jpg)
![Resident notifications](review-evidence/cycle2a/resident-notifications.jpg)
![Resident agreement](review-evidence/cycle2a/resident-agreement.jpg)
![Resident approved application at 390px](review-evidence/cycle2a/resident-application-mobile.jpg)
![Historical receipt](review-evidence/cycle2a/resident-receipt.jpg)

Resident mobile application: viewport width 390, document scroll width 375.
The receipt download contains human labels and GHS amounts, without internal
record IDs. Closing it restores focus to View receipt. The agreement remains
pending after reading its notification; no room or bed was allocated by pricing.

## Staging findings — read-only

`KSM-PAY-0001` is verified for GHS 1,000 on completed `KSM-BKG-0001`.
`KSM-BKG-0002` is a separate pending booking: GHS 1,000 accommodation plus
GHS 10 maintenance, with zero net verified payment. Both reference application 2.
That shared application does not authorize moving credit. No transfer was made.

Active identity-document duplicate preflight returned no rows. Staging ledger
already includes 0031; new 0032 has not been applied. Query metadata reported
zero changes, zero rows written and `changed_db: false`.

Pages project inventory reports Git Provider: No. Publishing code for review
does not authorize a Pages or Worker deployment. No Cloudflare configuration
was changed.

## Release gates still open

- Owner review and approval of focused PRs and actual interfaces. No requirement
  is closed by this ledger; reserved STR2-001–009 must be reconciled separately.
- Review the additive 0032 migration and the documented 0024 strategy. Never
  replay 0024 on staging or guess previously lost relationships.
- Fresh backup restore and 0032 rehearsal are now completed locally; see the follow-up and sanitized comparison evidence. No remote migration is authorized.
- Verify a real deployment write freeze, including cron, before any future
  approved migration. This branch does not provide or activate a maintenance mode.
- Protect staging pages.dev and preview hosts, prepare a separate staging public
  website/Apply Now target, and complete authenticated staging smoke tests after
  approval. These infrastructure changes remain unapplied.
- Reconcile the pre-existing SYN-SMOKE-0001 and unaudited period toggle from the
  earlier staging report. No records were deleted or settings changed here.
- Primary Cycle 2A Admin mobile, keyboard, modal and focus checks are recorded in the follow-up. Formal agreement acceptance remains undecided and is not a payment gate.

No production, live SMS/gateway, Pi or MikroTik changes; no staging reset or seed.

## Release stabilization addendum

See [Cycle 2A release stabilization](CYCLE_2A_RELEASE_STABILIZATION.md) for maintenance enforcement, proposed staging-only infrastructure impact, ordered release and rollback steps, evidence and outstanding gates. This addendum does not allocate STR2-001–009. Printable HTML receipts are accepted; native PDF generation is a future enhancement. No remote changes or merge are authorized.

## Authorized public staging corrections completed locally

The two public-site artifact blockers are resolved locally: generated noindex metadata/headers and an anonymous enquiry form using the existing public staging API and reception workflow. Production files are unchanged. See [corrections and verification evidence](CYCLE_2A_PUBLIC_STAGING_CORRECTIONS.md), including the exact future dashboard steps. Earlier descriptions of these two blockers are historical; deployed verification and administrative changes remain pending explicit approval. The legacy Access API 403 remains a tooling limitation, not evidence of absent applications. STR2-001–009 stay reserved.

## Remaining-blocker follow-up

See the current report and scoped evidence. PRs #47–#51 remain draft; no merge, migration, Worker/Pages deployment or business-record mutation is authorized. Existing Access apps and production remain unchanged.
