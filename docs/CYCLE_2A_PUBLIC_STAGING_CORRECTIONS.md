# Authorized public staging website corrections

Implemented only in the isolated staging artifact builder and staging-only configuration proposals. Production `www/`, canonical Worker configuration, backend enquiry implementation and portal layouts are unchanged.

## Corrections and evidence

- Generated `index.html` and `enquire.html` contain `noindex,nofollow`. The generated Pages `_headers` applies `X-Robots-Tag: noindex, nofollow` to every path. The artifact permits crawling so compliant crawlers can observe noindex; indexing exclusion is not authentication or a guarantee of removal from existing indexes.
- Home Enquiry now targets the same public staging website at `/enquire.html`. It requires no Resident registration or Access cookie. The form posts JSON to the existing `https://staging-api.kissmetgroup.org/public/enquiries`, with credentials omitted and no referrer. No duplicate storage, endpoint or management system was introduced.
- Existing server validation, honeypot suppression, durable/in-memory rate limiting, privacy-aware audit and reception task creation remain authoritative and unchanged. The browser forwards the existing honeypot field. It disables repeat submits in flight and uses fixed safe failure messages. Contact data is not put in URLs, browser storage or logs.
- JavaScript-disabled enquiry submission is safely disabled, with explanatory text; it cannot fall back to a GET containing contact data. The staging-only CSP blocks native form navigation while allowing same-origin scripts and fetch only to the staging API. Apply Now remains a literal link to `https://staging-portal.kissmetgroup.org/register`, including without JavaScript.
- The proposed staging-only Worker configurations explicitly include `https://kissmet-www-staging.pages.dev` alongside the existing staging custom origin for CORS. No wildcard preview origin or production origin was added. These files have not been applied remotely; public website previews remain unpublished pending visibility confirmation.

Validation: all 634 backend tests pass; backend typecheck passes. Six new artifact/browser-script integration tests cover all generated HTML/form/API destinations, production source hashes, noindex directives/headers, CSP, anonymous submission through the real route into the existing enquiry/reception workflow, audit privacy, honeypot suppression, invalid input, maintenance and rate-limit response handling. Existing enquiry service regression tests also pass, including rate limiting and staff workflow safeguards.

Local browser navigation confirmed Home → public Enquiry with enabled fields and the staging Apply Now destination. No real staging enquiry was submitted. API submission evidence comes from the real Worker route and migrations against an isolated in-memory test database. Local HTTP responses confirmed noindex headers and CSP; actual Cloudflare delivery remains a post-deployment check.

Evidence: `review-evidence/cycle2a/public-staging-artifact-evidence.json`, `public-staging-home.png`, `public-staging-enquiry.png`. Regenerate with `node cloudflare/release/build-staging-public.mjs`. The generated output stays ignored by Git.

## Remaining gates

The two artifact blockers in the earlier Access plan are resolved locally, not deployed. The public Pages project still does not exist. Pages/DNS creation, CORS application, portal root/preview Access changes, deployed noindex verification, authorized/anonymous matrix execution and release approval remain outstanding. Do not merge, remotely migrate, deploy or change Cloudflare settings yet.

The legacy zone Access API 403 remains an unresolved tooling limitation. It is not evidence that the three owner-verified Access applications are absent. Keep their existing policies and the API Bypass unchanged.

## Dashboard procedure for our later administrative session

These are instructions for a future explicitly authorized session, not authorization to perform them now. Use the [Cloudflare root/preview procedure](https://developers.cloudflare.com/pages/platform/known-issues/) and retain the existing custom-domain apps. [Preview protection alone excludes roots and custom domains](https://developers.cloudflare.com/pages/configuration/preview-deployments/).

| Pages project | Exact root to protect | Preview wildcard | Existing custom application to retain |
|---|---|---|---|
| `kissmet-admin-staging` | `kissmet-admin-staging.pages.dev` | `*.kissmet-admin-staging.pages.dev` | Kissmet Staging Admin |
| `kissmet-portal-staging` | `kissmet-portal-staging.pages.dev` | `*.kissmet-portal-staging.pages.dev` | Kissmet Staging Portal |

Repeat these steps for one project at a time:

1. In the correct account, snapshot the three current Access applications, policy IDs/rules, login settings and all applicable hostname/path matches. Check that the root and wildcard are not already covered. If overlapping coverage exists, stop and reconcile it rather than create another application.
2. Open **Workers & Pages → the staging project → Settings → General → Enable access policy**. Open **Manage** on the preview application generated by Pages. Record its ID and destination; do not manually recreate the existing custom-domain app.
3. Configure the generated policy to **Allow → Include → Emails → `lfcoogle@gmail.com` only**. Do not retain a default account-wide audience, Everyone or Bypass selector. Preserve **One-Time PIN**, **instant authentication**, and **24-hour session duration**. Stop if a policy is shared with production.
4. Open the generated application's configuration in **Zero Trust → Access controls → Applications**. Under **Public hostname**, remove the wildcard subdomain so the destination becomes the exact root in the table. Give this root application a distinct name if required and save. Recheck its sole-reviewer policy and login settings.
5. Return to **the same Pages project → Settings → General** and re-enable the preview Access policy, as Cloudflare documents. Inspect the resulting wildcard application and set the same sole-reviewer policy, OTP, instant authentication and 24-hour duration. If the UI indicates preview protection is already enabled but no wildcard application exists, stop to inspect rather than repeatedly toggle or create duplicates.
6. Confirm distinct root and wildcard coverage and the unchanged existing custom-domain application. Never assume the wildcard covers its root. Leave the Staging API Bypass/Allow policies and the public website untouched.
7. Test custom hostname, root, every retained deployment hash and branch alias, deep routes and direct assets. Anonymous and other-email sessions must not reach portal content; the approved reviewer must pass Access via their own OTP and then normal application authentication. Record effective application IDs and results. Do not share OTPs or cookies.
8. Stop on any unexpected access, lockout or overlap. Use the recorded application IDs for recovery; do not remove a working protection layer blindly or change production policies. Newly created root/preview coverage is a deliberate tightening of previously-uncovered surfaces, not a replacement for either custom-domain app.

The full anonymous-versus-authorized matrix and API authentication conditions remain in `CYCLE_2A_ACCESS_FINAL_PLAN.md`. No live write smoke test is implied by these instructions.
