# Correction Cycle 2A migration strategy

> CURRENT HANDOVER: Access root and wildcard applications already exist. **Do not enable Pages-managed Access, recreate applications, or execute historical deletion/rollback examples.** Earlier setup proposals below are historical. See [current reconciliation, evidence and release gates](CYCLE_2A_HANDOVER_RECONCILIATION.md). No Access modifications are authorized.

This branch repairs 0024 for databases that have not applied it. It does not replay
0024 on staging, change its migration ledger, reset data, or guess missing links.
Staging already applied the original migration and its booking link was repaired
from a verified backup, as recorded in SECOND_ROUND_READINESS_REPORT.md.

The repair preserves both bookings.application_id and documents.application_id
inside D1's transaction, with foreign keys enabled. Rehearse against a verified,
restored export before any authorized production migration. Compare all existing
rows and foreign_key_check. Any already-lost relationship needs evidence from a
verified backup and a separate, guarded, audited repair. Never infer an owner.

The deployment gate remains closed pending owner review. No migration or deploy
is authorized by this document. Freeze app writes and cron before the backup,
verify the freeze and backup, migrate, deploy Worker then portals, smoke-test,
and reopen writes only after success. Abort on the first mismatch. Restore the
matching previous database and Worker together when rollback is required.

## Owner follow-up: existing fixtures and 0024 safety

See [verified fixture reuse, local corrected-0024 rehearsal and remaining owner decisions](CYCLE_2A_OWNER_REVIEW_FOLLOWUP.md). Staging already applied 0024 and must not replay it or alter the ledger/repair. Pending 0032 then 0033 requires fresh frozen rehearsal and approval. Future production requires its own fresh backup, isolated restoration, corrected pending-path rehearsal and all-value/relationship checks. G1–G7 remain unauthorized; PRs #47–#51 draft; STR2-001–009 reserved.
