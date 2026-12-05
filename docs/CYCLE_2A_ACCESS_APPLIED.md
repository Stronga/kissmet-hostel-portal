# Cycle 2A — Cloudflare Access applied: Pages root + preview coverage (staging)

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

Date: Thursday 3 Dec 2026, about 09:12–09:30 (UTC-4). Account: **Kissmet `9265bd10…`** only. Authorization: owner message t204u, approved with "Go ahead" (t204s1243). Method: Cloudflare API (Access apps endpoint), using the same hostnames that Cloudflare's documented Pages procedure creates ([Known issues: Enable Access on your `*.pages.dev` domain](https://developers.cloudflare.com/pages/platform/known-issues/)). That procedure ends with one exact-root app and one `*.<project>.pages.dev` preview app per project, and that is what was created.

## 1. Pre-change snapshot (`before/`)
- A snapshot of all Access apps, reusable policies, IdPs, the Access org, both Pages projects, all deployments and aliases, and the anonymous matrix before the change was taken before any write. The sanitized copy is in the evidence JSON linked at the end.
- Access apps (3), matching the owner's dashboard inventory:
  - `b616b120-9efa-46cf-b64f-a73686839e2e` Kissmet Staging Admin, `staging-admin.kissmetgroup.org`. App-scoped policy `2509a056…`: Allow, email `lfcoogle@gmail.com`.
  - `a61fc345-837c-42b1-9b52-4357e9372f80` Kissmet Staging Portal, `staging-portal.kissmetgroup.org`. Policy `10ec4ae3…`: Allow, same email.
  - `3da4a60e-714b-4990-8811-5816287fa285` Kissmet Staging API, `staging-api.kissmetgroup.org`. Policies `7dcde377…` (Bypass, Everyone) and `bbca77ff…` (Allow, email).
  - All three use IdP One-Time PIN (`88765a63-c620-4b44-bfba-d347886ffab0`) only, with instant auth on and a 24h session.
- Reusable (account) policies: **0**. The existing policies are app-scoped ("Legacy" in the dashboard).
- IdPs: One-time PIN `88765a63…` (onetimepin) and the built-in Cloudflare IdP `aeb91bbe…`.
- Access org auth domain: `bitter-sky-6d41.cloudflareaccess.com`.
- Zone-level Access endpoint for `kissmetgroup.org` (`31eec951…`): this time it returned **the same 3 apps** with no 403. No zone-level or account-level app covered any `*.pages.dev` hostname, and there were no path rules or wildcards.
- Pages: `kissmet-admin-staging` (domains: `kissmet-admin-staging.pages.dev`, `staging-admin.kissmetgroup.org`; production branch `main`; canonical deployment `47de7baa`). `kissmet-portal-staging` (domains: `kissmet-portal-staging.pages.dev`, `staging-portal.kissmetgroup.org`; `main`; canonical deployment `400f55ed`).
- **Exposure confirmed before the change:** every root, deployment-hash, branch-alias, deep-link and `/assets/*.js|css` URL on both `pages.dev` projects returned **200 with the app HTML/JS/CSS** to anonymous requests. The custom domains were already 302 to Access.

No permission was missing. Every read and write succeeded.

## 2–3. Changes made (4 new Access apps; nothing else modified)
All four are self-hosted apps with one app-scoped policy each. Settings: **Allow**, Include **Emails = `lfcoogle@gmail.com`** (only), allowed IdPs **One-Time PIN only** (`88765a63…`), **instant auth (auto_redirect_to_identity) = true**, **session 24h**, app launcher hidden, HttpOnly cookie. No Everyone and no Bypass rules.

| Order | App ID | Name | Hostname (destination) | Policy ID |
|---|---|---|---|---|
| 1 | `9d473d67-f2e4-4115-b2c6-01fac8bc4c65` | Kissmet Staging Admin (pages.dev root) | `kissmet-admin-staging.pages.dev` | `3f9dab12-2fd7-410b-ab77-2d5bb22972bc` |
| 2 | `8f623652-d834-4cbd-a5d3-39fade3d2d5a` | Kissmet Staging Admin (pages.dev previews) | `*.kissmet-admin-staging.pages.dev` | `bf0fa332-6ac0-4c06-96b3-dba4fa1ed42d` |
| — | *Admin was verified anonymously (15/15 → 302 Access) before the portal was started* | | | |
| 3 | `bde62707-e47a-4576-9d39-3769282bfd7f` | Kissmet Staging Portal (pages.dev root) | `kissmet-portal-staging.pages.dev` | `6ce4acd3-f9f9-45f4-a9ad-dccd043e5511` |
| 4 | `ef8a4e51-529e-4c84-8a94-716038eed806` | Kissmet Staging Portal (pages.dev previews) | `*.kissmet-portal-staging.pages.dev` | `2736c058-5ef8-434e-bea9-304bcf17e5c8` |

**Before → after**

| Resource | Before | After |
|---|---|---|
| Admin custom-domain app `b616b120` | Allow reviewer; OTP/instant/24h | **Unchanged** |
| Portal custom-domain app `a61fc345` | Allow reviewer; OTP/instant/24h | **Unchanged** |
| API app `3da4a60e` (Bypass `7dcde377` + Allow `bbca77ff`) | as listed | **Unchanged** (`/health` still 200) |
| `kissmet-admin-staging.pages.dev` | No Access; app public | App `9d473d67`, reviewer only |
| `*.kissmet-admin-staging.pages.dev` | No Access; public | App `8f623652`, reviewer only |
| `kissmet-portal-staging.pages.dev` | No Access; public | App `bde62707`, reviewer only |
| `*.kissmet-portal-staging.pages.dev` | No Access; public | App `ef8a4e51`, reviewer only |
| Org settings, IdPs, reusable policies, DNS, Pages deployments, D1, Workers, production (`kissmetgroup.org` still 200) | — | **Unchanged** |

Overlap check: the four new hostnames don't overlap each other or the existing apps. The `*.x.pages.dev` wildcard does not match the apex `x.pages.dev`, so each surface is covered exactly once.

Note on "Pages-managed": the apps were created through the Access API rather than the dashboard's **Settings → Enable access policy** button. The hostnames and policy shape are the end state that procedure documents. I could not see whether the Pages settings page now shows the toggle as "enabled", because I have no dashboard view. If the owner later clicks that button, Cloudflare could generate a **duplicate** `*.<project>.pages.dev` app. Don't click it; if a duplicate does appear, delete the duplicate.

## 5. Live verification — anonymous matrix (after)
**30/30 surfaces return 302 to `bitter-sky-6d41.cloudflareaccess.com/cdn-cgi/access/login/<host>`, with no app HTML, JS or CSS in the body.** Extra probes also return 302: query string, upper-case host, `/index.html`, `/favicon.ico`, HEAD, and POST. A few requests first timed out from the box (`000`, a box network blip that also happened before the change). They were retried and returned 302 . `main.<project>.pages.dev` returned 404 before the change, because no such alias exists; it now returns 302 because the wildcard covers it.

| Project | Surface | URL | Before | After | After Location |
|---|---|---|---|---|---|
| admin | custom | `https://staging-admin.kissmetgroup.org/` | 302 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | custom-deeplink | `https://staging-admin.kissmetgroup.org/bookings` | 302 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | root | `https://kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | root-deeplink | `https://kissmet-admin-staging.pages.dev/bookings` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | root-asset-js | `https://kissmet-admin-staging.pages.dev/assets/index-DU6milSr.js` | 200 APP_JS | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | root-asset-css | `https://kissmet-admin-staging.pages.dev/assets/index-BQh9YXuy.css` | 200 APP_CSS | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash | `https://47de7baa.kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash | `https://e0c8d93f.kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash | `https://69bb0c8d.kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash | `https://1da8550c.kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash-asset | `https://47de7baa.kissmet-admin-staging.pages.dev/assets/index-DU6milSr.js` | 200 APP_JS | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | hash-deeplink | `https://47de7baa.kissmet-admin-staging.pages.dev/residents` | 200 APP_HTML | 302 | - |
| admin | branch-alias | `https://main.kissmet-admin-staging.pages.dev/` | 404 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | branch-alias | `https://chore-staging-env.kissmet-admin-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| admin | branch-alias-asset | `https://chore-staging-env.kissmet-admin-staging.pages.dev/index.html` | 308 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | custom | `https://staging-portal.kissmetgroup.org/` | 302 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | custom-deeplink | `https://staging-portal.kissmetgroup.org/login` | 302 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | root | `https://kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | root-deeplink | `https://kissmet-portal-staging.pages.dev/login` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | root-asset-js | `https://kissmet-portal-staging.pages.dev/assets/index-ChgfC3gi.js` | 200 APP_JS | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | root-asset-css | `https://kissmet-portal-staging.pages.dev/assets/index-DBfJ8612.css` | 200 APP_CSS | 302 | - |
| portal | hash | `https://400f55ed.kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | hash | `https://b3bfd3d1.kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | hash | `https://358f06bf.kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | - |
| portal | hash | `https://13661bb3.kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | hash-asset | `https://400f55ed.kissmet-portal-staging.pages.dev/assets/index-ChgfC3gi.js` | 000 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | hash-deeplink | `https://400f55ed.kissmet-portal-staging.pages.dev/dashboard` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | branch-alias | `https://main.kissmet-portal-staging.pages.dev/` | 404 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | branch-alias | `https://chore-staging-env.kissmet-portal-staging.pages.dev/` | 200 APP_HTML | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |
| portal | branch-alias-asset | `https://chore-staging-env.kissmet-portal-staging.pages.dev/index.html` | 308 | 302 | https://bitter-sky-6d41.cloudflareaccess.com/… |


### Denied (unapproved) email
- Config: every new policy includes only `email: lfcoogle@gmail.com`, with no exclude or require rules. The after-snapshot confirms this.
- Live: on `kissmet-admin-staging.pages.dev` I requested a One-Time PIN using this bot's own inbox, which is not on the allowlist. Access showed its standard non-enumerating "A code has been emailed…" page. **No OTP email arrived** in the inbox or the spam folder within about 6 minutes, so that identity cannot get a session. The Access request log has no entries, which is expected because no login was completed.

### Approved reviewer — waiting on the owner (not attempted by the bot)
The owner should sign in as `lfcoogle@gmail.com` and enter the emailed PIN at:
1. https://kissmet-admin-staging.pages.dev/ → should reach the Kissmet **staff login** (app login still required)
2. https://47de7baa.kissmet-admin-staging.pages.dev/ (preview wildcard)
3. https://kissmet-portal-staging.pages.dev/ → should reach the **Resident login**
4. https://400f55ed.kissmet-portal-staging.pages.dev/ (preview wildcard)
5. Control check: https://staging-admin.kissmetgroup.org/ and https://staging-portal.kissmetgroup.org/ should behave as before.

Each app has its own session, so expect one PIN prompt per hostname. Cookies on `*.pages.dev` hosts are not shared.

## Blockers / remaining
- Reviewer OTP sign-in (above) needs the owner.
- Pages "Enable access policy" toggle state can't be seen without the dashboard. Don't click it (duplicate risk).
- Not in this scope and still open: public staging website, the 0024 migration fix, admin smoke tests, release approval.

## Rollback (removes only the 4 new apps; the existing 3 apps are untouched)
```
DELETE /client/v4/accounts/9265bd10baf9262f5fa79264e8db2d84/access/apps/9d473d67-f2e4-4115-b2c6-01fac8bc4c65   # admin root
DELETE /client/v4/accounts/9265bd10baf9262f5fa79264e8db2d84/access/apps/8f623652-d834-4cbd-a5d3-39fade3d2d5a   # admin previews
DELETE /client/v4/accounts/9265bd10baf9262f5fa79264e8db2d84/access/apps/bde62707-e47a-4576-9d39-3769282bfd7f   # portal root
DELETE /client/v4/accounts/9265bd10baf9262f5fa79264e8db2d84/access/apps/ef8a4e51-529e-4c84-8a94-716038eed806   # portal previews
```
Deleting an app also deletes its app-scoped policy. Rolling back makes the `pages.dev` surfaces public again. Only do it if the reviewer is locked out; in that case, prefer fixing the policy instead.

## Updated readiness verdict
- **Access exposure gap: CLOSED for anonymous users** (verified 30/30 plus extra probes). Reviewer pass-through: **pending the owner's OTP test**.
- Staging release overall: **still NO-GO** until the reviewer test passes and the other open gates are closed (admin smoke tests, 0024 fix before production, public staging site decision, explicit release approval). PRs #47–#51 remain draft; nothing was merged or deployed.

Sanitized evidence (snapshots before and after, plus the full matrix before and after): [`review-evidence/cycle2a/access-pagesdev-applied-2026-12-03.json`](review-evidence/cycle2a/access-pagesdev-applied-2026-12-03.json). Raw snapshots stay with the operator. No tokens, cookies or OTPs are recorded.
