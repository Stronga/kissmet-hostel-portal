# Cycle 2A — review follow-up

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

PRs #47–#50 remain drafts. No merge, remote migration, deployment, production
change, live SMS/payment, or hardware operation is authorized or performed.

## Review disposition

| Point | Correction and evidence | Status |
|---|---|---|
| 1. Enabled payment methods | Resident selector contains only methods returned by the enabled/nonblank instructions endpoint. No usable method disables creation. Backend checks creation, evidence upload and final submission, including a method disabled after draft creation; the atomic writes recheck configuration. Staff historical entry remains a separate authorized path. | Corrected; missing/disabled/blank and post-draft disable regressions pass |
| 2. Current vs history | Current-booking records have their own section. Historical records are grouped under their booking, with an explicit explanation that they do not reduce the current balance. Owned links, slips and receipts remain accessible. | Corrected; group isolation regression and actual screenshot |
| 3. Event retries | Durable `resident_notification_events` holds unique business-event keys and payload. Update events use monotonic per-source versions; insert events use stable source IDs. Delivery copies the same event key with conflict suppression. Retrying event insertion/delivery produces no duplicate; a genuine verify/reject/verify cycle creates three distinct events. Source change, event and notification commit together. | Corrected; replay and recurring-decision regression |
| 4. Receipts | Plain text was insufficient. Owned receipt data now includes payer, booking and issuing staff. The view and download share human-readable fields, localized GHS/date/status/method labels. Download is branded A4 print-ready HTML with escaped data and VOID treatment, usable with browser Print / Save as PDF. | Corrected format; owner visual acceptance remains required. A native PDF file/signature is not implemented |
| 5. Admin acceptance | Browser checks covered 320px application, 390px booking/editor, 768px tablet, document preview and navigation drawer. No page overflow. Tab/Shift+Tab wrap, arrow-key booking tabs, Escape, fixed modal edges and focus return were exercised. Found and fixed parent-modal interception of preview Escape/Tab and hidden preview focus candidates. | Primary Cycle 2A surfaces checked; not a claim of exhaustive browser/device or every Admin module coverage |
| 6. Fresh restore + 0032 | A fresh staging export was restored in isolated SQLite and local D1. Existing row data, original columns, relationships and schema objects were compared; integrity and foreign-key checks pass. Raw backup remains outside Git. Sanitized comparison results are attached. | Local rehearsal passed; no remote migration |
| 7. Freeze / Pages | Current Worker has no enforced maintenance/write-freeze mode. Scheduled expiry has no freeze guard. Public hostname probes returned Cloudflare 403/error 1010, which cannot establish correct Access policy coverage. | **Release blocker; not freeze-ready or Access-verified** |
| 8. Report | This follow-up corrects the earlier text-receipt and notification-key claims, records the new tests/rehearsal/screenshots, and distinguishes completed local checks from live release gates. | Updated |

## Acceptance observations

Synthetic localhost data only. No resident identity documents or records from the
fresh staging backup were loaded into the browser previews.

| Check | Observed result |
|---|---|
| 390px booking modal | Dialog x=12, width=366; page scroll width=390. Header y≈62 and footer bottom≈839 stayed fixed while body scroll reached 751px |
| Keyboard booking modal | Shift+Tab from Close -> View payments; Tab from final action -> Close; ArrowRight selected Payments; Escape closed; table View opener regained focus |
| Private document preview | Explicit Tab wrapping between Close preview and Download; Escape closes preview only, leaves parent open, and restores View Ghana Card |
| Mobile drawer | Shift+Tab from Close -> Settings; Escape closes drawer and restores Open sidebar menu |
| 320px application | Dialog x=12, width=296; page scroll width=320 |
| 768px tablet | Page scroll width=768 |
| 390px agreement editor | One dialog, no nested details surface; GHS decimals calculated correctly; Shift+Tab first field -> Save, Tab Save -> first field; fixed footer in viewport; Escape returns to application details |
| Resident payment methods | Synthetic configuration enabled only Bank Transfer; selector contained only Bank Transfer |
| Receipt | Owned historical receipt showed payer, booking, GHS 1,000, method and issuer. Printable HTML downloaded; closing restored View receipt |

![Admin mobile booking keyboard check](review-evidence/cycle2a/admin-mobile-keyboard.jpg)
![Admin narrow application](review-evidence/cycle2a/admin-application-320.jpg)
![Admin agreement editor](review-evidence/cycle2a/admin-agreement-mobile-review.jpg)
![Separated current and historical finance](review-evidence/cycle2a/resident-payment-separation-review.jpg)
![Revised receipt](review-evidence/cycle2a/resident-receipt-review.jpg)

## Fresh backup rehearsal

Fresh staging export: 114,932 bytes; SHA-256
`9ad0c43a8358dc551ec4787017526e3857a01622f90af25792f668aec3d786fd`.
The raw export and ordered restore copy are private local artifacts outside the
repository. Tables are created before row inserts, then indexes/triggers/views;
restoration occurs in a transaction with foreign-key enforcement.

All 50 pre-existing tables were compared by sorted canonical row hashes over
their original columns. Booking and document application links are unchanged.
Existing indexes and triggers are preserved. `foreign_key_check` returned no
rows and `integrity_check` returned `ok`. Wrangler’s actual local migration runner applied only 0032 and appended exactly one migration-ledger entry; original ledger rows are unchanged. The new document review/event tables
and pricing/version columns are additive. The sanitized JSON includes each
table comparison; it contains no exported row values, passwords, OTPs or sessions.

0024 was already applied in this staging backup and was not replayed. Its fix
for databases not yet migrated remains covered by the independent transactional
regression and documented migration strategy. This rehearsal is not approval
to migrate staging or production.

## Write-freeze readiness — BLOCKED

Evidence: `cloudflare/src/index.ts` schedules `runAllocationExpiry` without a
freeze check. `cloudflare/src/services/allocation-expiry.ts` writes expiry state,
internet revocation state and staff tasks. `wrangler.toml` defines `15 0 * * *`
(00:15 UTC / 20:15 UTC−4 on the previous local date). This is configuration
evidence; no live scheduled-job suspension or freeze was activated or tested.

Restricting portal access alone is insufficient: direct API/auth/public/connector
requests and scheduled jobs can write. No authoritative app-wide freeze switch
exists in this branch. A deployment window must not proceed on the basis of
quiet row counts or zero current allocations.

Before any separately approved migration, require an enforceable gate for all
write paths, suspension or verified freeze handling of scheduled jobs, draining
in-flight work, and probes proving blocked application/auth/connector writes and
zero scheduled writes. Then take and verify the backup, migrate and smoke-test,
and reopen writes only after explicit operational approval. These steps remain
unperformed; no runtime configuration was changed to simulate readiness.

## Remaining Cloudflare Pages restrictions

The earlier staging report identified unprotected pages.dev hosts. Current
unauthenticated probes of these six hosts returned 403 with body `error code:
1010` from Cloudflare:

- `kissmet-admin-staging.pages.dev`
- `kissmet-portal-staging.pages.dev`
- `47de7baa.kissmet-admin-staging.pages.dev` (current Admin deployment)
- `69bb0c8d.kissmet-admin-staging.pages.dev` (existing Admin preview)
- `staging-admin.kissmetgroup.org`
- `staging-portal.kissmetgroup.org`

Those denials are not proof of an identity-based Access policy. Do not mark the
old exposure finding fixed. Administrative policy evidence and allowed/denied
identity checks are still required for both custom domains, project pages.dev
roots, deployment hashes, preview subdomains and branch aliases. A wildcard for
subdomains does not by itself prove root-host coverage.

The separate public staging website/Apply Now target remains a release gate.
No Access application/policy, Pages project, DNS, deployment or Worker trigger
was changed here. Pages inventory shows no Git provider integration.

## Validation

Backend: 622 passed. Admin: 278 passed. Resident: 196 passed. Typechecks and
final staging builds are recorded with the updated PR stack. Dependencies are
unchanged; CI reruns full and production-only audits. The connector is unchanged.

No merge approval is requested while write-freeze and Access verification remain
open. STR2-001–009 remain reserved, and formal agreement acceptance remains
undecided.

Reproduce the data comparison locally with `python cloudflare/scripts/verify-restored-backup.py --backup <private-export.sql> --local-d1-file <isolated-miniflare.sqlite> --report <comparison.json>`. The verifier opens the D1 file read-only and requires exactly the expected new migration entry. See `review-evidence/cycle2a/fresh-backup-comparison.json` and `fresh-backup-rehearsal.json` for sanitized results.

Draft review stack: [#47 backend](https://github.com/Stronga/kissmet-hostel-portal/pull/47), [#48 Admin](https://github.com/Stronga/kissmet-hostel-portal/pull/48), [#49 Resident](https://github.com/Stronga/kissmet-hostel-portal/pull/49), [#50 validation/evidence](https://github.com/Stronga/kissmet-hostel-portal/pull/50).
