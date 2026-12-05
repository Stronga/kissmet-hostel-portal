# Denial evidence for websstuffs@gmail.com — Kissmet staging Access

Account: Kissmet `9265bd10baf9262f5fa79264e8db2d84`  
Queried: 3 Dec 2026, 10:18–10:22 AM UTC-4 (14:18–14:22 UTC)  
Scope: read-only. No policies, apps, IdPs, permissions or Pages-managed Access settings were changed.

**Verdict:** there is still no *actual authentication denial* for `websstuffs@gmail.com`. That identity has never appeared in Access authentication logs, GraphQL login events, or the Access user directory, so it has not reached policy evaluation in a way that emits a log row. Administrative policy tests and the live policy config support a default-deny outcome *if* that identity ever completed login, but those are not a logged denial.

Sanitized machine-readable copy: `denial-evidence-2026-12-03.json` (no tokens, cookies, OTPs or IP addresses).

---

## (a) Actual authentication denial from logs — none found

Endpoint: `GET /accounts/9265bd10baf9262f5fa79264e8db2d84/access/logs/access_requests`  
Required permission (any one): `Access: Audit Logs Read`, `Zero Trust Read`, or `Zero Trust Write`.

This session received HTTP 200. Codex’s earlier HTTP 403 is a missing-permission problem on that token or OAuth grant. The missing permission is one of the three names above. Nothing was changed to obtain this result.

| Query | Result |
|---|---|
| `email=websstuffs@gmail.com` exact (`email_exact=true`, `emailOp=eq`), since 2026-11-01 | **0 rows** |
| `email=websstuffs` substring, since 2026-11-01 | **0 rows** |
| `allowed=false`, since 2026-01-01 | **0 rows** (no denied login exists for any identity) |
| Entire retained log set (no `since`, limit 1000) | **10 rows**, all `user_email=lfcoogle@gmail.com`, all `allowed=true`, all `action=login` |

Access user directory (`GET /accounts/.../access/users`):

- `email=websstuffs@gmail.com` and `search=websstuffs`: **0 users**
- Account has **one** Access user: `lfcoogle@gmail.com` (`2617fd21-8f0d-5b79-805e-794ca548ce36`), last successful login 2026-12-03 09:38:48 AM UTC-4 (13:38:48Z)

GraphQL `POST /graphql` dataset `accessLoginRequestsAdaptiveGroups` (also tried `cf1AccessLoginsRawGroups`):

- These datasets have **no email field**. They key on `userUuid` / `cfRayId`.
- `isSuccessfulLogin=0` in the reviewer window 2026-12-03 13:00–15:00Z: **empty**
- Empty `userUuid` in the same window: **empty**
- Successful rows for userUuid `2617fd21-…` match the approved-reviewer logins below (`identityProvider=onetimepin`, `isSuccessfulLogin=1`)

### Retained authentication log (context — approved reviewer only)

All times also shown in UTC-4. IdP for every row: One-Time PIN (`onetimepin`). Identity: `lfcoogle@gmail.com`. Outcome: **allowed=true** / login.

| App | Hostname | App ID | Policy (GraphQL) | UTC | UTC-4 | Ray ID |
|---|---|---|---|---|---|---|
| Kissmet Staging Admin (pages.dev root) | kissmet-admin-staging.pages.dev | 9d473d67-…c65 | 3f9dab12-…72bc | 2026-12-03 13:38:48Z | 09:38:48 AM UTC-4 | a642f95079955a70 |
| Kissmet Staging Admin (pages.dev previews) | 47de7baa.kissmet-admin-staging.pages.dev | 8f623652-…d5a | bf0fa332-…d42d | 2026-12-03 13:39:28Z | 09:39:28 AM UTC-4 | a642fa4c1ece5a70 |
| Kissmet Staging Portal (pages.dev root) | kissmet-portal-staging.pages.dev | bde62707-…d7f | 6ce4acd3-…5511 | 2026-12-03 13:39:41Z | 09:39:41 AM UTC-4 | a642fa9b7e725a70 |
| Kissmet Staging Portal (pages.dev previews) | 400f55ed.kissmet-portal-staging.pages.dev | ef8a4e51-…806 | 2736c058-…e5c8 | 2026-12-03 13:39:51Z | 09:39:51 AM UTC-4 | a642fadbad2b5a70 |
| Kissmet Staging Admin | staging-admin.kissmetgroup.org | b616b120-…e2e | 2509a056-…bbc0 | 2026-12-03 13:40:24Z | 09:40:24 AM UTC-4 | a642fba65cd25a70 |
| Kissmet Staging Portal | staging-portal.kissmetgroup.org | a61fc345-…f80 | 10ec4ae3-…fbb8 | 2026-12-03 13:40:32Z | 09:40:32 AM UTC-4 | a642fbdccd445a70 |
| Kissmet Staging Admin (pages.dev previews) | chore-staging-env.kissmet-admin-staging.pages.dev | 8f623652-…d5a | (not queried in GraphQL) | 2026-12-03 13:40:39Z | 09:40:39 AM UTC-4 | a642fc085c905a70 |
| Kissmet Staging Portal (pages.dev previews) | chore-staging-env.kissmet-portal-staging.pages.dev | ef8a4e51-…806 | (not queried in GraphQL) | 2026-12-03 13:40:43Z | 09:40:43 AM UTC-4 | a642fc1eec505a70 |

Two older allowed logins for the same reviewer on the custom domains exist at 2026-12-02 01:12:44Z and 01:13:04Z (2026-12-01 09:12:44 PM and 09:13:04 PM UTC-4).

**Conclusion for (a):** no application, policy decision, timestamp or ray ID can be recorded for `websstuffs@gmail.com`, because no login attempt by that identity reached Access policy evaluation in the logs.

---

## (b) Administrative policy evaluation — not a live denial

Endpoint: `POST /accounts/.../access/policy-tests` then `GET .../policy-tests/{id}` and `.../users`.  
Start permission: `Access: Policy Test Write`. Read: `Access: Policy Test Write` or `Access: Policy Test Read`.  
These calls create a test job only. They do not modify policies.

**Limitation:** the tester only scores identities that already exist in the Access user directory. It cannot take an arbitrary email that has never authenticated. `websstuffs@gmail.com` is not an Access user, so the tester did not return (and cannot return) a deny result for that identity.

Positive control — `lfcoogle@gmail.com` is approved on every staging portal policy:

| App | Hostname | Policy ID | Test ID (prefix) | Tester outcome |
|---|---|---|---|---|
| Kissmet Staging Admin (pages.dev root) | kissmet-admin-staging.pages.dev | 3f9dab12-…72bc | 5f6dc1c508d16a5b… | complete; 1 user; lfcoogle **success** / approved; 0 blocked |
| Kissmet Staging Admin (pages.dev previews) | *.kissmet-admin-staging.pages.dev | bf0fa332-…d42d | 15e5e9d08d202689… | same |
| Kissmet Staging Portal (pages.dev root) | kissmet-portal-staging.pages.dev | 6ce4acd3-…5511 | 88b2400601ba28fe… | same |
| Kissmet Staging Portal (pages.dev previews) | *.kissmet-portal-staging.pages.dev | 2736c058-…e5c8 | 736a77a610f7e222… | same |
| Kissmet Staging Admin | staging-admin.kissmetgroup.org | 2509a056-…bbc0 | 4f7cd3a455dfb609… | same |
| Kissmet Staging Portal | staging-portal.kissmetgroup.org | 10ec4ae3-…fbb8 | 91055a290c34cdab… | same |

Combined test of all six policies: test id `94ccefa6afb3a5e534dab650eb7b87391095370d177a77df6caafa82b1a5874e`, status complete, total_users 1, users_approved 1, users_blocked 0. Evaluated: `lfcoogle@gmail.com` success. Not evaluated: `websstuffs@gmail.com`.

### Live policy configuration (read-only snapshot)

Each of the six apps has a single app-scoped policy, decision **Allow**, include **Emails = lfcoogle@gmail.com only**, empty exclude/require, One-Time PIN only, instant auth, 24h session. No Everyone. No Bypass.

Because Access is default-deny when no Allow rule matches, an authenticated `websstuffs@gmail.com` session *would be expected* to be denied. That is configuration inference, **not** an authentication-log event with `allowed=false`.

---

## What would produce a definitive (a) record

A completed Access login (OTP submitted) as `websstuffs@gmail.com` against one of the six app hostnames, followed by a new `GET .../access_requests?email=websstuffs@gmail.com&email_exact=true` that returns `allowed=false`. Requesting a PIN alone may never create a log row (this account’s logs contain only completed `action=login` events). Do not change policies to force a result.
