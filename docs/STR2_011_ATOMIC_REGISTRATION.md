# STR2-011 — Admin-assisted registration atomicity

Focused implementation cycle, 15 December 2026. Base main `56fcadea7011d77b3154686639381d450c8ef79a`; branch `codex/str2-011-atomic-registration`. **Local implementation and regression verification PASS; merge, deployment and V1 staging acceptance are NOT authorized.** This is the only functional correction in the PR.

## Problem and correction

Admin registration formerly inserted a user before inserting its resident. A duplicate Ghana Card/student identity or another resident constraint failure could reject registration after committing the user. The reviewed real-schema probe observed users increasing **4 → 5** after duplicate Other registration was rejected. [Original failed result](review-evidence/str2-011-implementation/original-failed-probe.json) and [original probe source](review-evidence/str2-011-implementation/original-failed-probe.test.ts.txt) are preserved; they are not relabelled PASS.

[AdminService.createResident](../cloudflare/src/services/admin.service.ts) now sends the two dependent INSERTs through the existing repository `batch()` method. The resident's `user_id` is `last_insert_rowid()` from the immediately preceding user INSERT inside that batch, not a separately fetched global ID. D1 executes a batch sequentially as one transaction, rolling it back on statement failure: [official D1 batch contract](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch). The database's unique/FK/CHECK constraints remain authoritative under races; there is no duplicate-precheck-only workaround, compensating DELETE or schema change.

The resident-code allocator and bounded collision retries remain unchanged. Code reservation remains outside the pair transaction, so rejected attempts can consume code numbers, as before; gap-free numbering is not promised. Identity normalization/validation, field defaults, role middleware, user active/applicant state, phone-verification flags and audit metadata remain unchanged. A successful pair is followed by the existing success audit and safe resident presenter. As before, a subsequent audit/response error can leave **both** records committed; the pair is never split by a failed resident insert. Request idempotency/audit-wide transactional redesign is outside this correction.

## Regression coverage

The original invariant is maintained in [admin-registration-atomicity.test.ts](../cloudflare/tests/admin-registration-atomicity.test.ts), using the real migrated schema in fresh isolated sql.js databases. **17 new tests** cover:

- The original duplicate Ghana Card orphan-user failure.
- Successful linked user/applicant, unverified phone, generated resident code, safe audit and no fabricated password/verification.
- Duplicate listed student identity and duplicate user phone/email.
- Resident CHECK, missing-institution FK and synthetic insertion-trigger failures: both records roll back and no success audit appears.
- Resident-code collision retry and exhausted retries, without a leaked user for any failed attempt.
- Concurrent duplicate Ghana Card, student identity, email and phone: exactly one user/resident pair and one success audit.
- Concurrent distinct identities: each resident links to its own user, not another caller's user/audit row.
- Invalid identity rejected before allocating a code or inserting records.

Concurrency tests align two requests at the batch boundary after normal code reservation; they exercise the real unique constraints, not an early duplicate lookup. The in-memory adapter serializes batches. It now executes the entire SQL transaction without yielding between statements, matching D1's contract; previously another request's post-commit audit could incorrectly interleave inside a test transaction. Existing service-level fakes gained rollback-capable batch behavior. No production database API or transaction guard was weakened to get a PASS.

## Verification results

Node 22.23.5. Results saved separately from all original verification evidence:

| Check | Result | Evidence |
|---|---|---|
| Full backend regression | **687/687 PASS**, including all 17 new tests; 58 files | [full backend](review-evidence/str2-011-implementation/cloudflare-serial-full-tests.json) |
| Relevant Admin frontend | **16/16 PASS** — Residents and routes | [Admin tests](review-evidence/str2-011-implementation/admin-frontend-isolated-tests.json) |
| Relevant Resident frontend | **8/8 PASS** — Register and Profile | [Resident tests](review-evidence/str2-011-implementation/resident-frontend-isolated-tests.json) |
| Backend typecheck and Worker build | **PASS**; local dry-run bundle only, no upload/deploy | [backend checks](review-evidence/str2-011-implementation/cloudflare-checks.json) |
| Admin typecheck, project build/typecheck and Vite build | **PASS** | [Admin checks](review-evidence/str2-011-implementation/admin-frontend-checks.json) |
| Resident typecheck, project build/typecheck and Vite build | **PASS** | [Resident checks](review-evidence/str2-011-implementation/resident-frontend-checks.json) |

Frontend bundles used the staging API URL at build time. Builds do not call it. No frontend implementation changed. Earlier 670/280/198 suite results and original failed/isolated verification runs remain historical evidence in the separate local verification package; they are not overwritten by this cycle's results. GitHub CI must pass on the final PR head before a merge approval can be requested; see the PR checks for that exact SHA.

## Changed files and review scope

- `cloudflare/src/services/admin.service.ts`: only registration's dependent insert pair changes to a batch.
- `cloudflare/tests/admin-registration-atomicity.test.ts`: maintained real-schema regressions.
- `cloudflare/tests/apply-migrations.ts`: local adapter transaction execution, without yielding inside batch.
- `cloudflare/src/services/admin.service.test.ts` and `resident-kind.service.test.ts`: test fake batch/rollback support.
- [Proposed master checklist](POST_DEMONSTRATION_MASTER_CHECKLIST.md), this report and bounded machine evidence/original failing probe.

The reviewed read-only audit and comprehensive technical matrix remain unchanged local documents (`IMPLEMENTATION_DEPLOYMENT_AUDIT_2026-12-14.md`, `POST_DEMONSTRATION_VERIFICATION_CYCLE.md`). They are not bundled as unrelated report changes. The checklist is self-contained and retains their dispositions.

## Decisions carried forward

STR2-053's legacy queue/completion UI belongs to future Admin design; **no implementation here**. Remaining STR2-032/037/038/053/055 verification stays partial, with local fixtures and paired ownership scenarios planned separately. Working browser target is accepted (Chrome/Edge/Firefox desktop, Safari macOS/iOS, Android Chrome with proposed viewport/zoom matrix), subject to availability. This PR adds **no** measured real-browser, emulated-browser or physical-device acceptance; jsdom checks are identified as component tests. STR2-001–009 remain reserved; no approved 2B–2E scope is invented.

## Acceptance criteria and limits

- [x] Each successful registration creates one linked user/resident pair; a failed resident insertion leaves neither new record.
- [x] Duplicate identity and uniqueness races are enforced by transaction/constraints, not just preliminary checks.
- [x] Existing validation, role middleware, resident code behavior and phone rules retained; no auto-verification introduced.
- [x] Original failure preserved and maintained regression passes; rollback/collision/concurrent linkage tests pass.
- [x] Full backend and relevant frontend tests, typechecks and builds pass locally.
- [ ] Final PR-head CI and owner review.
- [ ] Separate merge authorization and separate frozen staging deployment authorization.
- [ ] Separate V1 live registration acceptance, only after approved deployment. No live fixture creation is included now.

No remote SQL, registration requests, speculative orphan cleanup, migrations, Worker/Pages uploads, Access/DNS changes or production operations occurred. No SMS configuration changed; mock mode from the verified baseline remains the intended staging configuration. KSM-RES-0005, Draft KSM-APP-0006 and completed demo booking/payment/receipt/allocation records were not used or mutated. No new live authentication/session/OTP activity was performed.

Risks/remaining evidence: local sql.js models D1's documented batch contract but is not a live D1 acceptance run. V1 remains blocked pending review, explicit merge/deployment gates and a new bounded fixture/action approval. This PR does not repair existing suspected orphans or expand lifecycle/identity/design scope.
