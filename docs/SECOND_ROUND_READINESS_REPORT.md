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
2. Merge from the bottom: #35, #36, #38, #39, #40, #41, #42, #43, #44, then the resident visual restoration pull request.
3. Apply only the pending files, in filename order: `0023_staff_tasks.sql`, `0024_application_lifecycle.sql`, `0025_room_type_catalog.sql`, `0027_accommodation_enquiries.sql`, `0028_stage_announcements_and_refund_fee.sql`, `0029_application_availability.sql`, `0030_exceptional_maintenance_fee_refund.sql`, `0031_allocation_expiry.sql`. There is no `0026`. `0025` creates an empty `room_types` catalog and a nullable `applications.preferred_room_type_id`. `0029` depends on `system_settings`. `0030` depends on `refunds` and replaces the `0028` fee trigger. `0031` depends on `allocations`, `resident_internet_accounts`, and `system_settings`.
4. Deploy the Worker with `wrangler deploy --env staging`. The staging cron is `[env.staging.triggers] crons = ["15 0 * * *"]`. Named environments do not inherit the top-level triggers block. 00:15 UTC is 00:15 in Africa/Accra. The cron sets `expired_at`, reconciles resident status, opens a departure task, and sets internet `sync_status` to `pending`. It does not call MikroTik, the Pi, or the connector, and it does not mark the account suspended. Staging vars do not set `MIKROTIK_CONNECTOR_URL`.
5. Deploy the admin Pages project, then the resident Pages project, both to their staging projects. Staging portal is `https://staging-portal.kissmetgroup.org` and staging API is `https://staging-api.kissmetgroup.org`. Production stays `https://portal.kissmetgroup.org` and `https://api.kissmetgroup.org`.
6. Publish the coming-soon site only to the staging host. `www/portal-links.js` sends a host containing `staging` to the staging portal, and the production hostnames to the production portal. Any other host, including local preview, uses `http://localhost:5174`. Apply Now goes to `/register`. Make an Enquiry stays `/enquire`.
7. Leave every existing staging account and record in place. To exercise the room-type control, either add one type in Admin Setup, or use the insert-only fixture below. Do not load the lifecycle seed.
8. Smoke-test the items in section 16.

### Room-type catalog

Admin path, after the admin Pages deploy: sign in as a staff user with `admin:write`, open Setup, choose Room Types, and add a type. The code is uppercased and must match `A-Z`, digits, and hyphens, 2 to 32 characters. The name is 2 to 80 characters. A description is optional. The row is created `active`. Active types appear on a draft or corrections-required application as Preferred room type. An empty catalog does not block submit. Set a type inactive when it should disappear from new choices. Do not enter a live Kissmet price or capacity here.

Insert-only alternative: `node scripts/staging-room-type-fixture.mjs --dry-run` prints one `INSERT` for id `9001`, code `SYN-SHARED`. `--check` applies that insert to an in-memory database and proves a second insert aborts. The script refuses `--remote`, staging, and production, and it contains no `UPDATE` or `DELETE`. Before any later authorized apply, query `room_types` for id `9001` or code `SYN-SHARED` and stop if either exists. A primary-key or unique-code failure aborts the insert.

### Partial deploy

Stop at the first failure. Do not start the next surface.

| What succeeded | What failed | Recovery |
|---|---|---|
| One or more pending migrations | Worker deploy | Restore the section 10 export. That returns `d1_migrations` to ids 1–22 and restores the existing accounts. Leave the Worker that is already on staging. Retry the migration list and the Worker together. |
| Migrations and Worker | Admin Pages | Leave the new Worker and the new schema. Retry the admin Pages project. The previous admin build does not call confirm-departure, the exceptional-refund flag, or the allocation-notice setting. |
| Migrations, Worker, and admin | Resident Pages | Retry the resident Pages project. Existing resident screens on the previous build still call the routes they already knew. New application rules are enforced by the Worker. |
| Both portals | Public website | Retry the staging coming-soon publish only. Until it is published, Apply Now on the current public site does not change. |

Do not restore the database without also putting the previous Worker back. Do not leave the new Worker on a database that was restored to `0022`.

## 16. Final verification on the restoration branch

1. Open stack, bottom to top: #35, #36, #38, #39, #40, #41, #42, #43, #44, then the resident visual restoration. `origin/main` is still `810e389e`. Nothing has merged.
2. Staging has applied `0001`–`0022` only. Pending is `0023`, `0024`, `0025`, `0027`, `0028`, `0029`, `0030`, `0031`. There is no `0026`.
3. Worker tests 602 passed, 51 files. Admin 275 passed, 34 files. Resident 194 passed, 25 files. `tsc --noEmit` passed in all three. Both production builds passed. `npm audit` and `npm audit --omit=dev` are clean in all three.
4. The restoration puts the resident layout, Poppins, logo images, local buttons, and the pre-Phase-1 palette back. It does not remove the later behaviour. See the feature list below.
5. Staging cron is `[env.staging.triggers]`, `15 0 * * *`. The top-level triggers block does not apply to that environment.
6. Expiry sets `resident_internet_accounts.sync_status` to `pending` and `revocation_requested_at`. The account status stays `active`. The connector is not called, so the revocation stays pending until a connector acknowledgement uses the existing sync path.
7. Staging has `SMS_PROVIDER = "mock"` and no `MIKROTIK_CONNECTOR_URL`. The expiry service does not import the connector client. This work did not contact the Pi or MikroTik.
8. Expiry leaves `allocations.status` as `active`, so the one-active-bed index still holds the bed. `POST /admin/allocations/:id/confirm-departure` is what sets `ended` and `departure_confirmed_at`. The allocation page shows Confirm departure only after the end date. `tests/phase7-allocation-expiry.test.ts` covers the second cron pass, the pending internet row, and the bed staying assigned until confirmation.
9. `www/portal-links.js` sends a hostname containing `staging` to `https://staging-portal.kissmetgroup.org/register` and the enquiry link to `/enquire`. `kissmetgroup.org` and `www.kissmetgroup.org` use `https://portal.kissmetgroup.org`. Any other host uses `http://127.0.0.1:5174`. The same script reads `GET /public/application-availability` from the matching API. Closed and upcoming periods are stored on `system_settings` and enforced by `createApplication`.
10. Deploy order is the export, the pending migrations, the staging Worker, admin Pages, resident Pages, then the staging coming-soon site. Recovery is section 11 and the partial-deploy table above.
11. After a complete staging deploy, smoke-test an existing account sign-in, public application availability, the staging Apply Now URL, a closed period against a new application, an ordinary refund stopping at the fee, and a date-expired allocation remaining active until Confirm departure. If a later step failed, use the partial-deploy table instead of continuing.
12. Both docs include this restoration.

| Feature kept | Where it is in the restored resident UI | Test |
|---|---|---|
| Stage navigation | Sidebar and mobile nav keep an item when `GET /resident/me/portal-access` allows that module | `cloudflare/tests/phase6-lifecycle-integration.test.ts` |
| Next action | Home, Next Action card | `resident-frontend/src/pages/Home/HomePage.test.tsx` |
| Draft and submitted application | Application card, Start application, Submit application | `ApplicationPage.test.tsx`, `phase4-application-lifecycle.test.ts` |
| Corrections and resubmit | Required corrections text and Resubmit application | `phase4-application-lifecycle.test.ts`, Phase 6 integration |
| Withdraw and a new application | Withdraw application. A withdrawn row stays in Application history | `phase4-application-lifecycle.test.ts` |
| Room-type choice | Preferred room type on a draft or corrections application | `phase4-application-lifecycle.test.ts` |
| Booking and payment | Booking and Payments pages, including the protected-fee note | Booking and Payments page tests, Phase 6 integration |
| Resident status changes | Home status and the shell status pill. The server decides the status | `phase5-stay-and-refund` coverage in the Worker suite, Phase 6 integration |
| Service eligibility | Internet card and Need Help render only when those modules are allowed | Phase 6 integration |
| History | Application history, booking history, and ended allocations on My Room | Application, Booking, and Room page tests |
| Gender on the profile | Profile, Edit profile, Accommodation gender select | `cloudflare/tests/resident-gender-correction.test.ts` covers eligibility. The profile page test still passes and does not assert this select. |
| Availability message | Application page when `canStart` is false. Enquiries stay available | `phase7-application-availability.test.ts` |
| Ghana Card checklist | Readiness checklist | Phase 6 integration |
| Stage announcements | Announcements page. The server chooses the audience | Announcements page test, Phase 6 integration |
| Public enquiry | Enquiry page, using the pre-Phase-1 login logo, illustration, card, and button | `EnquiryPage.test.tsx` |

Screens that cannot be a pixel match of `557b7d48^`:

- Application, once a draft or corrections request exists, adds the room-type select, resubmit, withdraw, availability text, and the Ghana Card checklist. Those controls use the pre-Phase-1 card, button, and field styles.
- Profile adds the accommodation gender select under Edit profile.
- Enquiry did not exist before Phase 1. It reuses the login composition.
- Navigation drops a module the server marks unavailable. With every module allowed, the nav matches the earlier shell.

The admin portal still uses the Phase 1 design system. This change does not edit it. Resident and admin can use different compositions. Both keep the Kissmet logo artwork.

Before and after screenshots, from `557b7d48^` and this branch, are under `/opt/cursor/artifacts/phase7e/`: `before-login-1440.png`, `before-login-390.png`, `before-home-1440.png`, `before-home-390.png`, `before-application-1440.png`, `before-application-390.png`, `before-profile-1440.png`, `before-profile-390.png`, and the matching `after-*` files.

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

## Second-round staging deployment record (2 Dec 2026 UTC, owner authorization t192u)

Staging only. Nothing in production was deployed, migrated, or read.

### Merge

The repository has no GitHub Actions workflows and no required status checks, so no CI check runs exist on any PR. The equivalent gates were run on the #45 head (`abde53f`) and again on a fresh clone of the merged main (`9a2da4b`): Worker 602 passed, admin 275 passed, resident 194 passed, all typechecks passed, both `build:staging` builds passed, and `npm audit` plus `npm audit --omit=dev` reported 0 vulnerabilities in all three packages. The stack was linear on `810e389`. #45 changes styling only in the resident app and adds the staging cron and the unused room-type fixture script; the resident test count is unchanged at 194.

PRs were squash-merged bottom-up with GitHub's stacked merge API. After each merge, the tree of `main` was compared with the tree of the reviewed PR head and matched every time.

| PR | Merge commit |
| --- | --- |
| #35 | `ddc0033a1d2a042b2110fed03e6fdfb5789ef342` |
| #36 | `22f4f7a10022b72182c5c1b6d82d0808fe4ff6cf` |
| #38 | `4f37dcf20b11b2455a442d59acd81463bc9c0989` |
| #39 | `d53642ac52a45d19a5e3d90db59f18fbb3a1cfed` |
| #40 | `3751fdac915d4f2de97941ae29b145ef78cfa706` |
| #41 | `b3fc153d4ce5364f1a7749d1373a7da40d5d0f83` |
| #42 | `acc419b75a1585b70cdf863040e8b0b3bf6b9b32` |
| #43 | `4237c48727ef41e17a172275670790e80d8444fe` |
| #44 | `da1afa1c4c974d581907a46b662752f8bd2790a0` |
| #45 | `9a2da4b980f6dbd857125f13dd3b5f42b478357f` (deployed main) |

### Before migration

- Target confirmed as `kissmet-hostel-staging` `958f10b6-a7a6-4943-8c20-afe9b97e6388`. Production `b8eeb20d-…` was not used.
- Previously deployed: Worker version `a928fdc3-d1f3-4ac0-a8c4-2f10f982a3a2` (23 Nov); admin Pages `e0c8d93f-d3ec-4336-ba56-27185f51c97d` and portal Pages `b3bfd3d1-c500-40f0-bbd4-30bd5157f89b` (both source `7e3acf6`).
- Write window: the app has no maintenance or read-only mode. Admin and portal hosts are behind Cloudflare Access for the owner only, and the old staging Worker had no cron. Row counts were taken before the export and again just before migrating, and were identical, so no writes happened in the window.
- Backup: `wrangler d1 export --remote` to `/workspace/backups/kissmet-hostel-staging-pre-second-round-20261201-192728.sql` on the operator box (92,097 bytes, sha256 `61982ae4…37c6`). A restore-ordered copy sits beside it (`.restore-ordered.sql`).
- Recovery verified: the raw export does not import into D1 as-is, because a row insert reaches a table with a foreign key to `bookings` before `bookings` is created. The restore-ordered copy puts every CREATE TABLE before the inserts. It imported into a fresh local D1 with no errors. All 46 tables, all row counts, 116 indexes and 8 triggers match staging, and the content hashes of 11 core tables match. **Use the `.restore-ordered.sql` file for any restore.**
- The pending migrations were rehearsed against the restored copy before the remote apply.

### Migrations applied to staging

`0023`, `0024`, `0025`, `0027`, `0028`, `0029`, `0030`, `0031` all applied (`d1_migrations` 22 → 30). There is no `0026`. `PRAGMA foreign_key_check` is clean. Row counts of all 45 pre-existing tables are unchanged.

**Defect found and repaired:** `0024_application_lifecycle.sql` rebuilds `applications` with `DROP TABLE`. D1 runs migrations inside a transaction, so `PRAGMA foreign_keys = OFF` has no effect, and the drop fired `ON DELETE SET NULL` on `bookings.application_id`. On staging this cleared one value (booking `KSM-BKG-0001`, application 2). It was restored from the verified backup with a single guarded update. `bookings` now matches the backup exactly, and every other pre-existing table matches the backup on its original columns. **0024 must be fixed before any production run.** For example, save `bookings.id → application_id` (and the same for any other `applications` FK) into a temp table before the drop and restore it after the rename, or rebuild without dropping the parent.

### Deployments

| Component | Result |
| --- | --- |
| Worker `kissmet-hostel-api-staging` | version `c316834b-b1f6-4483-a62e-7714ea403806`, route `staging-api.kissmetgroup.org/*`, cron `15 0 * * *`, `SMS_PROVIDER=mock`, no `MIKROTIK_CONNECTOR_URL`, only secret `STAGING_OTP_TEST_KEY`; `/health` 200 `environment: staging` |
| Admin Pages `kissmet-admin-staging` | deployment `47de7baa-7d9b-4491-b856-29d4c467fb70` (branch `main`, source `9a2da4b`), bundle points only at `staging-api` |
| Resident Pages `kissmet-portal-staging` | deployment `400f55ed-8380-433a-855c-aa85683f3b13` (branch `main`, source `9a2da4b`), bundle points only at `staging-api` |
| Public coming-soon site | **Not deployed.** There is no staging Pages project for `www/`. `kissmet-www` serves the production `kissmetgroup.org` and was not touched. To test Apply Now on staging, a separate staging project (e.g. `kissmet-www-staging` on `staging.kissmetgroup.org`, which is already in the Worker's allowed origins, behind Access) needs to be created and approved. |

Cloudflare Access was not changed. Admin and portal custom domains still redirect to the Access login. The API keeps its bypass policy.

### Smoke tests

| Check | Result |
| --- | --- |
| Worker health, staging env | Pass |
| Existing records intact | Pass (counts and content compared against the backup) |
| Existing resident sign-in (KSM-RES-0002, OTP via mock SMS + staging lookup) | Pass. `/auth/me`, `/resident/me`, applications, bookings, and payments all return 200 |
| Existing application still accessible | Pass. Application 2 `approved` is readable |
| Service eligibility boundary | Pass. No current allocation, so room, maintenance, and internet modules are false |
| Closed period blocks new applications | Pass. With the setting closed, a new SYN-SMOKE applicant got 400 on `POST /resident/me/applications` and the public endpoint showed `canStart: false`. The setting was restored to `open` |
| Existing staff sign-in | **Needs owner.** The box's temporary `staging.admin` password is no longer valid (it was rotated after first login). Two failed attempts were logged; there were no further retries |
| Admin dashboard, Activity Centre, Room Types setup | Needs an admin browser session |
| Ordinary refund vs protected fee; exceptional refund needs a second approver | Needs an admin session. Schema is present on staging (`refunds_protect_maintenance_fee` trigger, `refunds.exceptional/approved_by_staff_id/approved_at`), and the integration tests pass |
| Expired allocations / beds held / revocation pending | Cron scheduled for 00:15 UTC daily. Staging has 0 allocations, so the first run has nothing to expire. Columns `allocations.expired_at/departure_confirmed_at`, `resident_internet_accounts.revocation_requested_at` are present. A live check needs an admin-created SYN-SMOKE allocation |
| Public Apply Now → staging portal | Blocked: no staging www target (see above). `www/portal-links.js` maps any `*staging*` host to `staging-portal.kissmetgroup.org` |
| Resident visual restoration, desktop and mobile | Pass (screenshots) |

Isolated record created: SYN-SMOKE applicant resident (student id `SYN-SMOKE-0001`, phone `0209900901`, email `syn-smoke-applicant@staging.kissmet.test`), with sessions and OTP rows. It has no application. The SYN-SHARED fixture and the synthetic seed were not run.

### Finding

The `*.pages.dev` hostnames of `kissmet-admin-staging` and `kissmet-portal-staging` return 200 without Access. Only the custom domains are protected. The bundles cannot call the API from those origins because of CORS, but the static app is public. Adding the `pages.dev` hostnames to the Access apps would close this. It was not changed.
