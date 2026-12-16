# Post-demonstration master checklist — proposed tracking document

Updated 15 December 2026. **Proposed tracking: only the focused STR2-011 atomicity implementation is authorized.** Baseline: reviewed local `IMPLEMENTATION_DEPLOYMENT_AUDIT_2026-12-14.md` (retained separately). PR-facing evidence is in the [focused implementation report](STR2_011_ATOMIC_REGISTRATION.md). Technical verification and design remain separate workstreams. Current verified application code: main `56fcadea7011d77b3154686639381d450c8ef79a`. PR56 remains a separate draft and is not merged by this cycle. Earlier audit/verification files remain local and unchanged; this focused PR includes the checklist, STR2-011 report and bounded evidence.

Status vocabulary: COMPLETE (bounded evidence available), PARTIAL, BLOCKED (specific prerequisite/approval absent), OPEN (proposed work), DEFERRED and RESERVED. An unchecked box does not authorize work. Original requirement IDs are retained; tracking IDs below are not new STR2 requirements.

## Baseline and preservation

- [x] **BASE-01 — Completed audit:** all 59 STR2 findings reviewed, main/Worker/Pages/migration mapping recorded, approved references retrieved. Earlier read-only audit evidence is retained locally; the original failed registration probe is preserved in this PR.
- [x] **BASE-02 — Keep successful workflows:** completed accommodation chain, simulated cash payment, branded HTML receipt, booking confirmation, room5/bed10 allocation and prior eight-notification verification remain intact.
- [x] **BASE-03 — Preserve current applicant:** KSM-RES-0005 / resident5 and Draft KSM-APP-0006 / application6 are unchanged by read-only checks. Do not use them as destructive, rejection, identity-change or lifecycle-transition fixtures.
- [x] **BASE-04 — SMS mock:** freshly verified provider mock and unchanged accepted Worker; no live send/test/retry. Hardware remains inactive.
- [x] **BASE-05 — Preserve historical evidence:** original failed smoke/re-freeze, invalid verifier/OTP attempts, recipient-confirmation stop, helper HTTP403, local runner failures and accepted subsequent results retain distinct classifications. No retrospective PASS substitution.
- [ ] **BASE-06 — Owner management feedback:** obtain a concrete list of requested simplifications and priorities before selecting implementation scope. Presentation completion does not close all requirements.
- [ ] **BASE-07 — Documentation review:** review unmerged PR56 and this local package; no merge/state-change authorization is implied.

## Technical verification workstream

The reviewed local `POST_DEMONSTRATION_VERIFICATION_CYCLE.md` retains the full test/fixture plan. See [STR2-011 correction and acceptance gates](STR2_011_ATOMIC_REGISTRATION.md) for this implementation. Local suite PASS is distinct from a complete live acceptance PASS.

| Tracking item | Requirement | Current disposition | Remaining dependency |
|---|---|---|---|
| VER-01 | STR2-011 Admin-assisted registration | PARTIAL: local atomicity correction and regressions PASS; original deployed failure remains historical and V1 unexecuted | Review focused PR/CI; separate merge/deployment approval, then separate V1 fixture/action approval |
| VER-02 | STR2-032 Responsive modules/browsers/screens | PARTIAL: component tests and historical primary-surface checks; full layout matrix not executed | Working browser matrix accepted; actual device/browser availability, fixtures and measured module checklist remain pending |
| VER-03 | STR2-037 Extended lifecycle events | PARTIAL: core event/dedupe tests; extended end-to-end event matrix incomplete | Isolated fixtures; separately approved lifecycle mutations if staging is used |
| VER-04 | STR2-038 Exact deep links/ownership | PARTIAL: owner-scoped services and selected route tests; complete target matrix incomplete | Paired A/B target fixtures and separately approved authenticated GET/read-metadata scope |
| VER-05 | STR2-053 Legacy verification workflow | PARTIAL: four new local legacy/notification probes pass; Admin UI lacks queue/completion integration | Deferred to future Admin design workstream by owner; no legacy interface implementation in STR2-011 PR |
| VER-06 | STR2-055 Identity/gender safeguards | PARTIAL: real-schema HTTP/RBAC/conflict tests pass; deployed mutation cases pending | Approved disposable actors/placements and explicit identity-change/audit authorization |

- [ ] **VER-07 — Missing tests:** design integrated tests for full extended-event feed semantics, stale/deleted targets, all owner/cross-owner subjects, legacy completion/reason/retry/RBAC and responsive layout. Supplementary verification remains proposed; no unrelated functional correction is bundled into the STR2-011 PR.
- [ ] **VER-08 — Approve live phases individually:** supported authentication writes count as writes; unsuccessful requests may write audit/rate-limit metadata. No direct database fixture writes, migration replay, credential reset or business-rule bypass.

## Four partial audit requirements and known usability corrections

| Tracking item | Requirement / finding | Status and dependency |
|---|---|---|
| FIX-01 | STR2-013 secure document previews | PARTIAL: secure downloads work, IAB inline PDF compatibility outstanding. Agree supported browsers and reproduce before correction |
| FIX-02 | STR2-015 accurate next actions | PARTIAL: Start Review requires reopening details to refresh; paid/draft-reservation state can show Booking required. Preserve backend financial gates |
| FIX-03 | STR2-026 booking presentation | PARTIAL: legacy Room #unknown / unavailable pricing labels on room-independent agreement. Keep agreement price and allocation separate |
| FIX-04 | STR2-051 Resident document cards/previews | PARTIAL: same PDF compatibility dependency as FIX-01, avoid duplicate implementation work |
| UX-01 | Date-only allocation/lease display | OPEN: confirm intended timezone/date semantics, then propose focused correction |
| UX-02 | Generic Any occupancy label | OPEN: confirm commercial terminology and actual rate/room type semantics |
| UX-03 | Legacy-review completion discoverability | OPEN: see VER-05; do not change backend rules to manufacture a UI PASS |
| UX-04 | Management simplifications | BLOCKED: feedback/specification not supplied; do not infer a broad redesign from individual defects |

Each proposed correction needs a bounded PR, linked requirement, acceptance examples and preservation checks. Only STR2-011 atomicity is authorized now; legacy-review UI belongs to future Admin design.

## Resident design workstream

- [ ] **RD-01 — Collect management feedback and existing workflow/state inventory.** Use approved [Resident reference](design-references/correction-cycle-2a/resident-review-reference.html) and current implementation as baseline.
- [ ] **RD-02 — New approved Resident specification/prototype.** State which shell/layout/content decisions supersede Cycle2A's Poppins/teal/visual-identity preservation requirement.
- [ ] **RD-03 — Define all states:** new applicant/draft/submitted/corrections/approved-without-agreement/agreement-ready/awaiting payment/fully paid/allocated/expired/former resident and historical finance.
- [ ] **RD-04 — Review navigation, accessibility, progressive disclosure and financial/notification wording** with management before implementation. Preserve owner-scoped data and eligibility.
- [ ] **RD-05 — Approve implementation scope and acceptance plan separately.** No Resident interface edits are part of technical verification.

## Admin design workstream

- [ ] **AD-01 — Inventory approved Admin reference and current working review/booking/payment/allocation surfaces.** Preserve the [approved Admin reference](design-references/correction-cycle-2a/admin-review-reference.html).
- [ ] **AD-02 — Identify requested management changes explicitly.** Admin redesign is a separate future workstream. The owner assigned the legacy review queue/completion interface to that workstream; no interface implementation is authorized now.
- [ ] **AD-03 — Review legacy queue/completion, stale next actions, pricing labels, staff roles and exception clarity** before any prototype or implementation is approved.
- [ ] **AD-04 — Maintain document security, modal focus/scroll behavior and maker/checker financial safeguards** in all approved future changes.

## End-to-end acceptance

- [ ] **E2E-01 — Repeat candidate-specific supported authentication and role/ownership matrix** with approved identities and paired owner/cross-owner reads; Access success is not application authorization.
- [ ] **E2E-02 — Complete lifecycle matrix:** enquiry/registration → documents → application → agreement/pricing → simulated evidence verification → branded receipt → allocation → exact notification actions, plus rejection/replacement, refund, maintenance, expiry and historical reads.
- [ ] **E2E-03 — Run browser/device/viewport/zoom/keyboard/modal matrix** with exact versions, screenshots, measured overflow and focus evidence; distinguish emulated from physical devices.
- [ ] **E2E-04 — Reconcile records/financial totals/occupancy, event uniqueness, audits and protected fixtures.** Never reuse completed demo payment or allocation as a new transaction.
- [ ] **E2E-05 — Review final candidate CI, source/artifact provenance and owner acceptance.** A verification PASS does not authorize merge/deploy/reopening.

## Policy decisions, reserved scope and deferred features

- [ ] **POL-01 — Formal agreement acceptance:** decide whether it becomes an explicit payment gate; currently it is not.
- [ ] **POL-02 — Commercial configuration:** production rates, fees, periods, installment/refund rules, actual bank/MoMo instructions, historical-debt authority and maker/checker roles. Existing agreements/totals stay unchanged.
- [ ] **POL-03 — Production access model and staff onboarding:** decide permitted public registration/perimeter, role assignments, support and credential lifecycle separately from restricted staging reviewer policy.
- [ ] **POL-04 — SMS/email operations:** consent, sender/provider permission, delivery and cost monitoring, abuse limits and approved sending scope. Current SMS remains mocked; no auto-retry/background-message authorization.
- [ ] **POL-05 — Privacy, retention, agreements and record corrections:** owner review of wording, identity correction authority and conflict acknowledgement; no compliance completion is assumed.
- [ ] **POL-06 — Launch scope/recovery/support:** decide hardware inclusion, operational owners, recovery objectives, monitoring and incident response.
- [ ] **RES-01 — STR2-001–009 RESERVED.** Recover original wording or approve explicit reconciliation; do not invent requirements or mark them complete.
- [ ] **RES-02 — Cycles 2B/2C/2D/2E:** approved scopes were not retrieved. Obtain authoritative source documents; do not assign this proposed backlog to those cycles.
- [ ] **DEF-01 — Native PDF receipts:** DEFERRED; branded printable HTML is accepted for current release.
- [ ] **DEF-02 — Temporary direct SMS helper HTTP403:** DEFERRED; separate from demonstrated portal SMS. No new sending or working-provider changes for helper parity.
- [ ] **DEF-03 — Live email/automatic notification SMS:** NOT ACTIVATED by Cycle2A; requires separate scope and safeguards.
- [ ] **DEF-04 — Pi/MikroTik:** INACTIVE / physical commissioning required. Do not report mock/software tests as physical verification.
- [ ] **DEF-05 — Unmapped historical stabilization records:** reconcile SYN-SMOKE-0001/period-toggle evidence without deleting or speculatively repairing records.

## Production readiness — NO-GO

- [ ] **PROD-01 — Inventory actual production resources, domains, private storage, secrets and access permissions** under separate read-only authorization.
- [ ] **PROD-02 — Fresh backup and isolated restored migration rehearsal:** include populated financial relationships and corrected 0024 only where applicable. Never replay staging 0024 or change its ledger. Verify D1 and private R2 recovery.
- [ ] **PROD-03 — Security and abuse acceptance:** production-only CORS/links, sessions/CSRF/role/ownership, private document access, edge limits and monitoring; remove development/test helper paths from production exposure.
- [ ] **PROD-04 — SMS operational acceptance:** approved sender/key, controlled delivery, failure observability, budgets and support. Operator-controlled five-message staging window is not a production quota mechanism.
- [ ] **PROD-05 — Production candidate acceptance:** CI/audits/typechecks/builds, financial/concurrency regression, responsive/accessibility, lifecycle notifications and full authorization evidence.
- [ ] **PROD-06 — Maintenance/background isolation, frozen backup, migration, matching artifacts, rollback and controlled reopening gates** explicitly approved. Staging-only Access residual acceptance does not carry to production.
- [ ] **PROD-07 — Physical hardware commissioning or explicit launch exclusion; owner release acceptance.** No production operation is authorized.

## Next owner review

Review the verification results and proposed corrections; supply management feedback and missing cycle documents; the browser matrix is accepted as the working target, subject to actual availability; approve only the selected fixture/authentication phase separately. Design approval, functional implementation approval, live test mutations and release execution remain distinct decisions.

## STR2-011 focused implementation checkpoint

- [x] User/resident pair is inserted in one D1 transaction; duplicate/constraint failures roll back both.
- [x] Original integrity probe promoted to maintained suite; original failed evidence retained separately.
- [x] Real-schema duplicate Ghana Card/student identity, rollback, code-collision and concurrent uniqueness/linkage regressions; existing validation, permissions and phone rules retained.
- [x] Full backend, relevant frontend tests, all package typechecks and frontend/Worker local builds completed; see focused report for exact counts and final CI.
- [ ] Owner review, merge approval and separate deployment approval. Current staging is not changed by this branch.
- [ ] V1 live registration acceptance: not authorized or requested for execution yet. No fixture creation or orphan cleanup.

Working browser target accepted: Chrome/Edge/Firefox desktop, Safari macOS/iOS and Android Chrome, with the proposed widths/zoom matrix. **Current cycle: no real-browser/device verification added.** Existing frontend tests are jsdom/component checks, not measured browser geometry or physical-device evidence. Distinguish verified, emulated and untested platforms in subsequent acceptance.
