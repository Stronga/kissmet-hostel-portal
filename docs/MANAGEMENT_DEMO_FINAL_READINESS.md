# Management demonstration — final staging readiness

## Closed SMS window — historical activation evidence

**Presentation complete. SMS restored to mock at 08:48:57 UTC on 6 December.** Current Worker `03cd8750-9cc7-4411-b51c-b03c738d4f27`; code unchanged, live sending disabled. Zero OTP requests observed in the renewed window; no new delivery success claimed. All 13 checked business/configuration-ledger tables preserved. See [post-demonstration closeout, prioritized backlog and production gates](POST_DEMONSTRATION_BACKLOG.md). All activation instructions below are historical and do not authorize another window.

The owner accepted working portal delivery and deferred the separate temporary helper failure. The renewed portal-only window supersedes historical mock-only statements below while active. Worker `def82f3f-6f8f-41f2-bf2a-ba6151562d03` retains accepted PR55 code. KISSMET sender, one privately confirmed consenting phone, five additional operator-controlled messages, no preliminary sends. Deadline: **7 December 2026 08:41:10 UTC (04:41:10 UTC−4)**. All 12 checked demonstration tables remain unchanged after activation. Existing Arkesel key preserved without reading/replacing it; no production changes.

Recipient and expiry restrictions are enforced in the Worker. Five messages is an operator-controlled allowance, not a durable server quota. The local deadline/completion controller is armed to restore mock using the current PR55 bundle. Expiry blocks sending even if the controller is unavailable; actual mock restoration still requires verification. No automatic retries or background notification SMS are authorized.

1. Open the restricted Resident portal with the existing approved Access session. Register using only the privately confirmed phone and synthetic details. Request one OTP (message 1), read the newest handset code privately and complete verification. Do not create an accommodation application or alter the completed demo records.
2. Sign out of the Resident application. Log in with that same phone, requesting one OTP (message 2). Enter the handset code privately and confirm the correct test dashboard.
3. Reserve the remaining three messages for explicit operator actions. Each resend consumes another message. Record requests/outcomes without secrets. Stop on uncertain delivery or safety failure; no automatic retries.
4. Restore mock immediately after the presentation, at five messages, at expiry or on material safety failure, whichever occurs first. Tell the operator when the presentation is finished.

The private recipient form's original AssertionError stop remains preserved. A new secret-update version appeared during submission; source and resource metadata matched the prior version. The single-recipient PUT follows a zero-existing-Resident check. No repeat secret write was performed. The exact failed assertion was not instrumented and remains unproven.

Verified 5 December 2026 (UTC−4), with machine evidence timestamps retained in UTC. This report supersedes earlier demo safety-hold states for the completed scopes below; it does not erase their evidence or authorize production.

**GO for a controlled, authenticated walkthrough of the completed synthetic accommodation journey. Live SMS, unrestricted remote-reviewer onboarding and physical internet hardware remain outside that readiness verdict.** SMS is mock; maintenance is safely reopened (generation 12). No production changes were made.

## Exact release and verification

- Owner-approved PR [55](https://github.com/Stronga/kissmet-hostel-portal/pull/55), reviewed head `6df9f440751f73694edd0edd848dec96c5ed646c`, merged with a merge commit at `56fcadea7011d77b3154686639381d450c8ef79a`. Merge tree equals the reviewed tree.
- [Main push CI](https://github.com/Stronga/kissmet-hostel-portal/actions/runs/47598997998): all four jobs PASS. Local backend 670/670 tests across 57 files; focused safeguards 24/24; typecheck and Worker build PASS.
- Deployed staging Worker version `ca303fc3-fac4-4b7b-b0cf-6216b73afa81`. Fresh frozen backup SHA-256 `a492c0f6f5af1e3245c3997bf160fab4341065da105675e986baaccecc0f3127`; isolated restoration, relationships and integrity PASS. All 56 tables unchanged across deployment. No migrations ran.
- Exact-origin credentialed CORS and anonymous custom/root portal protection: nine candidate smoke checks PASS. Access applications, DNS, API Bypass, exact origins, secret names and scheduled-job configuration preserved. Pages-managed Access remains disabled.
- Current candidate authenticated Super Admin and demo Resident workflows PASS. Earlier 13/13 Reception/Resident GET authorization results retain their original source pin and are not falsely relabelled as a fresh PR55 matrix. Completed negative Access authentication remains **UNVERIFIED**, accepted by the owner for staging only.
- [Sanitized final reconciliation](review-evidence/cycle2a/management-demo-final-verification.json) records current financial, occupancy, notification and preservation evidence. Private exports and credentials are excluded from Git.

## Completed synthetic chain

| Record | Reference / exact mapping | Final state |
|---|---|---|
| Public enquiry | KSM-ENQ-0001 | Existing anonymous demo enquiry preserved |
| Resident | KSM-RES-0004 / resident 4 | Resident; existing legitimate identity reused |
| Documents | Student document 4, Ghana document 5 | Both verified |
| Application | KSM-APP-0005 / application 5 | Approved |
| Agreement | KSM-BKG-0003 / booking 3 | Confirmed; GHS 1,000.00 + GHS 0.00 maintenance |
| Simulated cash payment | KSM-PAY-0002 / payment 2 | Verified GHS 1,000.00; no real funds |
| Receipt | KSM-RCP-0002 / receipt 2 | Issued; Resident view and printable HTML download PASS |
| Allocation | allocation 1 | Active: bed 10 / DEMO-B1, room 5 / DEMO-R1, booking 3, resident 4 |

The completed payment, receipt and booking confirmation were not repeated. No older backup was restored remotely. Only the explicitly authorized bed allocation was created after PR55 deployment. The Resident dashboard, Booking and My Room show the correct confirmed booking and active demo assignment. All eight contextual notifications (two documents, application, agreement, payment, receipt, booking and room) opened their correct records. Their read-state writes were expected; durable notification events remain unique.

The downloaded receipt is branded printable HTML with A4/print CSS, correct Resident, amount, payment/booking references and issued/verified dates. Native PDF generation remains a future enhancement. Actual current-candidate screenshots of the Resident receipt, My Room and management dashboard were captured in the review chat.

The [actual downloaded synthetic receipt](review-evidence/cycle2a/demo-receipt-KSM-RCP-0002.html) is retained as a standalone artifact. It represents simulated staging funds only.

## Financial and occupancy reconciliation

| Measure | Demo chain | All staging periods |
|---|---:|---:|
| Obligation | GHS 1,000.00 | GHS 3,010.00 |
| Verified payment | GHS 1,000.00 | GHS 2,000.00 |
| Outstanding | GHS 0.00 | GHS 1,010.00 |
| Active allocated beds | 1 synthetic bed | 1 of 10 (10%); 9 open |

The existing GHS 1,010.00 balance belongs to preserved prior staging records. It is not a shortfall in the new demo chain. Dashboard totals reconcile with stored records. Financial rows, documents, rooms/beds, staff/roles, migration ledger and protected existing Residents/applications remain unchanged. In particular, cancelled application 1, Draft applications 3/4, Resident 0002 and its bookings/payment/receipt history are preserved. Integrity is OK with zero foreign-key violations. Expected post-backup changes are allocation 1, demo Resident status promotion, two audit records, the single assignment event/notification, notification read metadata, corresponding task state and the approved maintenance-control transition.

## Walkthrough sequence and URLs

1. Open the anonymous [public staging website](https://staging.kissmetgroup.org/). Show Enquiry and Apply Now destinations; use existing enquiry KSM-ENQ-0001 in Admin rather than creating another enquiry.
2. Open the restricted [Resident portal](https://staging-portal.kissmetgroup.org/). Use the existing synthetic Resident and normal supported staging OTP lookup while SMS is mock. Account identifiers and private sign-in handling are in the owner's local handover, not this report.
3. Show Home: approved application, confirmed agreement, GHS 0.00 demo balance and assigned room.
4. Show Documents and application KSM-APP-0005. Explain uploaded → verified → approved using the existing timeline; do not replay decisions.
5. In [Admin](https://staging-admin.kissmetgroup.org/), inspect application 5 and booking 3. The tested direct [Admin Pages root](https://kissmet-admin-staging.pages.dev/) is also restricted.
6. Show the agreement's lease/rate snapshot and full-payment requirement. Payment and bed allocation remain separate explicit stages.
7. Inspect the existing simulated payment and receipt. In Resident Payments, View receipt → Download printable receipt. No real transfer, new payment or repeat verification.
8. Show My Room and allocation 1: DEMO-R1 / DEMO-B1. Do not transfer/end/reallocate it during the walkthrough.
9. Open the eight existing notifications; each context action reaches its correct record. All were read during verification, so the unread badge is now zero; the notifications remain visible.
10. Finish at Admin Dashboard, All periods: financial totals and 10% occupancy above. Use the preserved Reception authorization evidence for permission boundaries, not a Super Admin session as proof of lower-privilege denial.

Keep authentication secrets private. Do not create more accounts, reset credentials, change Access policies or share owner sessions merely to enable a remote walkthrough.

## Remaining findings and separate work

The owner accepted the controlled staging demonstration milestone and prioritized the [immediate Arkesel 403 investigation and renewed activation proposal](ARKESEL_403_INVESTIGATION.md). The owner subsequently deferred the temporary helper failure, accepted actual portal delivery and authorized a renewed window. That window is now closed with mock restoration verified; no further sends are authorized.

- **SMS:** earlier owner handset registration/login tests succeeded. Two later direct reviewer tests did not establish delivery; the second returned HTTP403. Both attempts remain preserved, with no automatic retries or additional messages. Mock restoration was independently verified. A read-only unauthenticated provider balance probe returned HTTP401 JSON; that does not identify the cause of the sending-key HTTP403. Provider sending permissions, gateway/sender status and any key restrictions require private Arkesel account inspection. Do not claim bad phone, wrong key, insufficient balance or carrier failure without evidence. No further message is authorized by this report.
- **Hardware:** internet connector is Not configured; physical Pi/MikroTik enforcement is NOT VERIFIED. Resident internet entitlement remains unactivated. No hardware operation or integration activation occurred.
- **Usability, recorded without scope expansion:** application readiness needed detail-panel reopen after Start Review; inline PDF preview was blocked in IAB while secure download matched its source exactly; Payments displays misleading “Booking required” after full payment/draft reservation; room-independent agreements display legacy “Room #unknown”/“Not available” price-room labels; allocation date-only values display timezone offsets; My Room shows a generic “Any occupancy” room-type label. Correct record relationships/pricing were verified independently. These findings were not bundled into PR55.
- The first proposed reviewer phone remained ambiguous/invalid and was never added. Reviewer Access emails were not supplied; the sole existing approved Access identity remains unchanged.
- STR2-001–009 remain reserved. Production needs its own release, backup, restoration, migration-path and security approvals.
