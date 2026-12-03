# Cycle 2A — final Access configuration proposal and go/no-go

Status (updated 2026-12-03): **Access changes for Pages root/preview coverage APPLIED and verified anonymously; see [CYCLE_2A_ACCESS_APPLIED.md](CYCLE_2A_ACCESS_APPLIED.md). Release remains NO-GO.** Original status: GO for review of this plan; NO-GO for remote changes or release. Owner dashboard inspection is the verified inventory source. No settings were applied, no application development performed, and no deployment authorized. PRs #47–#51 remain draft.

## Verified inventory and reconciliation

Owner verified three self-hosted applications: Kissmet Staging Admin, Kissmet Staging Portal and Kissmet Staging API. Each portal has one Legacy Allow policy containing the sole approved reviewer, `lfcoogle@gmail.com`. Both use One-Time PIN, instant authentication and 24-hour sessions. The API has Legacy Bypass Everyone and Allow reviewer policies. Keep these unchanged.

Neither portal application covers its root pages.dev name or preview wildcard. Both Pages preview restrictions are disabled. Both projects are direct-upload, without Git integration. `kissmet-www-staging` does not exist.

The previous account API result of zero applications is superseded by this owner-verified dashboard inventory; it must not be used to infer absent applications. Legacy zone API enumeration still returns 403 with the current tool credentials. A Legacy policy label does not prove a separate zone-scoped application exists. The dashboard inventory resolves the known effective configuration for planning, but does not repair API visibility. Before saving changes, the administrator records application/policy IDs, full hostname/path rules, selector lists, scope and precedence, checks for other overlapping zone/account rules and snapshots settings. Do not broaden credentials or infer missing objects. Any unexpected object stops the change for reconciliation.

## Proposed diff — staging only

| Resource | Verified before | Proposed after |
|---|---|---|
| Existing Admin custom-domain app | Allow sole reviewer; OTP/instant/24h | Unchanged; retain `staging-admin.kissmetgroup.org` |
| Existing Resident custom-domain app | Allow sole reviewer; OTP/instant/24h | Unchanged; retain `staging-portal.kissmetgroup.org` |
| Admin Pages root | No Access coverage identified | Pages-managed root application for `kissmet-admin-staging.pages.dev`, sole reviewer, OTP/instant/24h |
| Resident Pages root | No Access coverage identified | Pages-managed root application for `kissmet-portal-staging.pages.dev`, same restrictions |
| Admin preview aliases | Pages protection disabled | Pages preview protection enabled; managed application `*.kissmet-admin-staging.pages.dev`, same restrictions |
| Resident preview aliases | Pages protection disabled | Pages preview protection enabled; managed application `*.kissmet-portal-staging.pages.dev`, same restrictions |
| Existing API app | Bypass Everyone plus reviewer Allow | Unchanged; application authentication/authorization remains mandatory |
| Public staging website | No Pages project | Later approved creation of `kissmet-www-staging`, anonymous website, all destinations staging-only, search indexing excluded; no portal bypass |
| Production resources and Git integration | Existing | No change |

Pages root and wildcard applications represent distinct currently-uncovered surfaces, not duplicates of the existing custom-domain apps. Expected additions using the documented method: two managed applications per portal, only after confirming those exact surfaces have no existing coverage. Do not manually recreate the three existing applications. If Cloudflare generates or reveals an application with overlapping coverage, reuse/reconcile it before continuing.

The older `cloudflare/release/staging-access-plan.json` is **not apply-ready**: its public-site protection proposal is superseded by the anonymous-site decision. Do not apply it as-is. No blanket `*.pages.dev` or `*.kissmetgroup.org` rule is proposed.

## Dashboard steps — only after explicit settings-change authorization

The following follows [Cloudflare's Pages root/preview procedure](https://developers.cloudflare.com/pages/platform/known-issues/). Preview protection alone excludes the root and custom hostnames. Existing custom applications are retained rather than recreated. Dashboard labels may differ slightly.

Repeat separately for `kissmet-admin-staging` and `kissmet-portal-staging`:

1. Select the correct staging Pages project. Snapshot settings and corresponding Access applications/policies, including IDs. Record all retained deployment hash URLs and branch aliases. Check exact/root/wildcard/path overlap first.
2. In project Settings → General, enable the Access policy for previews. Manage the generated application. Record its ID; replace any account-wide default audience with the sole approved reviewer. Set OTP, instant authentication and 24-hour duration. Remove no unrelated rules; stop if the generated policy is shared with production.
3. In that generated application's public hostname, remove the wildcard label to cover the project's exact root pages.dev name. Save; use a distinct root application name if required. Preserve reviewer policy and login settings.
4. Return to the same Pages project and enable the preview Access policy again. Inspect the newly generated wildcard application; restrict it to the same reviewer and login settings. Confirm exact-root and wildcard coverage both exist and have different intended destinations.
5. In Zero Trust → Access controls → Applications, inspect the existing named staging custom-domain app. Preserve it and its Legacy Allow policy. Verify its custom hostname/path and OTP/instant/24h settings; do not click Create for that custom domain.
6. Check that the root app, preview app and existing custom app cover their intended surfaces once each. Check older deployment hashes, branch aliases, deep routes and static assets. Do not assume a root wildcard matches its apex.
7. Test all three identity classes in the matrix below. The owner completes their own OTP login; no codes or cookies enter reports. Stop on unexpected access or lockout.

This procedure is a settings change even though it deploys no application code. Creation of managed coverage is not authorized merely by this document.

Public website, for a later separately approved window: create the distinct direct-upload project, with no Git integration; attach only an approved staging hostname after comparing existing DNS. Do not add an Access application for its anonymous website. Anonymous preview visibility was not separately confirmed: until that decision, do not publish public-site previews. Do not alter either portal's protection to make an enquiry work. No DNS or Pages action is currently authorized.

## Policy conflicts and release blockers

1. **Confirmed portal exposure gap:** existing custom applications do not cover Pages roots/previews. Enabling previews alone is insufficient. Proposed root plus wildcard coverage closes the gap only after application and successful tests.
2. **API Bypass is intentional:** its reviewer Allow rule does not make the API reviewer-only. Retain Bypass as approved. CORS is not authorization. Code inspection finds Admin session/staff middleware, Resident session/role checks, keyed staging OTP lookup, signed connector heartbeat and keyed maintenance verification. Existing regression tests cover authentication and role denials. This supports the design but does not certify deployed runtime configuration or every ownership boundary. Validate anonymous rejection of sensitive reads, expired/invalid sessions, resident-to-staff denial, cross-resident ownership, unsigned/replayed connector requests and missing OTP lookup key. Public enquiry and public reference data remain intentionally anonymous. During maintenance, write paths must return maintenance denial.
3. **Confirmed public-site indexing blocker:** `www/index.html` declares `index,follow`; the staging builder currently copies it unchanged. The future staging artifact must replace that with noindex directives and suitable served `X-Robots-Tag`; verify root and every HTML entry. Preserve production source. Do not combine robots.txt crawl blocking with an expectation that crawlers will fetch and discover noindex. Index exclusion is not privacy protection.
4. **Confirmed anonymous-enquiry conflict:** the current staging builder sends Enquiry to `https://staging-portal.kissmetgroup.org/enquire`, which will be reviewer-restricted. It cannot satisfy anonymous enquiry as prepared. A public-site enquiry destination that submits only to the staging public enquiry API is required before that journey can pass. No public exception to the Resident app is proposed. This correction remains unapplied under the owner's no-development instruction; separate authorization is required if an artifact/configuration-only solution cannot supply the existing journey.
5. **Potential conflicts not yet cleared:** path-specific rules, shared policies, generated defaults, additional legacy objects and aliases. Owner's verified inventory supplies the baseline, but IDs and exact matching rules still require the pre-change snapshot. Any production-shared rule must remain untouched.

## Final access acceptance matrix

All post-change results below are **expected, not executed**. Record actual URL, timestamp, application/policy ID, final redirect and redacted evidence. Test every retained hash and branch alias in the administrator inventory, including direct assets and deep links. Never treat firewall error 1010 as proof of Access authorization.

| Surface | Anonymous | Approved reviewer after Access OTP | Other authenticated email |
|---|---|---|---|
| Admin custom domain | Challenge/deny; no application content | Access passes; staff application login still required | Denied |
| Resident custom domain | Challenge/deny; no application content | Access passes; Resident application login still required | Denied |
| Each portal root pages.dev | Same protection as custom domain | Correct portal loads | Denied |
| Every portal deployment-hash and branch alias | Challenge/deny, including direct assets/deep routes | Correct deployment loads | Denied |
| Public staging website | Public, no Access challenge; noindex verified | Public | Public |
| Public enquiry journey | Form accessible and only staging endpoint used; submissions need separate test-write authorization | Same | Same |
| Apply Now | Opens staging Resident destination and Access challenge | Enters staging Resident journey after reviewer authentication | Denied at Resident Access |
| API sensitive Admin/Resident reads | Application 401/403 despite Access Bypass | Access identity alone grants no API session; valid role/ownership still required | Same application authorization rules |
| Public API availability/reference reads | Intentionally public | Same | Same |
| OTP lookup, connector and privileged maintenance verification | Reject missing respective key/signature | Reviewer OTP session does not substitute for those credentials | Same |
| Frozen API writes/background dispatch | Blocked; no mutations | Blocked; no mutations | Blocked; no mutations |

Testing public enquiry submission, OTP issuance, authenticated reads that write audit/rate-limit records, or other smoke actions is not silently read-only. Agree explicit staging test scope first. Do not submit forms or change records under the current prohibition.

## Final go/no-go checklist

- [x] Owner-verified three-app baseline and sole reviewer identity received.
- [x] Preserve OTP, instant authentication, 24-hour sessions and API Bypass.
- [x] Staging-only proposed resource diff, conflict assessment, dashboard sequence and identity test matrix prepared.
- [x] Legacy inventory discrepancy reconciled for planning using owner evidence; API 403 retained as a tooling limitation, not a missing-app conclusion.
- [x] Pre-change snapshot (2026-12-03): exact application/policy IDs, hostname/path matches, precedence and absence of unexpected overlapping/shared rules.
- [x] Explicit authorization to apply the precise Access changes (owner, 2026-12-03). Four root/preview apps applied; anonymous matrix 30/30 → Access challenge. Approved-reviewer OTP pass-through still pending the owner's own sign-in.
- [ ] Deployed API authentication/authorization checks pass under the agreed smoke-test scope.
- [ ] Public staging artifact excludes indexing and supports the anonymous enquiry journey; all links/forms and fallback behavior use staging only.
- [ ] Public-site preview visibility confirmed before publishing any such previews.
- [ ] Separate approval for public Pages project/DNS creation and staging asset deployment.
- [ ] Release approval following the existing maintenance/backup/migration/rollback sequence, including a fresh frozen backup and retained records.

**Current verdict: NO-GO for applying settings, merging, remote migrations or deployment.** The configuration plan is ready for review; access coverage is not yet remediated or tested. Keep PRs #47–#51 draft. Production remains untouched.

Additional primary reference: [Pages preview protection scope](https://developers.cloudflare.com/pages/configuration/preview-deployments/). This proposal paraphrases the documented root/preview workflow; no authentication or firewall bypass is recommended.

## Authorized public staging corrections completed locally

The two public-site artifact blockers are resolved locally: generated noindex metadata/headers and an anonymous enquiry form using the existing public staging API and reception workflow. Production files are unchanged. See [corrections and verification evidence](CYCLE_2A_PUBLIC_STAGING_CORRECTIONS.md), including the exact future dashboard steps. Earlier descriptions of these two blockers are historical; deployed verification and administrative changes remain pending explicit approval. The legacy Access API 403 remains a tooling limitation, not evidence of absent applications. STR2-001–009 stay reserved.


## Applied 2026-12-03

The owner authorized the staging-only Pages Access correction. Four self-hosted apps were added: admin root `9d473d67…`, admin previews `8f623652…`, portal root `bde62707…`, portal previews `ef8a4e51…`. Each allows only the sole reviewer and uses OTP only, instant auth and 24h sessions. The three existing apps, the API Bypass, production, DNS and deployments are unchanged. Anonymous access to every root, hash, branch-alias, deep-link and asset URL now redirects to Access. The non-allowlisted email received no code. Full before/after, IDs, matrix and rollback: [CYCLE_2A_ACCESS_APPLIED.md](CYCLE_2A_ACCESS_APPLIED.md). The earlier note that the zone API returns 403 is superseded: on 2026-12-03 the zone endpoint returned the same three apps.
