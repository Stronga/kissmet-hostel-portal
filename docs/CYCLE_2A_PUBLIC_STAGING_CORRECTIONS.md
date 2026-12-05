# Authorized public staging website corrections

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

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

## Superseded dashboard procedure

The earlier Pages-managed procedure is withdrawn. The four API-created Access applications already protect root and wildcard hostnames. Do not enable the Pages policy toggle or recreate any application. See the current handover reconciliation for remaining verification gates.
