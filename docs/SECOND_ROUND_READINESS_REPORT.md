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
| AUX-23 public Apply Now | Outstanding | Coming-soon page is unchanged. Owner decision still pending. |
| AUX-31 exception | Protection is in place. An audited way to refund the protected fee was not added. | Recorded under D1. Not built. |
| §16 capture tool as an npm script | Outstanding | Screenshots for this round were taken with a local script. Puppeteer is not a project dependency. |

Phase 6 did not mark an ID complete because a shared component exists. The only product change in this pull request is the student requirements checklist, which now names the Ghana Card that submit already required.

## 2. Pull requests

| PR | Branch | Stack | Merge status |
|---|---|---|---|
| #35 | `cursor/phase-3a-admin-modules-9f92` | Base is `main` | Open. Not merged. |
| #36 | `cursor/phase-3b-public-enquiries-9f92` | On #35 | Open. Not merged. |
| #38 | `cursor/phase-4-resident-lifecycle-9f92` | On #36 | Open. Not merged. |
| #39 | `cursor/phase-5-resident-services-9f92` | On #38 | Open. Not merged. |
| This Phase 6 PR | `cursor/phase-6-integration-validation-2069` | On #39 | Open. Not merged. |

#34 is the only programme PR already on `main`. Do not merge these five from this work.

## 3. Migration inventory

Local files only. `0026` does not exist. The fee is read from `bookings.maintenance_fee_minor`.

| File | On `main` | On this stack | Remote |
|---|---|---|---|
| 0001–0022 | Yes | Yes | Not touched from this programme |
| `0023_staff_tasks.sql` | Yes, PR #34 | Yes | Not applied from this programme |
| `0024_application_lifecycle.sql` | No | Yes | Not applied |
| `0025_room_type_catalog.sql` | No | Yes | Not applied. No seed rows. |
| `0027_accommodation_enquiries.sql` | No | Yes | Not applied |
| `0028_stage_announcements_and_refund_fee.sql` | No | Yes | Not applied |

Filename order applies 0024, then 0025, then 0027, then 0028. There is no 0026 to skip other than its absence.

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

Do this only after the owner accepts the open decisions in section 12. This report does not perform it.

1. Export the staging D1 database before any migration. Keep that export until the new Worker has been checked.
2. Merge the stack from the bottom: #35, then #36, then #38, then #39, then this pull request. Do not merge out of order.
3. Apply staging D1 migrations in filename order, and only the ones not already applied: `0023` if staging does not have it yet, then `0024`, `0025`, `0027`, `0028`. There is no `0026`.
4. Deploy the Worker, then the admin Pages project, then the resident Pages project. Do not point them at production.
5. Load `cloudflare/seeds/lifecycle-synthetic.sql` only into the staging database, and only with an explicit local-or-staging decision. Do not load it into production. Do not run `install.sh`, `upgrade.sh`, or `d1 migrations list --remote` from this programme.
6. Sign in as `syn.manager` and as the current-resident fixture. Confirm one activity task, one protected-fee refund refusal, and that a future allocation cannot open maintenance.

## 11. Migration safety and recovery

Take a D1 export before 0024. 0024 rebuilds `applications`. 0025 adds an empty catalog and one nullable column. 0027 adds `accommodation_enquiries`. 0028 rebuilds the announcement audience check and adds `refunds_protect_maintenance_fee`. None of them delete payments, bookings, receipts, refunds, or credit notes.

If a migration fails, stop. Do not continue to the next file. Restore the export taken in step 1 of section 10, then deploy the previous Worker build. Do not hand-edit a half-applied table. 0028’s trigger will reject a new refund that spends the protected fee. Refund rows that already exist are not rewritten.

Rolling back the code without rolling back 0028 leaves the trigger in place, which is the stricter rule. Rolling back 0028 without rolling back the code lets the service and the database disagree. Restore both together.

## 12. Known limitations and unresolved decisions

1. Public Apply Now on the coming-soon site is still out. The owner has not chosen that entry.
2. There is no audited way to refund the protected maintenance fee. D1 allows a separate exception. This stack does not invent the approver or the route.
3. An allocation whose end date has passed stays `active` until staff end it. The person becomes `past_resident` and loses room, maintenance, and internet. The bed stays occupied in the active-allocation count until staff end the row.
4. Occupied beds count every `active` allocation, including future-dated and date-expired rows. Active Residents counts people whose stay covers today. Those two numbers are meant to differ.
5. A past resident who still has a completed booking is `past_resident` in the database and `approved_applicant` in `GET /resident/me/portal-access`. Booking and payment modules stay available. A cancelled booking does not, although `GET /resident/me/payments` still returns that resident’s rows.
6. Reception has `payment:read` and `payment:write` in the existing permission list. The sidebar does not show Payments to reception. This pull request does not change that permission.
7. The requirements checklist and submit both require a Ghana Card for students. That was already the submit rule. The API checklist omitted it until this pull request.
8. Screenshot capture is a local script, not an npm dependency, and the pages were filled from a fixture API. It does not replace the Worker integration test.
