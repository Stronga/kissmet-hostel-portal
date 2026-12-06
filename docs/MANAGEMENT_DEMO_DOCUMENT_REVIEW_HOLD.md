# Management demo — document review safety hold

> RESOLVED FOR APPROVED STAGING SCOPE: PR54 was subsequently approved, merged/deployed and verified through successful document 5 review, payment verification and booking confirmation. The original document 4 error and missing service audit remain preserved. See [final readiness and evidence](MANAGEMENT_DEMO_FINAL_READINESS.md); earlier hold statements below are historical.

## Live observations (5 December 2026, UTC)

The controlled registration and subsequent login each completed using one new KISSMET SMS for the sole consenting test recipient. Two operator-controlled requests were made; no resend or automatic retry was performed. The owner completed both private handset-code verifications. Independent carrier delivery receipts were not queried. The deadline controller verified return to mock at `2026-12-05T15:06:08.148261Z`; secrets were preserved. No phone, OTP, key or session value belongs in this evidence.

Supported portal workflows created the new synthetic Resident `KSM-RES-0004` (resident 4/user 6), application `KSM-APP-0005` (application 5), and two watermarked, explicitly invalid demonstration identity PDFs. Application 5 is Submitted. Accommodation gender was set to Not specified; the preferred room type is DEMO Single Occupancy and requested lease is STG-AY-2026. No agreement, payment, receipt or allocation has been created for this Resident.

Admin viewed the uploaded Student document, then requested verification once. The UI reported `Document changed; refresh before reviewing again`. Read-only inspection established that Student document 4 is actually Verified, with one decision-history entry by staff 1. Ghana document 5 remains Uploaded. The service throws after the committed UPDATE and before its explicit audit call. This is a genuine failure, not a successful review response, and must remain recorded. Do not reset or repeat the successful underlying decision merely to generate an audit event.

Staging was immediately re-frozen using its approved maintenance control. Verified control: active 1, generation 9. SMS remains mock. All newly created demo records are preserved; no database restore, remote migration, production operation, Access or DNS change was performed.

## Cause and correction scope

Cloudflare D1's `meta.changes` uses SQLite total changes, including trigger writes ([Cloudflare API reference](https://developers.cloudflare.com/api/resources/d1/)). The service incorrectly requires exactly one total change although migration 0032 writes decision history and notifications for a single document decision. The local sql.js D1 adapter previously reported only direct changes, hiding this behavior.

The proposed correction makes the test adapter count trigger writes and accepts a positive D1 change count for the affected primary-key-constrained transitions. The SQL predicates, permissions, ownership checks, payment eligibility and financial limits remain unchanged. Zero/missing/invalid counts remain failures. The same regression reveals the defect in application/booking decisions, payment verification/submission/status decisions, and allocation-expiry/departure handling; these narrowly related count checks are corrected together. No migrations or configuration changes are proposed.

New document regressions require a successful response, exactly one decision, notification and audit, idempotent repeated decisions, and rejection without side effects when no row changes. The complete backend suite runs with trigger-inclusive D1 semantics.

Local results: all **668 tests across 57 files PASS**, TypeScript typecheck PASS, and `git diff --check` PASS. Before the correction, the trigger-aware focused suite reproduced seven failures across 30 tests, including the exact live document error and payment-verification error. After the first correction, the full suite exposed the same allocation-expiry count defect; its existing regression also passes with the final correction. These are local results, not proof of deployed behavior. No correction has been merged or deployed.

## Resume gates

1. Review the correction's exact PR head, local evidence and CI before authorizing merge or deployment.
2. Preserve a fresh frozen checkpoint and all demo records; never restore an older pre-demo backup automatically.
3. Deploy only the approved correction while frozen, with SMS mock and existing release/security configuration unchanged.
4. Verify frozen health, source identity, data preservation, and controlled reopening before resuming only the remaining demo workflow.
5. Reconcile document 4's missing service audit as this recorded incident. Its durable decision and notification are not duplicates to be recreated.

Release/demo readiness remains NO-GO while this hold is active. STR2-001–009 remain reserved.
