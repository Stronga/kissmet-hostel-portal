# Kissmet Hostel — Second staging review register

> CURRENT CLOSEOUT (6 December 2026): Management presentation complete; staging SMS restored to mock, completed demonstration records preserved. [Post-demonstration backlog and outstanding production gates](POST_DEMONSTRATION_BACKLOG.md) supersede historical active-window readiness statements. No new development or production execution is authorized. STR2-001–009 remain reserved.

> CURRENT STAGING DEMO STATE (5 December 2026, UTC−4): [final readiness report and walkthrough](MANAGEMENT_DEMO_FINAL_READINESS.md) records the owner-approved PR55 merge/deployment, restored frozen backup, preserved records, completed synthetic financial chain, bed 10 allocation and eight notification actions. Core synthetic walkthrough PASS; SMS mock, direct SMS delivery unresolved, hardware not verified and production unauthorized. Earlier hold/PR-draft/gate states below remain historical. STR2-001–009 remain reserved.

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

> CURRENT FOLLOW-UP: [remaining blockers and exact staging CORS diff](CYCLE_2A_REMAINING_BLOCKERS.md). DNS inspection was resolved via the existing authenticated dashboard; the authorized staging domain and new CNAME are active. Exact CORS proposals are locally verified but undeployed; live role/ownership and definitive negative-identity checks remain open. Historical blocker states below are superseded by that report.

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

Correction cycle 2A · 1 December 2026 · Review baseline, not deployment approval.

IDs 001–009 are reserved: original wording could not be recovered. Reconcile with the reviewer before closing the register. Known stabilization findings are recorded separately below; do not assign guessed IDs.

| ID | Finding | Acceptance / status |
|---|---|---|
| STR2-001 | Original wording unavailable | Pending reconciliation |
| STR2-002 | Original wording unavailable | Pending reconciliation |
| STR2-003 | Original wording unavailable | Pending reconciliation |
| STR2-004 | Original wording unavailable | Pending reconciliation |
| STR2-005 | Original wording unavailable | Pending reconciliation |
| STR2-006 | Original wording unavailable | Pending reconciliation |
| STR2-007 | Original wording unavailable | Pending reconciliation |
| STR2-008 | Original wording unavailable | Pending reconciliation |
| STR2-009 | Original wording unavailable | Pending reconciliation |
| STR2-010 | Individual document verification | Authorized staff can verify or reject each document; design approved |
| STR2-011 | Admin-assisted resident registration | Verify existing functionality and permissions |
| STR2-012 | Staff account creation | Confirmed working; regression only |
| STR2-013 | Secure document previews | Private authorized preview and download; design approved |
| STR2-014 | Document verification before approval | Server blocks new approvals until required documents verified |
| STR2-015 | Accurate workflow and next actions | Derive next action and blocker from actual state |
| STR2-016 | Display staff names instead of IDs | Resolve authorized display names |
| STR2-017 | Clean workflow stepper | Connected completed/current/blocked/upcoming states; design approved |
| STR2-018 | Application modal redesign | Compact sections, document cards, sticky actions |
| STR2-019 | Remove technical explanations | Use operational language |
| STR2-020 | Agreement status and action inconsistency | Confirmed defect; existing booking means view, not create |
| STR2-021 | Refresh application after agreement creation | Refresh details and task state after success |
| STR2-022 | Replace Create Agreement with View Agreement | Navigate to exact linked booking |
| STR2-023 | Display and enter all financial amounts in GHS | High; integer pesewas internally, decimal GHS UI |
| STR2-024 | Replace internal session IDs with names | Show session name |
| STR2-025 | Avoid unnecessary nested modals | Single focused surface |
| STR2-026 | Booking Details redesign | Financial summary, stepper, contextual actions and tabs |
| STR2-027 | Verify full-payment confirmation threshold | High; full obligation unless approved policy differs |
| STR2-028 | Contextual booking lifecycle actions | Only authorized eligible actions |
| STR2-029 | Independent sidebar and content scrolling | Separate scroll containers |
| STR2-030 | Reset content scroll on module navigation | Main content returns to top |
| STR2-031 | Fixed modal headers and footers | Only modal body scrolls |
| STR2-032 | Eliminate horizontal page overflow | Responsive desktop/mobile |
| STR2-033 | Applicant notification after agreement creation | Verify and implement persistent event |
| STR2-034 | Separate agreement pricing from physical allocation | Investigate rate model; no premature assignment |
| STR2-035 | Expose accurate pending payment totals | Actual booking-scoped amounts |
| STR2-036 | Resident notification centre and unread indicator | High; persistent per-resident read state |
| STR2-037 | Automatic lifecycle event notifications | High; deduplicated real events |
| STR2-038 | Actionable notification links to exact records | High; authorized deep links |
| STR2-039 | Agreement-ready notification and review action | High; explicit next action |
| STR2-040 | Accurate resident dashboard financial summary | High; show full outstanding obligation |
| STR2-041 | Correct accommodation journey stepper states | Medium; no false completion |
| STR2-042 | Contextual application page after approval | Medium; agreement and next action prominent |
| STR2-043 | Verify complete application history functionality | High; previous applications accessible |
| STR2-044 | Remove developer-facing backend explanations | Medium; meaningful empty states |
| STR2-045 | Separate current and historical booking payments | High; booking-scoped history |
| STR2-046 | Investigate previous verified payment relationship | High; trace KSM-PAY-0001 and KSM-BKG-0002; no automatic transfer |
| STR2-047 | Management-configurable payment instructions | High; no invented bank details |
| STR2-048 | Simplify payment evidence submission | High; external transfer distinct from evidence |
| STR2-049 | Secure resident payment slip preview | Medium; ownership checks |
| STR2-050 | Receipt viewing and downloading | High; authorized receipt access |
| STR2-051 | Resident document card previews | Medium; private preview |
| STR2-052 | Document rejection reasons and replacement workflow | High; version and audit history |
| STR2-053 | Legacy document verification handling | High; no silent invalidation |
| STR2-054 | Simplify resident profile information | Low; remove internal codes and excess text |
| STR2-055 | Verify identity and gender modification safeguards | High; review verified identity and allocation conflicts |
| STR2-056 | Backend enforcement of agreement-dependent accommodation payment eligibility | No new payment without valid agreement and eligible booking |
| STR2-057 | Mandatory booking association for new accommodation payments | Server validates ownership and association |
| STR2-058 | Preserve historical financial access independently of new-payment eligibility | Read-only history remains available |
| STR2-059 | Prevent unauthorized, duplicate or excessive accommodation payment submissions | Server-side validation and concurrency protection |

## Known stabilization findings (unmapped IDs)
- Migration 0024 lost a booking application link; staging repaired from backup. Regression-test relationship preservation before production. Do not rewrite applied migration history without a documented strategy.
- Protect staging pages.dev and preview deployments; isolate staging public website and Apply Now link.
- Add automated CI; rehearse ordered backup restore and enforce deployment write freeze.
- Complete outstanding authenticated smoke tests, expiry/bed hold/internet pending checks. Reconcile isolated SYN-SMOKE-0001 and unaudited period toggle without deleting data silently.

## Release gate
Focused PRs, tests, typechecks, builds, audits, migration rehearsal, actual screenshots and reviewer approval before merge/redeploy. No production, live SMS/payment gateway, Pi or MikroTik changes. No staging reset or synthetic seed. Formal agreement acceptance before payment remains undecided.

## Release stabilization addendum

See [Cycle 2A release stabilization](CYCLE_2A_RELEASE_STABILIZATION.md) for maintenance enforcement, proposed staging-only infrastructure impact, ordered release and rollback steps, evidence and outstanding gates. This addendum does not allocate STR2-001–009. Printable HTML receipts are accepted; native PDF generation is a future enhancement. No remote changes or merge are authorized.

## Authorized public staging corrections completed locally

The two public-site artifact blockers are resolved locally: generated noindex metadata/headers and an anonymous enquiry form using the existing public staging API and reception workflow. Production files are unchanged. See [corrections and verification evidence](CYCLE_2A_PUBLIC_STAGING_CORRECTIONS.md), including the exact future dashboard steps. Earlier descriptions of these two blockers are historical; deployed verification and administrative changes remain pending explicit approval. The legacy Access API 403 remains a tooling limitation, not evidence of absent applications. STR2-001–009 stay reserved.

## Remaining-blocker follow-up

See the current report and scoped evidence. PRs #47–#51 remain draft; no merge, migration, Worker/Pages deployment or business-record mutation is authorized. Existing Access apps and production remain unchanged.

## Owner follow-up: existing fixtures and 0024 safety

See [verified fixture reuse, local corrected-0024 rehearsal and remaining owner decisions](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md). Staging already applied 0024 and must not replay it or alter the ledger/repair. Pending 0032 then 0033 requires fresh frozen rehearsal and approval. Future production requires its own fresh backup, isolated restoration, corrected pending-path rehearsal and all-value/relationship checks. G1–G7 remain unauthorized; PRs #47–#51 draft; STR2-001–009 reserved.
