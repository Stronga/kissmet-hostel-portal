import type { AdminRepository } from "../repositories/admin.repository";
import { syncResidentStay } from "./resident-stay";
import { StaffTaskService } from "./staff-tasks.service";

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/** Africa/Accra is UTC year-round, so the hostel calendar date is the UTC date. ends_on is the last inclusive day. */
export function hostelToday(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Idempotent daily pass. Expired rows stay active until staff confirm departure,
 * so the bed is not offered again. Internet revocation is queued, not confirmed.
 */
export async function runAllocationExpiry(repo: AdminRepository, now = new Date()) {
  const today = hostelToday(now);
  const settings = await repo.first<{ allocation_notice_days?: number }>(
    "SELECT allocation_notice_days FROM system_settings WHERE id = 1"
  );
  const noticeDays = Number(settings?.allocation_notice_days ?? 14);
  const noticeUntil = addDays(today, noticeDays);
  const tasks = new StaffTaskService(repo);
  const actor = { id: null, staffId: null };

  const due = await repo.all<{ id: number; resident_id: number; ends_on: string; booking_id: number }>(
    `SELECT id, resident_id, ends_on, booking_id FROM allocations
     WHERE status = 'active' AND ends_on IS NOT NULL AND substr(ends_on, 1, 10) < ? AND expired_at IS NULL`,
    today
  );
  for (const row of due.results ?? []) {
    const marked = await repo.run(
      `UPDATE allocations SET expired_at = ${NOW}, updated_at = ${NOW} WHERE id = ? AND status = 'active' AND expired_at IS NULL`,
      row.id
    );
    // One allocation is targeted; D1 includes its trigger writes in this count.
    if (!(Number(marked.meta?.changes) > 0)) continue;
    await syncResidentStay(repo, Number(row.resident_id), actor);
    await queueInternetRevocation(repo, Number(row.resident_id));
    await tasks.upsert({
      dedupeKey: `allocation:${row.id}:expiry_notice`,
      category: "allocation",
      kind: "allocation_expiry_notice",
      subjectType: "allocation",
      subjectId: row.id,
      title: `Allocation ending ${row.ends_on} has passed`,
      detail: "The notice period has ended",
      priority: "normal",
      status: "completed",
      href: `/allocations?record=${row.id}`
    });
    await tasks.upsert({
      dedupeKey: `allocation:${row.id}:departure`,
      category: "allocation",
      kind: "allocation_departure",
      subjectType: "allocation",
      subjectId: row.id,
      title: `Confirm departure for allocation ending ${row.ends_on}`,
      detail: "The bed stays assigned until departure is confirmed",
      priority: "high",
      status: "open",
      href: `/allocations?record=${row.id}`
    });
  }

  const upcoming = await repo.all<{ id: number; ends_on: string }>(
    `SELECT id, ends_on FROM allocations
     WHERE status = 'active' AND expired_at IS NULL AND ends_on IS NOT NULL
       AND substr(ends_on, 1, 10) >= ? AND substr(ends_on, 1, 10) <= ?`,
    today,
    noticeUntil
  );
  for (const row of upcoming.results ?? []) {
    await tasks.upsert({
      dedupeKey: `allocation:${row.id}:expiry_notice`,
      category: "allocation",
      kind: "allocation_expiry_notice",
      subjectType: "allocation",
      subjectId: row.id,
      title: `Allocation ends on ${row.ends_on}`,
      detail: `Notice period is ${noticeDays} days. The bed is not released automatically.`,
      priority: "normal",
      status: "open",
      href: `/allocations?record=${row.id}`
    });
  }

  await repo.run(
    `UPDATE staff_tasks
     SET status = 'completed', completed_at = COALESCE(completed_at, ${NOW}), updated_at = ${NOW}
     WHERE kind = 'allocation_departure' AND status = 'open'
       AND NOT EXISTS (
         SELECT 1 FROM allocations a
         WHERE a.id = staff_tasks.subject_id AND a.status = 'active' AND a.departure_confirmed_at IS NULL
       )`
  );
  return { expired: (due.results ?? []).length, notices: (upcoming.results ?? []).length };
}

async function queueInternetRevocation(repo: AdminRepository, residentId: number) {
  const account = await repo.first<{ id: number; revocation_requested_at: string | null }>(
    "SELECT id, revocation_requested_at FROM resident_internet_accounts WHERE resident_id = ?",
    residentId
  );
  if (!account || account.revocation_requested_at) return;
  await repo.run(
    `UPDATE resident_internet_accounts
     SET sync_status = 'pending', revocation_requested_at = ${NOW}, updated_at = ${NOW}
     WHERE id = ? AND revocation_requested_at IS NULL`,
    account.id
  );
  await repo.audit(null, null, "internet.revocation_queued", "resident_internet_account", account.id, { outcome: "pending", residentId });
}
