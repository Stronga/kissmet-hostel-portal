# Cycle 2A — Cloudflare Access administrator authorization checklist

> FINAL REVIEW PACKAGE: [current classifications, repository review and owner decisions](CYCLE_2A_FINAL_RELEASE_REVIEW.md). Negative authentication remains UNVERIFIED; residual treatment requires explicit owner acceptance and is not an independent blocker once accepted. Application-role/ownership tests remain BLOCKED — NOT FAILED until legitimate fixtures are approved. No further Cloudflare investigation, OTP flow or permission expansion is requested. Earlier independent negative-test blocker statements are superseded by this classification.

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

Status: **awaiting verified administrator inventory and reviewer allowlist; public staging website anonymous access approved**. This is a preparation checklist, not the final release go/no-go. No remote configuration change is authorized. PRs #47–#51 must remain drafts. Production is excluded.

## Evidence available

The prior read-only audit returned zero account-level Access applications but HTTP 403 for legacy zone-level Access enumeration. This does not establish an empty effective policy inventory. Pages metadata omitted a preview Access value; absence does not establish disabled protection. Earlier anonymous HTTP 403/error-1010 responses do not establish Cloudflare Access enforcement. Existing policy conflicts remain **unknown**, not absent.

Account: `9265bd10baf9262f5fa79264e8db2d84`. Zone: `kissmetgroup.org` (`31eec9512dd53fcbd12932898af47c14`). Evidence: `review-evidence/cycle2a/stabilization-access-audit.json`. Treat it as historical preparation evidence; the administrator must provide a current, timestamped inventory.

## Administrator evidence to supply

Provide a sanitized export or completed inventory, including pagination totals, for both account-level and legacy zone-level applications. Do not include API tokens, service-token secret values, cookies, OTPs or session JWTs. Reviewer emails can be supplied privately; do not commit the allowlist without approval.

For each application record: scope, application ID, name/type, every hostname/path/wildcard, policy IDs and evaluation precedence, decision (Allow/Block/Bypass/Service Auth), Include/Require/Exclude rules, shared/reusable policies, identity provider restrictions, session duration and service-token selectors by identifier only. Record whether the application shares any production hostname or policy. Include any organization-wide settings that affect effective access.

For each staging Pages project: project ID/name, custom domains, root pages.dev name, preview protection setting and its associated Access application IDs, all retained deployment hashes and current branch aliases. Include the production-branch setting; 'production' in Pages is a branch classification, not permission to modify the actual production website.

| Required administrator confirmation | Current result |
|---|---|
| Administrator identity/role and inventory timestamp | Pending |
| Complete account and legacy zone inventory | Legacy scope inaccessible; pending administrator |
| Admin custom domain effective protection | Unverified |
| Resident custom domain effective protection | Unverified |
| Both pages.dev roots protected | Unverified |
| Retained deployment hashes and branch aliases protected | Unverified |
| Exact reviewer email identities and administrator approval | Pending; never infer from GitHub membership |
| Separate staging website anonymous or reviewer-only | Owner approved anonymous public website, enquiry and Apply Now journey; portals remain reviewer-only |
| Existing overlapping/shared-policy conflicts | Unknown until inventory reconciliation |

## Proposed configuration delta — conditional, not apply-ready

| Surface | Existing verified configuration | Proposed target / decision |
|---|---|---|
| `staging-admin.kissmetgroup.org` | Unknown | Approved reviewers only; reuse effective existing application if present |
| `staging-portal.kissmetgroup.org` | Unknown | Approved reviewers only; reuse effective existing application if present |
| `kissmet-admin-staging.pages.dev` | Unknown | Approved reviewers only; root requires explicit coverage |
| `kissmet-portal-staging.pages.dev` | Unknown | Approved reviewers only; root requires explicit coverage |
| `*.kissmet-admin-staging.pages.dev` | Unknown | Cover all retained hash URLs and branch aliases; reconcile Pages-managed preview application |
| `*.kissmet-portal-staging.pages.dev` | Unknown | Cover all retained hash URLs and branch aliases; reconcile Pages-managed preview application |
| `staging.kissmetgroup.org`, proposed public-site root pages.dev and previews | New project proposed; existing DNS unverified | Visibility decision pending. Anonymous site, if approved, grants no anonymous portal access; preview visibility requires its own explicit decision |
| Reviewer policy selectors | Unknown | Exact administrator-approved emails; no Everyone or Bypass on portal surfaces |
| Policy session duration | Unknown | 24h is a proposal, not an approved change |
| Production applications/policies/DNS/Pages | Out of scope | No change; avoid editing any shared policy affecting production |

The administrator must replace Unknown entries with actual before/after application and policy IDs, selectors, settings and affected hosts. Classify each proposed operation as **reuse unchanged**, **update existing**, **create only after proving no coverage**, or **no change**. A missing permission must never be treated as permission to create another application. Snapshot the complete prior state and prepare its exact inverse before requesting application approval.

Conflict review must cover duplicate host/path applications, wildcard/root overlap, path-specific precedence, Pages-managed preview applications, Bypass/Everyone selectors, shared production policies, service-token-only rules preventing human review, mismatched identity-provider restrictions, stale aliases/deployments and redirects to unprotected hosts. Record conflict IDs, effective outcome, proposed resolution and blast radius. No conflict is currently confirmed or cleared.

## Anonymous-versus-authorized access test matrix

Use an administrator-supplied retained hash and branch alias inventory, not guessed URLs. Test each actual URL, including one older retained deployment per project and every distinct applicable policy. Record timestamp, URL, final redirect host, Access application/policy ID, response classification and screenshot. Redact secrets and personal session data.

| Target | Anonymous clean session | Approved reviewer | Authenticated non-allowlisted identity |
|---|---|---|---|
| Admin custom domain | Access challenge/deny; no portal content/assets returned | Access passes; normal portal auth remains required | Denied |
| Resident custom domain | Access challenge/deny; no portal content/assets returned | Access passes; normal portal auth remains required | Denied |
| Each portal root pages.dev | Same as corresponding custom domain | Same portal available | Denied |
| Each retained deployment-hash URL | Challenge/deny; no direct static asset bypass | Approved deployment loads | Denied |
| Each branch preview alias | Challenge/deny; no direct static asset bypass | Approved preview loads | Denied |
| Direct JS/CSS and deep route on each hostname class | Protected, including with redirects followed | Loads after Access authorization | Denied |
| Separate staging website, if reviewer-only | Challenge/deny | Website loads; Apply Now points to staging Resident registration | Denied |
| Separate staging website, if anonymous approved | Website loads; no portal authorization inherited | Website loads; correct staging Apply Now link | Public website only; Resident remains denied |
| Public-site previews | Pending explicit visibility choice | Match approved policy | Match approved policy |
| Maintenance API health/verification | Only explicitly public status/health; operator verification key required for protected verification | Portal reviewer identity does not substitute for operator key | No privileged verification access |

An anonymous Cloudflare firewall 403 alone is inconclusive: correlate observed requests with administrator Access policy/application evidence. Do not weaken firewall settings or emulate approved identity to obtain a pass. Testing reviewer authorization requires the administrator or an approved reviewer to complete their own authentication.

## Final go/no-go gate — to complete only after administrator inputs

- Complete, current inventory for both scopes and all applicable policies, retained hash URLs and aliases.
- Effective protection established for every portal surface; policy conflicts resolved or explicitly accepted with a bounded impact.
- Exact reviewer allowlist approved and public-site/root/preview visibility decisions recorded.
- Concrete per-resource configuration diff and rollback inverse reviewed; no duplicate applications or production impact.
- Anonymous, authorized and non-allowlisted tests recorded against the current configuration; proposed future-state tests identified separately until approved application.
- Separate approval for any Access/DNS/Pages change. No approval is implied by returning this checklist.
- PRs #47–#51 remain drafts; no merge, migration or deployment authorization is inferred.

Until these inputs arrive, the status is **not ready for an infrastructure change or release decision**. After verification, return a final checklist distinguishing existing-state evidence from any unapplied proposed-state checks.

## Recorded owner decision — public staging website

Anonymous access is approved for the separate public staging website, including its public enquiry and Apply Now journey. This does not authorize any remote change or further feature development.

- Staging Admin and Resident portals remain restricted to explicitly approved reviewers on custom domains, root pages.dev domains, deployment hashes and branch preview aliases.
- The separate public staging website must be excluded from search engine indexing. Before a later authorized deployment, verify noindex directives and crawler configuration in the generated artifact and served responses. Indexing exclusion is not an access control.
- Every form action, application link, enquiry submission and API destination must use staging resources exclusively, including behavior with JavaScript disabled. No production fallback is permitted.
- Anonymous Apply Now navigation may reach the staging Resident portal Access challenge. Anonymous website access does not grant anonymous Resident registration or bypass reviewer restrictions. An approved reviewer must authenticate before entering the restricted portal.
- The public website preview visibility choice remains separate from portal preview protection; confirm its exact hostname coverage in the administrator inventory and proposed diff before application.
- The existing proposal JSON's reviewer-only public website entries are superseded by this recorded decision. They are not apply-ready and must be reconciled only after the verified administrator inventory is supplied. Do not apply the old proposal as-is.
- No implementation, DNS, Pages or Access settings were changed to enact this decision. PRs #47–#51 stay draft. Final configuration diff and go/no-go remain pending the verified inventory and reviewer allowlist.

## Verified administrator inventory received

The owner supplied the verified three-application inventory and sole reviewer allowlist. The [final Access plan](CYCLE_2A_ACCESS_FINAL_PLAN.md) supersedes earlier inventory-pending conclusions and reviewer-only public-site proposals. It includes the supported Pages root/preview dashboard procedure, configuration diff, API Bypass assessment, indexing and anonymous-enquiry blockers, test matrix and current NO-GO checklist. No remote settings or application code were changed.
