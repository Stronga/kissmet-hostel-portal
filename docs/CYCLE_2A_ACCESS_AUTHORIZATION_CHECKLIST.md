# Cycle 2A — Cloudflare Access administrator authorization checklist

Status: **awaiting verified administrator inventory, reviewer allowlist and public-site visibility decision**. This is a preparation checklist, not the final release go/no-go. No remote configuration change is authorized. PRs #47–#51 must remain drafts. Production is excluded.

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
| Separate staging website anonymous or reviewer-only | Pending owner decision |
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
