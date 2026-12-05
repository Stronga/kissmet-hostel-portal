# Cycle 2A — remaining release-readiness blockers

> CURRENT AUTHORIZATION RESULTS (4 December 2026): [13/13 approved live staging GET checks PASS](CYCLE_2A_LIVE_AUTHORIZATION_RESULTS.md), including Reception role/permission denials and both owner/cross-owner application pairs. Normal owner-operated Reception onboarding is complete; fixtures accepted. Earlier statements that testing/onboarding is unauthorized or blocked are historical and superseded for this exact completed scope. Stop for owner review; release NO-GO, G1–G7 NOT AUTHORIZED, PRs #47–#51 draft. Candidate-window repetition remains required.


> CURRENT STATE (4 December 2026): [authorized fixture provisioning verification](CYCLE_2A_FIXTURE_PROVISIONING_VERIFICATION.md) records Reception staff 2 and draft applications 3/4 for existing Residents 1/3. Owner accepted the negative-Access gap for staging only; classification remains UNVERIFIED. Earlier pending-provisioning/residual-decision statements below are historical and superseded. Live authorization testing is still NOT AUTHORIZED; G1–G7 remain NOT AUTHORIZED.


> Current owner follow-up: [verified existing fixtures, revised minimum proposal and mandatory 0024 safety gate](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md). This supersedes earlier unverified fixture assumptions and three-new-account proposals. No provisioning or live sign-in/testing has been authorized. Staging 0024 must never be replayed; future production retains a separate backup/restore/rehearsal gate.


> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

**Current verdict: NO-GO for release.** Exact-origin staging CORS proposals are corrected and verified locally; their live rollout is not authorized. DNS inspection and the previously authorized public-domain setup are complete. Live application-role/ownership authorization and definitive non-allowlisted identity denial are not complete.

No Worker or Pages deployment, merge, migration, Access-policy change or business-record mutation occurred. Production configuration and resources remain unchanged. The empty public project is preserved. PRs #47–#51 stay draft.

## Exact CORS proposal diff

Source: fresh read-only Pages deployment inventory, one complete inventory page per portal, four retained deployments each. See `review-evidence/cycle2a/cors-pages-inventory.json`. No preview hostname was inferred from a branch name.

Each of `cloudflare/release/staging-maintenance.wrangler.toml`, `staging-frozen.wrangler.toml` and `staging-resume.wrangler.toml` adds exactly these twelve origins to its existing `ADMIN_ALLOWED_ORIGINS` value; all previous origins are retained:

| Admin additions | Resident additions |
|---|---|
| `https://kissmet-admin-staging.pages.dev` | `https://kissmet-portal-staging.pages.dev` |
| `https://47de7baa.kissmet-admin-staging.pages.dev` | `https://400f55ed.kissmet-portal-staging.pages.dev` |
| `https://e0c8d93f.kissmet-admin-staging.pages.dev` | `https://b3bfd3d1.kissmet-portal-staging.pages.dev` |
| `https://69bb0c8d.kissmet-admin-staging.pages.dev` | `https://358f06bf.kissmet-portal-staging.pages.dev` |
| `https://1da8550c.kissmet-admin-staging.pages.dev` | `https://13661bb3.kissmet-portal-staging.pages.dev` |
| `https://chore-staging-env.kissmet-admin-staging.pages.dev` | `https://chore-staging-env.kissmet-portal-staging.pages.dev` |

Keep `https://staging-admin.kissmetgroup.org` and `https://staging-portal.kissmetgroup.org`. The Admin hash `47de7baa` appears only in the Admin origin set; it is not used as a Resident substitute. The combined middleware allowlist supports both portals' API operations; it does not grant roles or ownership. New deployment hashes/aliases are not automatically trusted and need a new inventory/review.

No wildcard, arbitrary origin reflection or CORS disabling was introduced. Existing exact-origin middleware and credential handling are unchanged. `cloudflare/wrangler.toml`, including production and canonical staging configuration, is unchanged: this change is limited to the three named staging release proposals. Full before/after arrays, role-separated origin sets and the canonical configuration digest are in `staging-exact-cors-proposal.json`. The normalized digest is portable across CRLF/LF; the local byte digest is separately retained.

## Verification classification

- The final local backend suite passes all 642 tests across 56 files; typecheck passes. Six new regression tests exercise the proposed strings against real CORS middleware: each exact inventoried origin gets credentialed OPTIONS/GET headers, `Vary: Origin`, allowed Authorization/Content-Type, and no wildcard. Unretained hashes, lookalike domains, `null`, HTTP and unrelated hosts get no allow-origin/credential header. The real institution route returns 200 after resume, while the protected Resident route still returns 401 without an application session. Production configuration integrity is checked.
- Local real-browser fixture uses the real Worker/routes with an empty isolated database and a **local-only test origin**, not modified staging configuration. Actual preflight/GET requests with `credentials: include` delivered a synthetic HttpOnly cookie and synthetic Authorization header; institutions returned 200; the protected Resident request remained 401. A second unallowlisted browser origin was blocked with a browser TypeError; its GET was not dispatched. This proves browser enforcement and credential behavior, not a live staging rollout.
- Fresh live GET/OPTIONS probes across all 14 inventoried portal origins total 28 requests. Only the two custom origins receive matching CORS headers (four matching responses); roots/hashes/aliases still lack them under the currently deployed Worker. This baseline is expected and remains a **post-authorization deployment verification gate**. No candidate result is represented as a live fix.
- The updated resume proposal passes a local Wrangler `--dry-run`; no deployment command without `--dry-run` was executed.

Browser evidence: `cors-browser-allowed.png`, `cors-browser-denied.png`, `local-browser-cors-events.json`. The fixture uses no real app account, OTP, token or business record. Valid Admin-role and Resident-ownership verification must use real authorized test accounts separately.

## DNS inspection and authorized domain setup

The credential can read the zone but receives 403/code 10000 when listing its DNS records. The precise missing capability is **Zone → DNS → Read**, scoped only to `kissmetgroup.org` / zone `31eec9512dd53fcbd12932898af47c14`. Zone Read does not provide record read access. DNS Edit/Write, other zones or broader account permissions are not required for inspection. [Cloudflare DNS list permission reference](https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/list/).

No permission was widened. An existing authenticated Chrome dashboard session supplied the read-only alternative: all 18 original DNS record names were inspected, with no exact `staging` or wildcard record. The complete Pages inventory showed no other association of `staging.kissmetgroup.org`. Screenshots/JSON preserve scoped evidence without browser cookies or credentials.

Under the explicitly retained domain authorization:

1. Associated `staging.kissmetgroup.org` with existing empty `kissmet-www-staging` (project `710b5423-6b58-4466-9d24-6e7604fa344b`).
2. Pages did not automatically create DNS. Added **one new** proxied CNAME: `staging.kissmetgroup.org` → `kissmet-www-staging.pages.dev`, TTL Auto. No existing DNS record was overwritten or edited. Dashboard count became 19, and the target was verified.
3. Read-only API verification reports domain status, verification and validation **active**, with no validation error. The deployment list remains empty. No website artifacts or previews were uploaded, and Git integration remains absent.

The DNS inspection blocker is resolved by dashboard verification. The DNS API permission limitation persists but no longer prevents this completed setup. The legacy zone Access API 403 remains a separate unresolved tooling limitation; it is not evidence of missing applications. The four API-created root/wildcard apps, existing custom apps and API Bypass were not modified; Pages-managed Access was not enabled.

## Authorization checks and remaining inputs

The owner confirmed `websstuffs@gmail.com` as a controlled non-allowlisted test identity. In a new Incognito browser, the Admin Pages root challenged for Access; submitting that identity produced the generic code-request confirmation, not portal content. The owner reported no code seen at the time checked. No OTP or cookie was shared or captured. Cloudflare documents that policy-denied OTP requests may produce this same non-enumerating response, and email suppression can also prevent delivery: [OTP troubleshooting](https://developers.cloudflare.com/cloudflare-one/access-controls/troubleshooting/).

**Result: negative sign-in attempt observed; definitive identity-specific denial remains unverified.** Do not equate generic confirmation/no email with a completed denied authentication. An explicit Access denial event or administrator policy evaluation with this identity can corroborate the result; no Allow policy may be broadened to manufacture a test. The previous approved-reviewer checks and anonymous 30/30 remain valid supporting evidence.

For application checks, the supplied reviewer email is not an Admin role declaration or Resident account identifier. No legitimate test role/ownership records were supplied, and no valid app session was available in the controlled verification context. Do not create accounts, use synthetic credentials against live staging, extract browser tokens or claim Access success proves application authorization.

Agreed non-destructive test scope to execute once existing accounts and targets are identified:

| Test | Method/scope | Required inputs / expected result |
|---|---|---|
| Staff identity and role | GET `/auth/me` after normal staff sign-in | Existing test staff identity; confirm actual role, not email inference |
| Lower-privilege Admin boundary | Approved GET-only permission-restricted resource | Known lower-privilege role and endpoint; 403 where unauthorized; do not use write endpoints as probes |
| Resident role boundary | GET `/auth/me`, then GET `/admin/residents` | Existing Resident session; identify self and receive 403 on Admin surface |
| Resident ownership | GET own permitted record, then same resource type with another approved test account's known record ID | Two existing test identities and permitted record IDs; own read succeeds, cross-owner read is denied with no record data |

Select exact record endpoints from the current API once record types are identified; do not guess IDs or enumerate real residents. Normal sign-in may create authentication/audit metadata; no business mutation is permitted. Never submit documents, payments, enquiries, agreements or status updates as part of this scope. These checks remain **blocked on legitimate account/role/record inputs** rather than failed or passed.

## Updated final checklist

- [x] Verified retained Admin/Resident origin inventory and exact staging-only proposal diff.
- [x] Credentialed preflight/actual-response regressions and real local-browser allow/deny checks.
- [x] Production configuration unchanged; no remote Worker deployment.
- [x] DNS permission diagnosed; existing read-only dashboard alternative used without permission widening.
- [x] Conflict-free staging custom-domain association and one new CNAME verified; Cloudflare domain active; public deployment count zero.
- [x] Existing Access applications and API Bypass preserved.
- [ ] Definitive non-allowlisted identity denial evidence beyond non-enumerating OTP confirmation.
- [ ] Live authenticated Admin role and Resident cross-owner checks using supplied legitimate accounts and approved record IDs.
- [ ] Explicit release authorization, then deployed CORS verification, fresh frozen backup/rehearsal and the existing approved release sequence.

**GO for review of the CORS proposals and completed domain preparation; NO-GO for release.** Do not merge, migrate or deploy. Keep #47–#51 draft and STR2-001–009 reserved. The current exact head and CI link will be provided with the PR update; older snapshots are historical, not floating release pins.
