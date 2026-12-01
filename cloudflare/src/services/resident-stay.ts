import type { AdminRepository } from "../repositories/admin.repository";

/** A stay that has started and has not passed its end date. Future and expired rows are not current. */
export function currentStaySql(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `${p}status = 'active'
  AND (${p}starts_on IS NULL OR substr(${p}starts_on, 1, 10) <= date('now'))
  AND (${p}ends_on IS NULL OR substr(${p}ends_on, 1, 10) >= date('now'))`;
}

export const CURRENT_STAY_SQL = currentStaySql();

const LIVED_STAY_SQL = `(
  status IN ('ended', 'cancelled', 'transferred')
  AND (starts_on IS NULL OR substr(starts_on, 1, 10) <= date('now'))
) OR (
  status = 'active'
  AND substr(COALESCE(starts_on, '1970-01-01'), 1, 10) <= date('now')
  AND ends_on IS NOT NULL
  AND substr(ends_on, 1, 10) < date('now')
)`;

const PROTECTED = new Set(["suspended", "archived"]);
const PROMOTABLE = new Set(["prospect", "applicant", "resident", "past_resident"]);

/**
 * D3-A. Promote on a current allocation. Set past_resident when a stay has been lived
 * and no current stay remains. Future-dated rows do not promote. Suspended and archived stay put.
 */
export async function syncResidentStay(
  repo: AdminRepository,
  residentId: number,
  actor: { id: number | null; staffId: number | null }
) {
  const resident = await repo.first<{ id: number; status: string }>("SELECT id, status FROM residents WHERE id = ?", residentId);
  if (!resident || PROTECTED.has(String(resident.status))) return resident?.status ?? null;
  const current = await repo.first<{ id: number }>(
    `SELECT id FROM allocations WHERE resident_id = ? AND ${CURRENT_STAY_SQL} ORDER BY id DESC LIMIT 1`,
    residentId
  );
  const lived = current
    ? null
    : await repo.first<{ id: number }>(
      `SELECT id FROM allocations WHERE resident_id = ? AND (${LIVED_STAY_SQL}) ORDER BY id DESC LIMIT 1`,
      residentId
    );
  let next = String(resident.status);
  if (current) {
    if (PROMOTABLE.has(next) && next !== "resident") next = "resident";
  } else if (lived && PROMOTABLE.has(next) && next !== "past_resident") {
    next = "past_resident";
  }
  if (next === resident.status) return next;
  await repo.run(
    "UPDATE residents SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = ?",
    next,
    residentId,
    resident.status
  );
  await repo.audit(actor.id, actor.staffId, "resident.stay_status.updated", "resident", residentId, { from: resident.status, to: next });
  return next;
}

export async function reconcileStayStatuses(repo: AdminRepository, actor: { id: number | null; staffId: number | null }) {
  const rows = await repo.all<{ id: number }>("SELECT id FROM residents WHERE status NOT IN ('suspended', 'archived')");
  for (const row of rows.results ?? []) {
    await syncResidentStay(repo, Number(row.id), actor);
  }
}
