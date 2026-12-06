# Management demo — rate-card allocation correction

> RESOLVED FOR APPROVED STAGING SCOPE: PR55 was subsequently approved, merged and deployed with fresh backup/restoration and preservation checks. Allocation 1 now links only resident 4/booking 3 to bed 10/room 5. See [final readiness and evidence](MANAGEMENT_DEMO_FINAL_READINESS.md). The safety stop and proposed-stage statements below remain historical evidence.

## Observed result and safety stop

The deployed document correction at `0563e47bde8503fa797f2fbe3ac8f0e2ec227f12` successfully completed Ghana document 5 verification, including its durable decision, notification and service audit. Student document 4's earlier false conflict and missing service audit remain a separate preserved incident. Application 5 (`KSM-APP-0005`) was approved through the supported Admin workflow.

The Resident submitted simulated cash payment 2 (`KSM-PAY-0002`) for booking 3 (`KSM-BKG-0003`). Admin verified GHS 1,000.00, issued receipt 2 (`KSM-RCP-0002`), and explicitly confirmed the booking. The agreement is GHS 1,000.00 accommodation plus GHS 0.00 maintenance, with verified payment GHS 1,000.00 and outstanding GHS 0.00. Notes clearly identify a staging simulation: no real funds were paid, received or transferred. Receipt issuance and the financial chain were visible in Admin; Resident receipt viewing/downloading remains to be tested.

Allocation then failed to offer the authorized demo bed. The confirmed rate-card agreement intentionally has no `priced_room_id`. The agreement availability service requires that legacy field; the UI falls back to legacy room-rate availability. Direct allocation validation also mistakes this agreement for an unpriced legacy booking and requires a matching `room_rates` entry.

No allocation was created and no workaround or direct business-record write was attempted. Staging was re-frozen: maintenance active 1, generation 11. SMS remains mock. Preserve all demo financial records and existing records; do not restore an older database backup.

## Narrow proposed change

For a room-unassigned agreement with a lease-period/rate-card snapshot and valid approved occupancy, availability can list physically available rooms of that approved capacity. Allocation applies the same capacity condition. Existing room status, bed status, gender eligibility, room capacity, dates and overlap checks remain. The booking's captured price and financial fields are never changed. Existing agreements with a fixed approved room retain their room restriction, and unpriced legacy bookings retain matching room-rate requirements. No migration, frontend redesign, configuration change, SMS activation or production operation is proposed.

The focused regression creates a room-independent agreement through the real rate-card service, verifies that no legacy room rates exist, rejects pending bookings and incompatible capacity/gender/dates, creates one eligible allocation, rejects overlap/duplication, and checks the complete booking row remains unchanged. A separate regression proves legacy bookings do not gain this behavior.

Local validation: **670/670 backend tests PASS across 57 files**, including **24/24 focused safeguards tests**; TypeScript typecheck and `git diff --check` PASS. The correction is local/proposed, not deployed.

## Remaining verification and known limitations

- Apply only the reviewed correction after explicit exact-head approval, successful merge-commit/main CI checks, a fresh frozen backup/restoration and preservation comparison.
- After controlled reopening, allocate only bed 10 (`DEMO-B1`) in room 5 (`DEMO-R1`) to demo booking 3/resident 4.
- Verify Resident receipt view/download, room display and contextual notification actions, then reconcile management totals and protected records.
- Approval readiness required closing/reopening the application detail after Start Review. Keep this usability finding recorded; no disabled control was bypassed.
- The in-app browser blocked inline PDF preview. Secure download succeeded and SHA-256 exactly matched the original watermarked synthetic document. Cross-browser preview classification remains unresolved.
- After recording a full pending payment, Resident Payments misleadingly displays “Booking required” although the current booking and pending payment remain visible. No second payment was attempted. Record this messaging defect separately.
- Two owner-controlled direct SMS tests were unsuccessful; the second returned HTTP 403. Delivery remains UNVERIFIED. No automatic retries occurred; the controlled live window returned to mock. Earlier successful handset registration/login remain separate evidence, not proof that these direct tests succeeded.

STR2-001–009 remain reserved. Overall end-to-end demonstration readiness is NO-GO while allocation and remaining live verification are incomplete.
