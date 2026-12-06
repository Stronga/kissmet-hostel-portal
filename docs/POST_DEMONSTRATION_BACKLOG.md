# Post-demonstration review and proposed next cycle

6 December 2026. Planning only; no development or production execution is authorized. Management presentation completion is owner-reported. Detailed management feedback has not yet been supplied; do not infer acceptance of every interface from presentation completion.

## Closeout

Staging SMS was restored to mock at 08:48:57 UTC (04:48:57 UTC−4). Verified Worker `03cd8750-9cc7-4411-b51c-b03c738d4f27` retains accepted PR55 script metadata, exact origins, staging bindings, secret names and maintenance-open configuration (generation 12). The mock factory does not call Arkesel; no live send was made to prove shutdown. Local expiry controller and private recipient form were stopped after verification. The Arkesel key and recipient restriction remain private and installed; their presence does not enable sending while mock is selected.

Read-only comparisons against the accepted post-demo snapshot found all rows unchanged in residents, applications, bookings, payments, receipts, allocations, documents, rooms, beds, room types, staff, roles and migration ledger: 13 tables. No demonstration record was deleted, reissued, reallocated or recreated. No database mutation, migration, Access/DNS change or production operation was performed during closeout.

| SMS evidence period | Consumption / outcome | Evidence limit |
|---|---|---|
| Renewed window, 6 December, activation 08:41:46 UTC to mock restoration | **0 observed messages**; zero OTP rows, registration/login audit events or delivery failures; zero new Residents | Operator ledger has zero reserved actions. Provider billing and carrier delivery receipts were not queried. No new delivery PASS is claimed |
| Earlier actual portal registration/login | Two previously documented successful handset tests | Owner-confirmed receipt and supported verification; not additional messages in the renewed allowance |
| Earlier temporary direct helper | Two attempts; delivery unverified, second HTTP403 | First error lacked retained HTTP status; no retry, new test or reinterpretation as successful delivery |

See [closeout evidence](review-evidence/cycle2a/post-demonstration-closeout.json), [preserved successful accommodation evidence](review-evidence/cycle2a/management-demo-final-verification.json), [walkthrough](MANAGEMENT_DEMO_FINAL_READINESS.md) and [separate helper investigation](ARKESEL_403_INVESTIGATION.md). The five-message authorization is closed; unused allowance does not authorize future sends.

## Proposed development backlog

Effort is a planning range in engineering days for one developer, including focused tests and review preparation. It excludes owner/provider waiting, hardware procurement and release approvals. Items are proposals, not newly authorized requirements. P0 means production gate; P1 means next-cycle candidate; P2 means optional enhancement. Do not add ranges together as a committed schedule.

| ID | Priority / work | Dependency | Effort | Completion evidence |
|---|---|---|---|---|
| PD-01 | P0: collect management feedback, rank observed issues and reconcile remaining requirements | Owner feedback; original register | 0.5–1 | Approved next-cycle scope; STR2-001–009 remain reserved until original requirements are supplied |
| PD-02 | P0: production data and migration rehearsal | Read-only production inventory, isolated backup restoration approval | 2–4 | Corrected 0024 path preserves populated financial/application relationships; existing applied ledger never replayed; ordered pending migrations derived from actual ledger |
| PD-03 | P0: production security and application authorization acceptance | Legitimate approved test identities, exact candidate and production topology | 2–4 | Role/ownership, CSRF/session, uploads/private R2, exact CORS, edge limits and failure cases verified; production perimeter decision documented |
| PD-04 | P0: operational SMS readiness | Separate controlled-send approval; private provider dashboard access | 1–3 | Production sender/key permissions, delivery monitoring, failure handling, cost/abuse limits and alerts reviewed; no automatic retries introduced without design approval |
| PD-05 | P0: recoverability and release operations | PD-02/03, owner recovery objectives | 2–3 | D1 and R2 restoration evidence, maintenance/background-job perimeter, rollback plan and monitored reopening rehearsal |
| PD-06 | P1: refresh application readiness after Start Review | Reproduce detail-panel stale state; PD-01 | 0.5–1 | State and next action refresh without closing/reopening details |
| PD-07 | P1: correct Resident payment eligibility message | Preserve full-payment and booking guards; STR2-015/045/056–059 | 0.5–1.5 | Paid/draft-reservation states show accurate guidance; no new payment permitted improperly |
| PD-08 | P1: remove misleading room/pricing labels in room-independent agreements | Approved rate-card model; STR2-026/034 | 1–2 | No “Room #unknown”; pricing and allocation remain distinct with correct legacy rendering |
| PD-09 | P1: correct date-only and occupancy presentation | Confirm operational timezone/label intent; PD-01 | 0.5–1 | Lease/allocation dates do not shift by timezone; room type label is accurate |
| PD-10 | P1: investigate document preview compatibility | Reproduce in supported browsers; retain ownership/content headers | 1–2 | Preview works where supported; secure download remains available; no public document exposure |
| PD-11 | P1: repeat final-candidate accessibility and end-to-end acceptance | Approved fixes; consenting synthetic fixtures | 1–2 | Admin mobile, keyboard, modal/focus checks and complete role/ownership matrix with paired owner/cross-owner reads |
| PD-12 | P2: resolve or retire temporary SMS helper | Explicit separate owner scope; existing sanitized HTTP403 evidence | 0.5–1.5 | Root cause established without changing proven portal transport merely for helper parity; no send without renewed approval |
| PD-13 | P2: native PDF receipt generation | Owner prioritization; accepted HTML receipt contract | 2–3 | Authorized, branded downloadable PDF matches financial record; printable HTML remains supported |
| PD-14 | Separate hardware workstream: commission Pi/MikroTik | Physical devices/network, backups and commissioning authorization | 2–5 plus site time | Least-privilege secure connector, expiry/revocation/recovery tested on actual hardware; stays inactive until verified |

Suggested order: owner feedback → approved P1 corrections in focused PRs → PD-11 acceptance. Production preparation PD-02–05 can be separately scheduled after inventory authorization. Hardware is a distinct dependency only if internet service is included in the launch scope. No new defect was discovered during SMS closeout.

## Outstanding production readiness requirements

Production remains **NO-GO**. Staging acceptance and the staging-only negative Access residual do not authorize or establish production readiness. Historical [production security checklist](PRODUCTION_SECURITY_CHECKLIST.md) contains stale staging/resource statuses; use it as a control inventory, not verified live production inventory.

- Owner approves management feedback disposition, commercial workflows/prices, agreement acceptance policy, payment methods, staff role assignments, launch scope and release candidate. Reconcile unmapped stabilization findings and STR2 reserved items without inventing wording. Obtain any required privacy, retention and agreement-content review.
- Verify actual production account/domain/Pages/Worker/D1/R2 inventory and least-privilege credentials. Resolve DNS ownership/conflicts, HTTPS, portal root/preview exposure, API perimeter and exact credentialed origins. Staging Access settings must not be copied blindly to a public Resident registration service. Decide production access model explicitly.
- Production must have independent database backup, isolated restoration and migration-path rehearsal, including corrected 0024 on an applicable fresh path and populated financial records. Do not replay an already applied 0024 or rewrite its ledger. Derive pending migrations from actual production history, not staging assumptions. Verify relationships, counts, financial totals and rollback compatibility.
- Establish private R2 backup/object recovery, document access/retention, secrets storage/rotation and removal of development OTP capture/test helpers from production paths. Synthetic staging identities and simulated payments must not be promoted into production business data. No staging data deletion is proposed.
- Verify production SMS sending permissions, KISSMET sender approval, balance/alerting, operational delivery observability, timeout/failure behavior and abuse controls. A temporary five-message operator ledger is not a production quota mechanism. Portal success is distinct from independent carrier delivery reporting. Temporary helper HTTP403 is not proof of a portal defect.
- Re-run required CI, dependency/security audits and candidate-specific role/ownership checks. Cover concurrent payment/allocation decisions, historical/current finances, receipt access, document decisions, lifecycle notification deduplication, scheduled expiry/background mutations and maintenance isolation. Preserve earlier PASS evidence with its exact pin; do not relabel it as a fresh candidate test.
- Verify supported-browser/mobile and keyboard/focus acceptance after approved corrections, authenticated portal smoke tests, anonymous public enquiry validation/spam controls and correct production-only form/link destinations. Keep staging noindex behavior isolated; approve production indexing separately.
- Approve release operators, maintenance activation, fresh frozen backup, migration, Worker/Pages artifacts, verification, rollback and reopening as explicit gates. Define recovery objectives, monitoring/alert ownership, incident response, billing/capacity expectations, support handover and backup retention. Historical staging rollback bundles are not automatically valid production rollback targets.
- Keep internet entitlement/hardware activation outside launch until physical commissioning passes, or explicitly exclude internet service from initial launch. Production payment-provider integration, if requested beyond existing external-payment evidence workflows, requires separate scope and credentials; no live gateway readiness is claimed.

## Owner decisions before another cycle

Provide management feedback and select the next-cycle priorities; decide hardware launch scope, production access model and agreement-acceptance policy; approve the production inventory/rehearsal scope and controlled SMS operational verification separately. PR #56 remains draft and documentation-only. No next development cycle, PR merge or production deployment is authorized by this report.
