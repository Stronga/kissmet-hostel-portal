# Kissmet Hostel — second-round staging readiness

Local validation only. Nothing in this report was deployed, merged, or applied to a remote D1. Synthetic names, rooms, and amounts are fixtures. They are not Kissmet inventory, rates, or people.

## 1. Requirement IDs

| ID | State | Where |
|---|---|---|
| AUX-13, AUX-14, AUX-22 shell | Delivered | Phase 1, PR #33. Not merged. |
| AUX-15, AUX-16, AUX-17, AUX-18, AUX-19 read model, AUX-22 route gates | Delivered | Phase 2, PR #34, merged to `main`. |
| AUX-32, and AUX-16 / AUX-20 / AUX-21 on the Phase 3a screens | Delivered on the open stack | PR #35. Not merged. |
| D8 enquiry part of AUX-17, receipt issue search | Delivered on the open stack | PR #36. Not merged. |
| AUX-24, AUX-25, AUX-26, AUX-27, AUX-28, AUX-29 navigation, room-type catalog | Delivered on the open stack | PR #38. Not merged. |
| AUX-29 service enforcement, AUX-30, AUX-31, stage announcements | Delivered on the open stack | PR #39. Not merged. |
| D11 / AUX-23 public Apply Now | Delivered on the open stack | PR #42. Coming-soon Apply Now and Make an Enquiry use environment-specific portal URLs. New applications obey open, closed, and upcoming. Existing applications and enquiries stay independent. |
| D12 / AUX-31 exception | Delivered on the open stack | PR #43. Ordinary refunds still stop at the maintenance fee. An exceptional refund needs `refund:exception`, a reason, and a different approver. |
| D13 allocation expiry | Delivered on this pull request | Migration `0031`. Daily cron queues internet revocation and a departure task. The bed stays assigned until staff confirm departure. |
| §16 capture tool as an npm script | Outstanding | Screenshots for this round were taken with a local script. Puppeteer is not a project dependency. |

Phase 6 added the Ghana Card line to the student requirements checklist. Submit already required it. D11, D12, and D13 are the later rows in the table above.

## 2. Pull requests

| PR | Branch | Stack | Merge status |
|---|---|---|---|
| #35 | `cursor/phase-3a-admin-modules-9f92` | Base is `main` | Open. Not merged. |
| #36 | `cursor/phase-3b-public-enquiries-9f92` | On #35 | Open. Not merged. |
| #38 | `cursor/phase-4-resident-lifecycle-9f92` | On #36 | Open. Not merged. |
| #39 | `cursor/phase-5-resident-services-9f92` | On #38 | Open. Not merged. |
| #40 | `cursor/phase-6-integration-validation-2069` | On #39 | Open. Not merged. |
| #41 | `cursor/phase-7a-resident-visual-2069` | On #40 | Open. Not merged. |
| #42 | `cursor/phase-7b-apply-now-2069` | On #41 | Open. Not merged. |
| #43 | `cursor/phase-7c-exceptional-refunds-2069` | On #42 | Open. Not merged. |
| This Phase 7d PR | `cursor/phase-7d-allocation-expiry-2069` | On #43 | Open. Not merged. |

`origin/main` is still `810e389e`, the Phase 2 merge. The stack is linear: #35 is based on `main`, and each later pull request is based on the previous head. Nothing on `main` has landed after `810e389e`, so the stack does not need a rebase. Merge from the bottom: #35, #36, #38, #39, #40, #41, #42, #43, then this pull request. Do not merge out of order. Do not merge from this work.

## 3. Migration inventory

`0026` was never created. That is intentional. The protected fee is read from `bookings.maintenance_fee_minor`, which already exists. There is no missing or failed `0026` row.

Staging D1 `kissmet-hostel-staging` (`958f10b6-a7a6-4943-8c20-afe9b97e6388`) was read by the owner on 1 December 2026. `d1_migrations` contains ids 1–22, `0001_canonical_schema.sql` through `0022_refund_records_credit_notes.sql`. The last applied timestamp is 2026-11-23 07:26:14 UTC. This programme did not query or change that database. `0023` and everything after it are pending.

| File | On `main` | Pending on staging |
|---|---|---|
| 0001–0022 | Yes | Applied. Ids 1–22. Leave these rows in place. |
| `0023_staff_tasks.sql` | Yes | Pending |
| `0024_application_lifecycle.sql` | No | Pending |
| `0025_room_type_catalog.sql` | No | Pending. Adds an empty catalog. |
| `0027_accommodation_enquiries.sql` | No | Pending |
| `0028_stage_announcements_and_refund_fee.sql` | No | Pending |
| `0029_application_availability.sql` | No | Pending. D11. |
| `0030_exceptional_maintenance_fee_refund.sql` | No | Pending. D12. |
| `0031_allocation_expiry.sql` | No | Pending. D13. |

Apply that list in filename order. The absent `0026` is not a step.

## 4. API and config changes in this pull request

No new route and no config change.

`GET /resident/me/applications/:id/requirements` now includes a Ghana Card item for students. Submit already rejected a student application that had no Ghana Card. Non-students still need a Ghana Card. A preferred room type is still required only after an admin activates one catalog row.

The local seed and its account list are `cloudflare/seeds/lifecycle-synthetic.sql` and `cloudflare/seeds/lifecycle-synthetic.accounts.json`. The generator is `cloudflare/scripts/lifecycle-synthetic-sql.mjs`. It refuses `--remote`, staging, and production. `--check` applies the SQL only in memory. `--apply-local` is the only apply path and it uses Wrangler `--local`.

## 5. Test results

| Suite | Result |
|---|---|
| Worker `vitest run` | 595 passed, 46 files. Phase 5 baseline 588. The 7 new tests are in `cloudflare/tests/phase6-lifecycle-integration.test.ts`. |
| Admin `vitest run` | 275 passed, 34 files |
| Resident `vitest run` | 194 passed, 25 files |

## 6. End-to-end results

The integration test uses the Worker app, real middleware, and migrations 0001–0028 in sql.js. The local D1 test adapter now runs batches one at a time, which is how D1 serialises writes.

| Flow | Result |
|---|---|
| Seed states listed in section 9 | Each row is present with the expected resident and application status. |
| Registration, OTP, gender, documents, draft, failed submit, successful submit | Passed. OTP was read from the local capture, not sent. |
| Corrections with a required reason, resubmit on the same reference, then approval | Passed. |
| Rate-card agreement, payment, verification, confirmation, allocation | Passed. A bed already held by the synthetic current resident was refused. |
| Allocation promotes `applicant` to `resident`. Ending it sets `past_resident`. The payment row remains. | Passed. |
| Maintenance fee of 20000 protected once across two verified payments. The second request that would spend the fee returns 409. | Passed. |
| The requester cannot approve. A different staff user can. Payout writes one credit note. | Passed. |
| Two simultaneous refunds of the full protected remainder | One 201 and one 409. |
| Public enquiry creates one reception task. A honeypot stores nothing. Accounts do not see the enquiry task. A second activity read does not duplicate the application task. | Passed. |
| Maintenance cannot read payments or residents. Reception cannot read refunds or internet. Maintenance can read the maintenance queue. | Passed. |
| Future allocation stays an applicant and cannot create maintenance. A date-expired active allocation becomes `past_resident` and the allocation row stays `active`. | Passed. |
| Announcements split into applicant, approved-applicant, and resident feeds. | Passed. |

## 7. Typecheck, build, and npm audit

| Check | Result |
|---|---|
| `tsc --noEmit` in cloudflare, admin-frontend, and resident-frontend | Passed |
| `vite build` with `VITE_API_BASE_URL=https://api.example.com` | Passed for admin and resident. Not a deploy. |
| Worker `npm audit --omit=dev` | 0 |
| Worker full `npm audit` | 3 high. `ws` through `miniflare` and `wrangler`. The suggested fix downgrades Wrangler. Lockfile unchanged. |
| Admin and resident `npm audit` | 2 high and 1 moderate in each. Lockfiles unchanged. Same pre-existing `react-router` and `ws` advisories recorded in Phase 5. |

## 8. Screenshots

Local Vite against a fixture API. Synthetic labels. Desktop is 1440×900. Mobile is 390×844. Files are under `/opt/cursor/artifacts/phase6/`.

| Surface | Files |
|---|---|
| Admin login | `admin-login-1440.png`, `admin-login-390.png` |
| Dashboard and mobile drawer | `admin-dashboard-1440.png`, `admin-dashboard-390.png`, `admin-nav-drawer-390.png` |
| Applications and details modal | `admin-applications-1440.png`, `admin-applications-390.png`, `admin-applications-modal-1440.png` |
| Rooms, beds expanded | `admin-rooms-1440.png`, `admin-rooms-expanded-1440.png` |
| Bookings, allocations, residents | `admin-bookings-1440.png`, `admin-bookings-390.png`, `admin-allocations-1440.png`, `admin-residents-1440.png` |
| Payments and refund request | `admin-payments-1440.png`, `admin-payments-390.png`, `admin-refund-modal-1440.png`, `admin-refund-modal-390.png` |
| Receipts, refunds, maintenance, internet, announcements, messages, enquiries | matching `admin-*-1440.png` files, plus mobile enquiries, maintenance, and payments |
| Reports, staff, setup, audit, settings | matching `admin-*-1440.png` files |
| Resident login, register, enquiry | `resident-login-1440.png`, `resident-login-390.png`, `resident-register-1440.png`, `resident-enquire-1440.png` |
| Resident home through documents | `resident-home`, `resident-application`, `resident-booking`, `resident-payments`, `resident-room`, `resident-maintenance`, `resident-announcements` at 1440 and 390; messages, profile, and documents at 1440; `resident-nav-drawer-390.png` |

The refund dialog shows the protected maintenance fee after the refundable read returns. The fixture API is not the Worker. The Worker behaviour is the integration test in section 6.

## 9. Synthetic staging account scenarios

Staff password for every role, local fixture only: `Synthetic-Phase6-Staff-01`. Usernames: `syn.super`, `syn.manager`, `syn.reception`, `syn.accounts`, `syn.maintenance`. Institution `synu`. Room type `SYN-SHARED`. Rooms `SYN-F`, `SYN-M`, and `SYN-X`. Rate card `SYN-AC-2` is 200000 minor units. None of these are Kissmet rates or capacities.

| Scenario | Resident status | Application | Accommodation |
|---|---|---|---|
| Registrant | applicant | none | none |
| Draft | applicant | draft | none |
| Submitted | applicant | submitted | none |
| Under review | applicant | under_review | none |
| Corrections | applicant | corrections_required | none |
| Rejected | applicant | rejected | none |
| Cancelled | applicant | cancelled | none |
| Withdrawn | applicant | withdrawn | none |
| Reapplicant | applicant | withdrawn, then a new draft | none |
| Approved applicant | applicant | approved | pending booking |
| Future allocation | applicant | approved | active allocation starting 2099-06-01 |
| Current resident | resident | approved | active allocation covering today |
| Expired allocation | stored as resident, reconciled to past_resident | approved | allocation row still `active`, end date already passed |
| Past resident | past_resident | approved | allocation `ended`; verified payment and receipt remain |

## 10. Proposed staging deployment

Do not run this until the owner gives a separate authorization. This report does not merge, deploy, apply a remote migration, send SMS, or contact the Pi or MikroTik.

Staging already has accounts. Keep them. Do not load `cloudflare/seeds/lifecycle-synthetic.sql` into this staging database. The file is a synthetic fixture with fixed primary keys, labelled SYNTHETIC, and it refuses `--remote`. It would collide with the accounts already there. Use it only against an empty local database, or a new empty database created for that purpose.

1. Export staging D1 `958f10b6-a7a6-4943-8c20-afe9b97e6388` and keep that file until the new Worker has been checked. The export includes `d1_migrations` ids 1–22 and the existing accounts.
2. Merge from the bottom: #35, #36, #38, #39, #40, #41, #42, #43, then this pull request.
3. Apply only the pending files, in filename order: `0023_staff_tasks.sql`, `0024_application_lifecycle.sql`, `0025_room_type_catalog.sql`, `0027_accommodation_enquiries.sql`, `0028_stage_announcements_and_refund_fee.sql`, `0029_application_availability.sql`, `0030_exceptional_maintenance_fee_refund.sql`, `0031_allocation_expiry.sql`. There is no `0026`.
4. Deploy the Worker to the staging environment only. The daily cron is `15 0 * * *`. Africa/Accra is UTC year-round, so that is 00:15 hostel time. The cron sets `expired_at`, reconciles resident status, opens a departure task, and sets an internet account to `sync_status = pending`. It does not call MikroTik and it does not mark the account suspended.
5. Deploy the admin Pages project, then the resident Pages project, both to their staging projects. Staging portal is `https://staging-portal.kissmetgroup.org` and staging API is `https://staging-api.kissmetgroup.org`. Production stays `https://portal.kissmetgroup.org` and `https://api.kissmetgroup.org`.
6. Publish the coming-soon site only to the staging host. `www/portal-links.js` sends a host containing `staging` to the staging portal, and the production hostnames to the production portal. Any other host, including local preview, uses `http://localhost:5174`. Apply Now goes to `/register`. Make an Enquiry stays `/enquire`.
7. Check an existing staging account can still sign in. Check a closed application period rejects a new application and still accepts a correction on an existing one. Check an ordinary refund still stops at the maintenance fee. Check a date-expired allocation remains `active` until Confirm departure.

## 11. Migration safety and recovery

`cloudflare/tests/phase7-recovery.test.ts` exports a database that has only `0001`–`0022`, restores those bytes, and checks the inserted user is still there and `staff_tasks` does not exist yet. The same test then applies the full local chain and checks the head is `0031` and the refund trigger exists. That is a local sql.js copy, not the staging database.

If a staging migration fails, stop. Do not apply the next file. Restore the export from step 1. Restoring that export returns `d1_migrations` to ids 1–22 and returns the existing accounts. Deploy the Worker that is already on staging today, which matches that schema. Do not hand-edit a half-applied table.

`0024` rebuilds `applications`. Take the export before it, not after. `0025` adds an empty catalog and a nullable column. `0027` adds `accommodation_enquiries`. `0028` rebuilds the announcement audience check and adds the fee trigger. `0029` adds application-availability columns with defaults. `0030` adds `refunds.exceptional` with default 0 and replaces the fee trigger so only an exceptional row may include the fee. `0031` adds `allocations.expired_at`, `allocations.departure_confirmed_at`, `resident_internet_accounts.revocation_requested_at`, and `system_settings.allocation_notice_days` default 14. None of these delete users, staff, payments, bookings, receipts, refunds, or credit notes.

Compatibility:

| Rollback | What still works |
|---|---|
| New schema, previous Worker | A Worker from before `0029` does not select the new settings columns, so the extra columns are unused. Refund inserts that omit `exceptional` use default 0 and stay fee-protected. The cron is absent, so expiry does not run. |
| New Worker, schema still at 0022 | Settings, activity, applications, enquiries, refunds, and the cron fail because `0023`–`0031` are missing. Apply the pending migrations before deploying this Worker. |
| New admin or resident frontend, previous Worker | Application availability, exceptional refund, allocation notice, and confirm-departure return 404. Deploy the Worker before the frontends. |
| Previous frontends, new Worker | Existing screens ignore the new fields. Apply Now appears only after the coming-soon site is published. |

Rolling the Worker back without restoring the database leaves the stricter refund trigger in place. Rolling the database back without rolling the Worker back makes the new routes fail. Restore both together.

## 12. Known limitations

1. Apply Now, the exceptional refund, and allocation expiry are on the open stack. They are not on staging until the deployment above is authorized.
2. A passed end date does not free the bed. Confirm departure, or the existing End allocation action, is what sets the row to `ended`.
3. Internet revocation stays `pending` until the connector confirms it. This cron does not call the connector and does not report success.
4. Occupied beds count every `active` allocation, including future-dated and date-expired rows. Active Residents counts people whose stay covers today.
5. A past resident who still has a completed booking is `past_resident` in the database and `approved_applicant` in `GET /resident/me/portal-access`.
6. Reception has `payment:read` and `payment:write`. The sidebar does not show Payments to reception. That permission is unchanged.
7. The notice period defaults to 14 days and is editable by Super Admin at Settings. `0` means a notice opens only on the end date.
8. Screenshot capture is a local script, not an npm dependency.

## 13. Dependency and package audit

Checked after the lockfile updates on this branch. `npm audit` and `npm audit --omit=dev` are clean in the Worker, admin, and resident packages.

| Advisory | Severity | Affected | Where it was | Runtime | Action |
|---|---|---|---|---|---|
| GHSA-2rq8-3rm6-2w8f React Router unbounded route-manifest path expansion during SSR | High | `react-router` `>=7.0.0 <7.18.5` | Admin and resident, through `react-router-dom` | Shipped in the browser bundle. These apps are Vite SPAs and do not run the SSR document path. | `react-router-dom` is now `7.18.7`, which depends on a patched `react-router`. |
| GHSA-qhgm-jj2j-75wj React Router prototype pollution via the vendored turbo-stream deserializer | High | `react-router` `>=7.0.0 <7.18.5` | Same packages | Shipped in the browser bundle. | Closed by the same `7.18.7` bump. |
| GHSA-mjj8-rxh9-q8f5 React Router XSS in meta-refresh HTML attributes | Moderate | `react-router` `>=7.11.0 <7.18.4` | Same packages | Shipped in the browser bundle. | Closed by the same `7.18.7` bump. |
| GHSA-37g9-w4hg-h9qr `ws` memory exhaustion from unbounded automatic pong responses | High | `ws` `8.0.0`–`8.22.2`. Patched in `8.23.0`. | Admin and resident through `jsdom`. Worker through `wrangler` / `miniflare`. | Not in the deployed Worker isolate and not in the Pages bundles. It runs in Vitest and in local Wrangler. | Each package.json overrides `ws` to `8.23.1`. Wrangler was not downgraded. |

## 14. Checks on this branch

| Check | Result |
|---|---|
| Worker `vitest run` | 601 passed, 50 files. |
| `tsc --noEmit` | Passed in the Worker, admin, and resident packages. |
| `vite build` with `VITE_API_BASE_URL=https://api.example.com` | Passed for admin and resident. Not a deploy. |
| `npm audit` and `npm audit --omit=dev` | 0 in the Worker, admin, and resident packages. |
| Admin `vitest run` | 275 passed, 34 files, including `react-router-dom` 7.18.7. |
| Resident `vitest run` | 194 passed, 25 files, including `react-router-dom` 7.18.7. |
| D12 | `tests/phase7-exceptional-refund.test.ts` passed. |
| D13 | `tests/phase7-allocation-expiry.test.ts` passed. A second cron pass does not duplicate the revocation. Confirm departure ends the row and completes the task. |
| Recovery | `tests/phase7-recovery.test.ts` passed. |
