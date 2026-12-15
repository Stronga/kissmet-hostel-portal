import { GUARDED_PAYMENT_INSERT, paymentEligibility } from "./payment-eligibility";
import { hasPermission } from "../auth/permissions";
import { hashPassword, randomToken } from "../auth/crypto";
import { assertUploadMagicBytes, opaqueObjectKey, validateUploadFile } from "../http/uploads";
import type { AuthUser } from "../auth/context";
import { AdminRepository } from "../repositories/admin.repository";
import { assertGenderEligible, evaluateGenderEligibility, genderEligibleRoomSql, isGenderCorrectionReason, isResidentGender, restrictedRoomGender, type GenderCorrectionReason, type ResidentGender } from "./gender-eligibility";
import { CURRENT_STAY_SQL, reconcileStayStatuses, syncResidentStay } from "./resident-stay";
import { StaffTaskService } from "./staff-tasks.service";
import { readApplicationAvailability } from "./application-availability";
import { MockAnnouncementDeliveryProvider, type AnnouncementDeliveryProvider, type ExternalAnnouncementChannel } from "./announcement-delivery.service";
import { MockMessageDeliveryProvider, type MessageDeliveryProvider, type MessageExternalChannel } from "./message-delivery.service";
import {
  isBookingPaymentRequirementType,
  isLeaseKind,
  isLeasePeriodStatus,
  isRateCardOccupancyCapacity,
  isRateCardStatus,
  type BookingAgreementApi,
  type BookingPaymentRequirementType,
  type LeaseKind,
  type LeasePeriodStatus,
  type RateCardOccupancyCapacity,
  type RateCardStatus,
} from "../types/lease-model";
import {
  assertResidentIdentityFields,
  deriveResidentKind,
  isResidentKind,
  normalizeGhanaCardNumber,
  presentResidentRow,
} from "../types/resident-kind";
import {
  agreementObligationMinor,
  arrangementMinimumMinor,
  computeAgreementFinancial,
  isPartialPaymentAuthorized,
} from "./agreement-financial";

type ApplicationStatus = "draft" | "submitted" | "under_review" | "corrections_required" | "approved" | "rejected" | "cancelled" | "withdrawn" | "archived";
type BookingStatus = "pending" | "confirmed" | "cancelled" | "expired" | "completed" | "archived";
type AllocationStatus = "active" | "ended" | "cancelled" | "transferred" | "archived";
type PaymentStatus = "pending" | "submitted" | "verified" | "rejected" | "refunded" | "cancelled" | "archived";
export const REFUND_VIA_STATUS_ERROR = "Invalid workflow transition: refunds must use POST /admin/payments/:id/refund";
export { REFUND_RECEIPT_VOID_REASON } from "./refund.service";
export const REFUND_ATTENTION_REASON = "Refund reduced verified payments below confirmation threshold";
export const ARCHIVE_ATTENTION_REASON = "Archived payment reduced verified payments below confirmation threshold";
export const ARCHIVE_OPEN_REFUND_ERROR = "Payment has an open refund; finish or cancel it before archiving";
export type PaymentAttentionCause = "refund" | "verification" | "archive";
/** Booking statuses that count as "active" for payment archiving (same set as duplicate-booking checks). */
export const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;
export const ARCHIVE_VERIFIED_ACTIVE_BOOKING_ERROR = "Payment is verified and linked to an active booking; refund it or end the booking before archiving";
type MaintenanceStatus = "open" | "assigned" | "in_progress" | "resolved" | "closed" | "cancelled" | "archived";
type AnnouncementStatus = "draft" | "published" | "expired" | "archived";
type AnnouncementAudience = "all" | "applicants" | "approved_applicants" | "residents" | "staff";
type AnnouncementSeverity = "normal" | "important" | "high_alert";
type AnnouncementChannel = "resident_portal" | "staff_portal" | "public_website" | "sms" | "email";
type MessageStatus = "draft" | "queued" | "sent" | "partially_failed" | "failed" | "archived";
type MessageTargetType = "individual_resident" | "selected_residents" | "room" | "selected_rooms" | "group" | "all_residents" | "staff";
type MessageChannel = "portal" | "sms" | "email";
const unavailableInventoryStatuses = new Set(["maintenance", "inactive", "archived"]);
const occupiedBedStatusMessage = "This bed is currently occupied. Transfer or end the active allocation before taking the bed out of service.";
const occupiedRoomStatusMessage = "This room currently has active allocations. Transfer or end the active allocations before taking the room out of service.";
const announcementAudiences = new Set(["all", "applicants", "approved_applicants", "residents", "staff"]);
const announcementSeverities = new Set(["normal", "important", "high_alert"]);
const announcementChannels = new Set(["resident_portal", "staff_portal", "public_website", "sms", "email"]);
const externalAnnouncementChannels = new Set(["sms", "email"]);
const messageTargetTypes = new Set(["individual_resident", "selected_residents", "room", "selected_rooms", "group", "all_residents", "staff"]);
const messageChannels = new Set(["portal", "sms", "email"]);
const messageGroups = new Set(["current_residents", "applicants", "active_allocations", "outstanding_balance", "academic_session"]);
const staffStatuses = new Set(["active", "inactive", "archived"]);
const userStatuses = new Set(["active", "inactive", "suspended", "archived"]);
const staffRoleCodes = new Set(["super_admin", "manager", "reception", "accounts", "maintenance"]);
const sensitiveAuditKeys = new Set([
  "password", "password_hash", "temporary_password", "temporaryPassword", "initialPassword",
  "token", "session_token", "sessionToken", "session_token_hash",
  "authorization", "authorization_header",
  "otp", "otp_code", "code_hash", "otp_hash",
  "secret", "api_key", "apiKey", "cloudflare_token", "sms_secret", "r2_secret",
  // Stage 2L-L: defense-in-depth PII redaction for audit metadata reads
  "ghana_card_number", "ghanaCardNumber", "ghana_card", "ghanacard",
  "phone", "phone_number", "phoneNumber", "mobile", "mobile_phone", "mobilePhone",
]);

const confirmationTypes = new Set(["full", "fixed", "percentage"]);

/** Inclusive occupancy intervals: conflict unless one ends strictly before the other starts. NULL end = open-ended. */
export function allocationIntervalsOverlap(
  aStart: string,
  aEnd: string | null | undefined,
  bStart: string,
  bEnd: string | null | undefined,
): boolean {
  const aEndsBeforeB = aEnd != null && aEnd !== "" && aEnd < bStart;
  const bEndsBeforeA = bEnd != null && bEnd !== "" && bEnd < aStart;
  return !(aEndsBeforeB || bEndsBeforeA);
}

/** Calendar day before YYYY-MM-DD (UTC), for transfer close-before-open inclusive semantics. */
export function dayBeforeIsoDate(isoDate: string): string {
  const day = isoDate.slice(0, 10);
  const d = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const occupyingAllocationStatuses = ["active", "transferred", "ended"] as const;

/** A snapshotted rate-card agreement can select its physical room at allocation. */
function unassignedAgreementOccupancy(booking: Record<string, unknown>): number | null {
  const occupancy = Number(booking.approved_occupancy_capacity);
  return booking.priced_room_id == null && booking.lease_period_id != null
    && booking.pricing_rate_card_id != null && isRateCardOccupancyCapacity(occupancy)
    ? occupancy : null;
}

export class AdminService {
  constructor(
    private readonly repo: AdminRepository,
    private readonly documents?: R2Bucket,
    private readonly announcementDelivery: AnnouncementDeliveryProvider = new MockAnnouncementDeliveryProvider(),
    private readonly messageDelivery: MessageDeliveryProvider = new MockMessageDeliveryProvider()
  ) {}

  list(table: string, limit: number, offset: number, search?: string) {
    return this.repo.list(table, limit, offset, search);
  }

  get(table: string, id: number) {
    return this.repo.get(table, id);
  }

  async dashboard() {
    await reconcileStayStatuses(this.repo, { id: null, staffId: null });
    const row = await this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM residents) AS total_residents,
        (SELECT COUNT(*) FROM residents WHERE status = 'applicant') AS applicants,
        (SELECT COUNT(*) FROM residents WHERE status = 'resident') AS active_residents,
        (SELECT COUNT(*) FROM rooms) AS total_rooms,
        (SELECT COUNT(*) FROM beds WHERE status = 'available') AS total_active_beds,
        (SELECT COUNT(*) FROM allocations WHERE status = 'active') AS occupied_beds,
        ((SELECT COUNT(*) FROM beds WHERE status = 'available') - (SELECT COUNT(*) FROM allocations WHERE status = 'active')) AS available_beds,
        CASE WHEN (SELECT COUNT(*) FROM beds WHERE status = 'available') = 0 THEN 0 ELSE ROUND(((SELECT COUNT(*) FROM allocations WHERE status = 'active') * 100.0) / (SELECT COUNT(*) FROM beds WHERE status = 'available'), 2) END AS occupancy_percentage,
        (SELECT COUNT(*) FROM applications WHERE status = 'submitted') AS pending_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'under_review') AS under_review_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'approved') AS approved_applications,
        (SELECT COUNT(*) FROM bookings WHERE status = 'pending') AS pending_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed') AS confirmed_bookings,
        (SELECT COUNT(*) FROM maintenance_requests WHERE status IN ('open', 'assigned', 'in_progress')) AS open_maintenance_requests,
        (SELECT COUNT(*) FROM maintenance_requests WHERE priority = 'urgent' AND status IN ('open', 'assigned', 'in_progress')) AS urgent_maintenance_requests,
        (SELECT COUNT(*) FROM announcements WHERE status = 'published' AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) AS published_announcements,
        (SELECT name FROM academic_sessions WHERE status = 'active' LIMIT 1) AS active_academic_session,
        (SELECT COUNT(*) FROM staff WHERE status = 'active') AS active_staff_count
    `);
    return row ?? {};
  }

  async createAcademicSession(actor: AuthUser, data: { code: string; name: string; startsOn: string; endsOn: string; status?: string }) {
    const res = await this.repo.run("INSERT INTO academic_sessions (code, name, starts_on, ends_on, status) VALUES (?, ?, ?, ?, ?)", data.code, data.name, data.startsOn, data.endsOn, data.status ?? "draft");
    await this.repo.audit(actor.id, actor.staffId, "admin.academic_session.create", "academic_session", res.meta.last_row_id);
    return this.get("academic_sessions", Number(res.meta.last_row_id));
  }

  async updateStatus(actor: AuthUser, table: string, id: number, status: string) {
    await this.validateOperationalStatusChange(table, id, status);
    if (table === "academic_sessions" && status === "active") {
      await this.repo.run("UPDATE academic_sessions SET status = 'closed', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE status = 'active' AND id <> ?", id);
    }
    if (table === "beds") {
      if (status === "archived") {
        await this.repo.run(
          `UPDATE beds SET status = ?, archived_at = COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          status,
          id
        );
      } else {
        await this.repo.run(
          `UPDATE beds SET status = ?, archived_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          status,
          id
        );
      }
    } else {
      await this.repo.run(`UPDATE ${table} SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, status, id);
    }
    await this.repo.audit(actor.id, actor.staffId, `admin.${table}.status`, table, id, { status });
    return this.get(table, id);
  }

  private async validateOperationalStatusChange(table: string, id: number, status: string) {
    if (table === "beds") {
      const bed = await this.repo.first<{ id: number; room_id: number; status: string }>("SELECT id, room_id, status FROM beds WHERE id = ?", id);
      if (!bed) throw new Error("Bed not found");

      if (unavailableInventoryStatuses.has(status)) {
        const activeAllocation = await this.repo.first(
          "SELECT id FROM allocations WHERE bed_id = ? AND status = 'active' LIMIT 1",
          id
        );
        if (activeAllocation) throw new Error(occupiedBedStatusMessage);
      }

      // Reactivating a bed into the capacity pool must respect rooms.capacity
      // (non-archived beds <= capacity). Archived is the retirement status used
      // by flexible capacity reconfiguration.
      if (bed.status === "archived" && status !== "archived") {
        const room = await this.repo.first<{ capacity: number; active_beds: number }>(
          "SELECT capacity, (SELECT COUNT(*) FROM beds WHERE room_id = rooms.id AND status <> 'archived') AS active_beds FROM rooms WHERE id = ?",
          bed.room_id
        );
        if (!room) throw new Error("Room not found");
        if (room.active_beds >= room.capacity) throw new Error("Room capacity exceeded");
      }
      return;
    }

    if (!unavailableInventoryStatuses.has(status)) return;

    if (table === "rooms") {
      const activeAllocation = await this.repo.first(`
        SELECT a.id
        FROM allocations a
        JOIN beds b ON b.id = a.bed_id
        WHERE b.room_id = ? AND a.status = 'active'
        LIMIT 1
      `, id);
      if (activeAllocation) throw new Error(occupiedRoomStatusMessage);
    }
  }

  async createInstitution(actor: AuthUser, data: { code: string; name: string; status?: string }) {
    const res = await this.repo.run("INSERT INTO institutions (code, name, status) VALUES (?, ?, ?)", data.code, data.name, data.status ?? "active");
    await this.repo.audit(actor.id, actor.staffId, "admin.institution.create", "institution", res.meta.last_row_id);
    return this.get("institutions", Number(res.meta.last_row_id));
  }

  async createRoom(actor: AuthUser, data: { roomCode: string; roomName?: string | null; floor?: string | null; capacity: number; genderPolicy?: string; status?: string }) {
    if (!isRateCardOccupancyCapacity(data.capacity)) {
      throw new Error("Invalid room capacity: only 1, 2, or 4 are supported");
    }
    const res = await this.repo.run("INSERT INTO rooms (room_code, room_name, floor, capacity, gender_policy, status) VALUES (?, ?, ?, ?, ?, ?)", data.roomCode, data.roomName ?? null, data.floor ?? null, data.capacity, data.genderPolicy ?? "any", data.status ?? "available");
    await this.repo.audit(actor.id, actor.staffId, "admin.room.create", "room", res.meta.last_row_id);
    return this.room(Number(res.meta.last_row_id));
  }

  async room(id: number) {
    return this.repo.first(`
      SELECT r.*,
        (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'available') AS bed_count,
        (SELECT COUNT(*) FROM allocations a JOIN beds b ON b.id = a.bed_id WHERE b.room_id = r.id AND a.status = 'active') AS active_occupancy,
        ((SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'available') - (SELECT COUNT(*) FROM allocations a JOIN beds b ON b.id = a.bed_id WHERE b.room_id = r.id AND a.status = 'active')) AS availability
      FROM rooms r WHERE r.id = ?
    `, id);
  }

  async createBed(actor: AuthUser, data: { roomId: number; bedCode: string; label: string; status?: string }) {
    const room = await this.repo.first<{ capacity: number; active_beds: number }>("SELECT capacity, (SELECT COUNT(*) FROM beds WHERE room_id = rooms.id AND status <> 'archived') AS active_beds FROM rooms WHERE id = ?", data.roomId);
    if (!room) throw new Error("Room not found");
    if ((data.status ?? "available") !== "archived" && room.active_beds >= room.capacity) throw new Error("Room capacity exceeded");
    const res = await this.repo.run("INSERT INTO beds (room_id, bed_code, label, status) VALUES (?, ?, ?, ?)", data.roomId, data.bedCode, data.label, data.status ?? "available");
    await this.repo.audit(actor.id, actor.staffId, "admin.bed.create", "bed", res.meta.last_row_id);
    return this.get("beds", Number(res.meta.last_row_id));
  }

  /**
   * Stage 2L-E: reconfigure rooms.capacity between supported bands 1|2|4.
   * Occupancy authority = active allocations (not bed row counts).
   * Retirement status = archived (matches createBed non-archived <= capacity).
   * Maintenance beds still occupy a capacity slot while non-archived; they may
   * be retired only when unallocated and excess. Never deletes beds/allocations.
   * Does not mutate rate_cards or bookings.total_amount_minor.
   */
  async changeRoomCapacity(actor: AuthUser, roomId: number, data: { capacity: number; reason: string }) {
    if (!isRateCardOccupancyCapacity(data.capacity)) {
      throw new Error("Invalid room capacity: only 1, 2, or 4 are supported");
    }
    const reason = data.reason.trim();
    if (!reason) throw new Error("A management reason is required to change room capacity");

    const room = await this.repo.first<{ id: number; room_code: string; capacity: number; status: string }>(
      "SELECT id, room_code, capacity, status FROM rooms WHERE id = ?",
      roomId
    );
    if (!room) throw new Error("Room not found");

    const oldCapacity = Number(room.capacity);
    const newCapacity = data.capacity;
    if (oldCapacity === newCapacity) {
      throw new Error(`Room capacity is already set to ${newCapacity}`);
    }

    const occupancyRow = await this.repo.first<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM allocations a
       JOIN beds b ON b.id = a.bed_id
       WHERE b.room_id = ? AND a.status = 'active'`,
      roomId
    );
    const activeOccupancy = Number(occupancyRow?.count ?? 0);
    if (activeOccupancy > newCapacity) {
      throw new Error(
        `Capacity cannot be reduced to ${newCapacity} because this room currently has ${activeOccupancy} active residents`
      );
    }

    const bedsResult = await this.repo.all<{ id: number; status: string; label: string; bed_code: string }>(
      "SELECT id, status, label, bed_code FROM beds WHERE room_id = ? ORDER BY label ASC, id ASC",
      roomId
    );
    const beds = (bedsResult.results ?? []) as Array<{ id: number; status: string; label: string; bed_code: string }>;

    const allocatedBedIds = new Set<number>();
    const allocatedRows = await this.repo.all<{ bed_id: number }>(
      `SELECT a.bed_id AS bed_id
       FROM allocations a
       JOIN beds b ON b.id = a.bed_id
       WHERE b.room_id = ? AND a.status = 'active'`,
      roomId
    );
    for (const row of allocatedRows.results ?? []) {
      allocatedBedIds.add(Number(row.bed_id));
    }

    const retiredBedIds: number[] = [];
    if (newCapacity < oldCapacity) {
      const nonArchived = beds.filter((bed) => bed.status !== "archived");
      let excess = nonArchived.length - newCapacity;
      if (excess > 0) {
        // Retire unallocated excess only. Prefer available, then maintenance, then inactive.
        const retirementRank = (status: string) => {
          if (status === "available") return 0;
          if (status === "maintenance") return 1;
          if (status === "inactive") return 2;
          return 3;
        };
        const candidates = nonArchived
          .filter((bed) => !allocatedBedIds.has(bed.id))
          .sort((a, b) => retirementRank(a.status) - retirementRank(b.status) || String(a.label).localeCompare(String(b.label)) || a.id - b.id);

        if (candidates.length < excess) {
          throw new Error("Unable to reduce capacity: not enough unallocated beds can be safely retired while preserving active allocations");
        }

        for (const bed of candidates) {
          if (excess <= 0) break;
          if (allocatedBedIds.has(bed.id)) {
            throw new Error("Refusing to retire an occupied bed during capacity reduction");
          }
          await this.repo.run(
            `UPDATE beds SET status = 'archived', archived_at = COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
            bed.id
          );
          retiredBedIds.push(bed.id);
          excess -= 1;
        }
      }
    }

    await this.repo.run(
      `UPDATE rooms SET capacity = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
      newCapacity,
      roomId
    );

    const inventory = await this.roomCapacityInventory(roomId);
    await this.repo.audit(actor.id, actor.staffId, "admin.room.capacity_change", "room", roomId, {
      room_code: room.room_code,
      old_capacity: oldCapacity,
      new_capacity: newCapacity,
      active_occupancy: activeOccupancy,
      beds_retired: retiredBedIds,
      beds_reactivated: [],
      reason
    });

    return {
      room: await this.room(roomId),
      configured_capacity: newCapacity,
      active_occupancy: inventory.active_occupancy,
      usable_bed_count: inventory.usable_bed_count,
      available_bed_count: inventory.available_bed_count,
      retired_bed_count: inventory.retired_bed_count,
      non_archived_bed_count: inventory.non_archived_bed_count,
      setup_needed: inventory.setup_needed,
      beds_retired: retiredBedIds,
      beds_reactivated: [] as number[]
    };
  }

  async roomCapacityInventory(roomId: number) {
    const row = await this.repo.first<{
      capacity: number;
      usable_bed_count: number;
      non_archived_bed_count: number;
      retired_bed_count: number;
      active_occupancy: number;
    }>(
      `SELECT r.capacity,
        (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'available') AS usable_bed_count,
        (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status <> 'archived') AS non_archived_bed_count,
        (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'archived') AS retired_bed_count,
        (SELECT COUNT(*) FROM allocations a JOIN beds b ON b.id = a.bed_id WHERE b.room_id = r.id AND a.status = 'active') AS active_occupancy
       FROM rooms r WHERE r.id = ?`,
      roomId
    );
    if (!row) throw new Error("Room not found");
    const capacity = Number(row.capacity);
    const usable = Number(row.usable_bed_count);
    const occupied = Number(row.active_occupancy);
    const nonArchived = Number(row.non_archived_bed_count);
    return {
      configured_capacity: capacity,
      usable_bed_count: usable,
      available_bed_count: Math.max(usable - occupied, 0),
      retired_bed_count: Number(row.retired_bed_count),
      non_archived_bed_count: nonArchived,
      active_occupancy: occupied,
      setup_needed: Math.max(capacity - nonArchived, 0)
    };
  }

  async createRoomRate(actor: AuthUser, data: { roomId: number; academicSessionId: number; rateCode: string; amountMinor: number; currency?: string; status?: string }) {
    const res = await this.repo.run("INSERT INTO room_rates (room_id, academic_session_id, rate_code, amount_minor, currency, status) VALUES (?, ?, ?, ?, ?, ?)", data.roomId, data.academicSessionId, data.rateCode, data.amountMinor, data.currency ?? "GHS", data.status ?? "active");
    await this.repo.audit(actor.id, actor.staffId, "admin.room_rate.create", "room_rate", res.meta.last_row_id);
    return this.get("room_rates", Number(res.meta.last_row_id));
  }

  // ---- Stage 2L-C: lease periods, rate cards, flexible booking agreement ----

  listRoomTypes() {
    return this.repo.all("SELECT id, code, name, description, status, created_at, updated_at FROM room_types ORDER BY name, id");
  }

  async createRoomType(actor: AuthUser, data: { code: string; name: string; description?: string | null }) {
    const code = data.code.trim().toUpperCase();
    const name = data.name.trim();
    if (!/^[A-Z0-9-]{2,32}$/.test(code)) throw new Error("Invalid room type code");
    if (name.length < 2 || name.length > 80) throw new Error("Invalid room type name");
    const res = await this.repo.run(
      "INSERT INTO room_types (code, name, description, status) VALUES (?, ?, ?, 'active')",
      code,
      name,
      data.description?.trim() || null
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.room_type.created", "room_type", res.meta.last_row_id, { code });
    return this.repo.get("room_types", Number(res.meta.last_row_id));
  }

  async updateRoomTypeStatus(actor: AuthUser, id: number, status: string) {
    if (!["active", "inactive", "archived"].includes(status)) throw new Error("Invalid room type status");
    const row = await this.repo.get("room_types", id);
    if (!row) throw new Error("Room type not found");
    await this.repo.run("UPDATE room_types SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, id);
    await this.repo.audit(actor.id, actor.staffId, "admin.room_type.status", "room_type", id, { status });
    return this.repo.get("room_types", id);
  }

  async createLeasePeriod(actor: AuthUser, data: {
    kind: string;
    code: string;
    name: string;
    startsOn: string;
    endsOn: string;
    status?: string;
    academicSessionId?: number | null;
    notes?: string | null;
  }) {
    if (!isLeaseKind(data.kind)) throw new Error("Invalid lease kind");
    const status = data.status ?? "draft";
    if (!isLeasePeriodStatus(status)) throw new Error("Invalid lease period status");
    if (data.startsOn > data.endsOn) throw new Error("Invalid lease period dates: starts_on must be <= ends_on");
    const academicSessionId = data.academicSessionId ?? null;
    if (academicSessionId != null) {
      if (data.kind !== "academic_calendar") {
        throw new Error("Invalid academic session link: only academic_calendar lease periods may reference academic_sessions");
      }
      const session = await this.get("academic_sessions", academicSessionId);
      if (!session) throw new Error("Academic session not found");
    } else if (data.kind === "academic_calendar" && academicSessionId != null) {
      // unreachable; kept for clarity
    }
    // calendar_year / short_term must not require academic_session_id (null is fine)
    try {
      const res = await this.repo.run(
        `INSERT INTO lease_periods (kind, code, name, starts_on, ends_on, status, academic_session_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        data.kind,
        data.code,
        data.name,
        data.startsOn,
        data.endsOn,
        status,
        academicSessionId,
        data.notes ?? null
      );
      await this.repo.audit(actor.id, actor.staffId, "admin.lease_period.create", "lease_period", res.meta.last_row_id, {
        kind: data.kind,
        code: data.code,
        status
      });
      return this.get("lease_periods", Number(res.meta.last_row_id));
    } catch (error) {
      const msg = String((error as Error).message);
      if (msg.includes("UNIQUE") && msg.includes("code")) throw new Error("Lease period code already exists");
      if (msg.includes("UNIQUE") && msg.includes("academic_session")) throw new Error("Academic session already linked to a lease period");
      if (msg.includes("UNIQUE")) throw new Error("Lease period code already exists");
      throw error;
    }
  }

  async updateLeasePeriod(actor: AuthUser, id: number, data: {
    name?: string;
    startsOn?: string;
    endsOn?: string;
    academicSessionId?: number | null;
    notes?: string | null;
  }) {
    const current = await this.get("lease_periods", id) as Record<string, unknown> | null;
    if (!current) throw new Error("Lease period not found");
    const name = data.name ?? String(current.name);
    const startsOn = data.startsOn ?? String(current.starts_on);
    const endsOn = data.endsOn ?? String(current.ends_on);
    if (startsOn > endsOn) throw new Error("Invalid lease period dates: starts_on must be <= ends_on");
    let academicSessionId: number | null;
    if (data.academicSessionId === undefined) {
      academicSessionId = current.academic_session_id == null ? null : Number(current.academic_session_id);
    } else {
      academicSessionId = data.academicSessionId;
    }
    const kind = String(current.kind);
    if (academicSessionId != null) {
      if (kind !== "academic_calendar") {
        throw new Error("Invalid academic session link: only academic_calendar lease periods may reference academic_sessions");
      }
      const session = await this.get("academic_sessions", academicSessionId);
      if (!session) throw new Error("Academic session not found");
    }
    const notes = data.notes === undefined ? (current.notes as string | null) : data.notes;
    try {
      await this.repo.run(
        `UPDATE lease_periods
         SET name = ?, starts_on = ?, ends_on = ?, academic_session_id = ?, notes = ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
        name, startsOn, endsOn, academicSessionId, notes, id
      );
    } catch (error) {
      const msg = String((error as Error).message);
      if (msg.includes("UNIQUE") && msg.includes("academic_session")) throw new Error("Academic session already linked to a lease period");
      throw error;
    }
    await this.repo.audit(actor.id, actor.staffId, "admin.lease_period.update", "lease_period", id, {
      fields: Object.keys(data)
    });
    return this.get("lease_periods", id);
  }

  async updateLeasePeriodStatus(actor: AuthUser, id: number, status: string) {
    if (!isLeasePeriodStatus(status)) throw new Error("Invalid lease period status");
    const current = await this.get("lease_periods", id) as Record<string, unknown> | null;
    if (!current) throw new Error("Lease period not found");
    const archivedAtSql = status === "archived"
      ? "archived_at = COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))"
      : "archived_at = archived_at";
    await this.repo.run(
      `UPDATE lease_periods SET status = ?, ${archivedAtSql}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
      status, id
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.lease_period.status_change", "lease_period", id, {
      from: current.status,
      to: status
    });
    return this.get("lease_periods", id);
  }

  async createRateCard(actor: AuthUser, data: {
    leasePeriodId: number;
    occupancyCapacity: number;
    rateCode: string;
    amountMinor: number;
    currency?: string;
    packageMonths?: number | null;
    status?: string;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    notes?: string | null;
  }) {
    if (!isRateCardOccupancyCapacity(data.occupancyCapacity)) {
      throw new Error("Invalid occupancy capacity: only 1, 2, or 4 are supported");
    }
    if (!Number.isInteger(data.amountMinor) || data.amountMinor <= 0) {
      throw new Error("Invalid rate card amount: amount_minor must be a positive integer");
    }
    const status = data.status ?? "draft";
    if (!isRateCardStatus(status)) throw new Error("Invalid rate card status");
    const period = await this.get("lease_periods", data.leasePeriodId);
    if (!period) throw new Error("Lease period not found");
    const currency = (data.currency ?? "GHS").toUpperCase();
    if (currency.length !== 3) throw new Error("Invalid currency");
    if (data.packageMonths != null && (!Number.isInteger(data.packageMonths) || data.packageMonths <= 0)) {
      throw new Error("Invalid package_months");
    }
    const effectiveFrom = data.effectiveFrom ?? null;
    const effectiveTo = data.effectiveTo ?? null;
    if (effectiveFrom && effectiveTo && effectiveFrom > effectiveTo) {
      throw new Error("Invalid effective window: effective_from must be <= effective_to");
    }
    try {
      const res = await this.repo.run(
        `INSERT INTO rate_cards (
           lease_period_id, occupancy_capacity, rate_code, amount_minor, currency,
           package_months, status, effective_from, effective_to, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        data.leasePeriodId,
        data.occupancyCapacity,
        data.rateCode,
        data.amountMinor,
        currency,
        data.packageMonths ?? null,
        status,
        effectiveFrom,
        effectiveTo,
        data.notes ?? null
      );
      await this.repo.audit(actor.id, actor.staffId, "admin.rate_card.create", "rate_card", res.meta.last_row_id, {
        leasePeriodId: data.leasePeriodId,
        occupancyCapacity: data.occupancyCapacity,
        amountMinor: data.amountMinor,
        status
      });
      return this.get("rate_cards", Number(res.meta.last_row_id));
    } catch (error) {
      const msg = String((error as Error).message);
      if (msg.includes("UNIQUE") && msg.includes("rate_code")) throw new Error("Rate card code already exists");
      if (msg.includes("UNIQUE") && (msg.includes("occupancy") || msg.includes("active") || msg.includes("lease_period"))) {
        throw new Error("An active rate card already exists for this lease period and occupancy");
      }
      if (msg.includes("UNIQUE")) throw new Error("An active rate card already exists for this lease period and occupancy");
      throw error;
    }
  }

  async updateRateCard(actor: AuthUser, id: number, data: {
    amountMinor?: number;
    packageMonths?: number | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    notes?: string | null;
  }) {
    const current = await this.get("rate_cards", id) as Record<string, unknown> | null;
    if (!current) throw new Error("Rate card not found");
    if (String(current.status) === "archived") throw new Error("Archived rate cards cannot be edited");
    const amountMinor = data.amountMinor ?? Number(current.amount_minor);
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      throw new Error("Invalid rate card amount: amount_minor must be a positive integer");
    }
    const packageMonths = data.packageMonths === undefined
      ? (current.package_months == null ? null : Number(current.package_months))
      : data.packageMonths;
    if (packageMonths != null && (!Number.isInteger(packageMonths) || packageMonths <= 0)) {
      throw new Error("Invalid package_months");
    }
    const effectiveFrom = data.effectiveFrom === undefined
      ? (current.effective_from as string | null)
      : data.effectiveFrom;
    const effectiveTo = data.effectiveTo === undefined
      ? (current.effective_to as string | null)
      : data.effectiveTo;
    if (effectiveFrom && effectiveTo && effectiveFrom > effectiveTo) {
      throw new Error("Invalid effective window: effective_from must be <= effective_to");
    }
    const notes = data.notes === undefined ? (current.notes as string | null) : data.notes;
    await this.repo.run(
      `UPDATE rate_cards
       SET amount_minor = ?, package_months = ?, effective_from = ?, effective_to = ?, notes = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      amountMinor, packageMonths, effectiveFrom, effectiveTo, notes, id
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.rate_card.update", "rate_card", id, {
      fields: Object.keys(data),
      // amount change does NOT rewrite bookings.total_amount_minor
      amountMinorChanged: data.amountMinor !== undefined && data.amountMinor !== Number(current.amount_minor)
    });
    return this.get("rate_cards", id);
  }

  async updateRateCardStatus(actor: AuthUser, id: number, status: string) {
    if (!isRateCardStatus(status)) throw new Error("Invalid rate card status");
    const current = await this.get("rate_cards", id) as Record<string, unknown> | null;
    if (!current) throw new Error("Rate card not found");
    const archivedAtSql = status === "archived"
      ? "archived_at = COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))"
      : "archived_at = archived_at";
    try {
      await this.repo.run(
        `UPDATE rate_cards SET status = ?, ${archivedAtSql}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
        status, id
      );
    } catch (error) {
      const msg = String((error as Error).message);
      if (msg.includes("UNIQUE")) {
        throw new Error("An active rate card already exists for this lease period and occupancy");
      }
      throw error;
    }
    await this.repo.audit(actor.id, actor.staffId, "admin.rate_card.status_change", "rate_card", id, {
      from: current.status,
      to: status
    });
    return this.get("rate_cards", id);
  }

  /**
   * Resolve the active default/list rate card for a lease period + occupancy band.
   * No silent fallback to another occupancy or to room_rates.
   */
  async resolveActiveRateCard(leasePeriodId: number, occupancyCapacity: number, asOfDate?: string | null) {
    if (!isRateCardOccupancyCapacity(occupancyCapacity)) {
      throw new Error("Invalid occupancy capacity: only 1, 2, or 4 are supported");
    }
    const period = await this.get("lease_periods", leasePeriodId);
    if (!period) throw new Error("Lease period not found");
    const asOf = asOfDate ?? null;
    const card = await this.repo.first<Record<string, unknown>>(
      `SELECT * FROM rate_cards
       WHERE lease_period_id = ?
         AND occupancy_capacity = ?
         AND status = 'active'
         AND (? IS NULL OR effective_from IS NULL OR effective_from <= ?)
         AND (? IS NULL OR effective_to IS NULL OR effective_to >= ?)
       LIMIT 1`,
      leasePeriodId,
      occupancyCapacity,
      asOf, asOf,
      asOf, asOf
    );
    if (!card) {
      throw new Error("Active rate card not found for lease period and occupancy");
    }
    return card;
  }

  bookingAgreementView(booking: Record<string, unknown>): BookingAgreementApi {
    const leasePeriodId = booking.lease_period_id == null ? null : Number(booking.lease_period_id);
    const pricedRoomRateId = booking.priced_room_rate_id == null ? null : Number(booking.priced_room_rate_id);
    let pricingPath: BookingAgreementApi["pricing_path"] = "unknown";
    if (leasePeriodId != null) pricingPath = "lease_rate_card";
    else if (pricedRoomRateId != null) pricingPath = "legacy_room_rate";
    return {
      booking_id: Number(booking.id),
      booking_number: booking.booking_number == null ? null : String(booking.booking_number),
      status: String(booking.status),
      pricing_path: pricingPath,
      agreed_accommodation_amount_minor: Number(booking.total_amount_minor),
      maintenance_fee_minor: booking.maintenance_fee_minor == null ? null : Number(booking.maintenance_fee_minor),
      currency: String(booking.currency ?? "GHS"),
      lease_period_id: leasePeriodId,
      lease_kind: (booking.lease_kind as LeaseKind | null) ?? null,
      starts_on: booking.starts_on == null ? null : String(booking.starts_on),
      ends_on: booking.ends_on == null ? null : String(booking.ends_on),
      payment_requirement_type: (booking.payment_requirement_type as BookingPaymentRequirementType | null) ?? null,
      payment_fixed_amount_minor: booking.payment_fixed_amount_minor == null ? null : Number(booking.payment_fixed_amount_minor),
      payment_percentage_basis_points: booking.payment_percentage_basis_points == null ? null : Number(booking.payment_percentage_basis_points),
      partial_payment_authorized: Number(booking.partial_payment_authorized ?? 0) === 1 ? 1 : 0,
      prior_booking_id: booking.prior_booking_id == null ? null : Number(booking.prior_booking_id),
      override_reason: booking.override_reason == null ? null : String(booking.override_reason),
      priced_room_id: booking.priced_room_id == null ? null : Number(booking.priced_room_id),
      priced_room_rate_id: pricedRoomRateId,
      academic_session_id: booking.academic_session_id == null ? null : Number(booking.academic_session_id)
    };
  }

  /**
   * Agreement financial display: accommodation + maintenance = obligation;
   * verified payments only (status = verified). Does not change confirmation policy.
   */
  async bookingAgreementFinancialSummary(bookingId: number, booking?: Record<string, unknown> | null) {
    const row = booking ?? (await this.get("bookings", bookingId) as Record<string, unknown> | null);
    if (!row) throw new Error("Booking not found");
    const paid = await this.repo.first<{ verified_paid_minor: number }>(
      "SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_paid_minor FROM payments WHERE booking_id = ? AND status = 'verified'",
      bookingId
    );
    const financial = computeAgreementFinancial(row, Number(paid?.verified_paid_minor ?? 0));
    return {
      ...financial,
      currency: String(row.currency ?? "GHS")
    };
  }

  async getBookingAgreement(id: number) {
    const booking = await this.get("bookings", id) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    const application = booking.application_id == null
      ? null
      : await this.repo.first<Record<string, unknown>>("SELECT * FROM applications WHERE id = ?", Number(booking.application_id));
    const financial = await this.bookingAgreementFinancialSummary(id, booking);
    return {
      booking,
      agreement: this.bookingAgreementView(booking),
      financial,
      request: application
        ? {
            application_id: Number(application.id),
            application_number: application.application_number == null ? null : String(application.application_number),
            requested_lease_kind: (application.lease_kind as LeaseKind | null) ?? null,
            requested_lease_period_id: application.lease_period_id == null ? null : Number(application.lease_period_id),
            requested_academic_session_id: application.academic_session_id == null ? null : Number(application.academic_session_id)
          }
        : null
    };
  }

  /**
   * Path B management-controlled agreement (Stage 2L-G):
   * lease period + room occupancy → active rate card snapshot.
   * Management chooses the approved lease period (may differ from requested term).
   * CY/ST: academic_session_id is null. AC: session copied from lease period when linked.
   * Application request history is preserved. No silent room_rates fallback.
   */
  async createBookingFromRateCard(actor: AuthUser, data: {
    applicationId: number;
    roomId?: number | null;
    roomTypeId?: number | null;
    leasePeriodId: number;
    occupancyCapacity?: number;
    maintenanceFeeMinor?: number | null;
    agreedAmountMinor?: number | null;
    overrideReason?: string | null;
    startsOn?: string | null;
    endsOn?: string | null;
    expiresAt?: string | null;
    paymentRequirementType?: string | null;
    paymentFixedAmountMinor?: number | null;
    paymentPercentageBasisPoints?: number | null;
    priorBookingId?: number | null;
  }) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const application = await this.repo.first<Record<string, unknown>>("SELECT * FROM applications WHERE id = ?", data.applicationId);
      if (!application) throw new Error("Application not found");
      if (application.status !== "approved") throw new Error("Only approved applications may be booked");

      const period = await this.get("lease_periods", data.leasePeriodId) as Record<string, unknown> | null;
      if (!period) throw new Error("Lease period not found");
      if (!isLeaseKind(period.kind)) throw new Error("Invalid lease kind on lease period");
      const approvedKind = period.kind as LeaseKind;

      // Approved session comes from the chosen lease period — never invent a fake session.
      let bookingSessionId: number | null = null;
      if (approvedKind === "academic_calendar") {
        bookingSessionId = period.academic_session_id == null ? null : Number(period.academic_session_id);
      } else {
        bookingSessionId = null;
      }

      const room = data.roomId == null ? null : await this.get("rooms", data.roomId) as Record<string,unknown>|null;
      if(data.roomId != null && !room)throw new Error("Room not found");
      if(data.roomId != null)await this.assertResidentRoomGenderEligible(application.resident_id,data.roomId);
      const occupancy=data.occupancyCapacity ?? Number(room?.capacity);
      if(!isRateCardOccupancyCapacity(occupancy))throw new Error("Invalid occupancy capacity: only 1, 2, or 4 are supported");
      if(room && Number(room.capacity)!==occupancy)throw new Error("Occupancy capacity must match the room's configured capacity");

      let rateCard: Record<string, unknown>;
      try {
        rateCard = await this.resolveActiveRateCard(data.leasePeriodId, occupancy);
      } catch (error) {
        const msg = String((error as Error).message);
        if (msg.includes("Active rate card not found")) {
          throw new Error("No active rate configured for the selected lease period and room occupancy");
        }
        throw error;
      }
      if(data.roomTypeId!=null){const roomType=await this.get("room_types",data.roomTypeId) as Record<string,unknown>|null;if(!roomType||roomType.status!=="active")throw new Error("Invalid room type");}
      const defaultAmount = Number(rateCard.amount_minor);
      const startsOn = data.startsOn ?? String(period.starts_on);
      const endsOn = data.endsOn ?? String(period.ends_on);
      if (startsOn > endsOn) throw new Error("Invalid agreement dates: starts_on must be <= ends_on");

      const maintenanceFeeMinor = data.maintenanceFeeMinor ?? 0;
      if (!Number.isInteger(maintenanceFeeMinor) || maintenanceFeeMinor < 0) {
        throw new Error("Invalid maintenance fee: must be an integer >= 0");
      }

      let agreedAmount = defaultAmount;
      let overrideReason: string | null = null;
      let creationOverride = false;
      if (data.agreedAmountMinor != null && data.agreedAmountMinor !== defaultAmount) {
        const reason = data.overrideReason?.trim() ?? "";
        if (!reason) throw new Error("Override reason is required when agreed amount differs from the active rate card");
        if (!Number.isInteger(data.agreedAmountMinor) || data.agreedAmountMinor <= 0) {
          throw new Error("Invalid accommodation amount: must be a positive integer");
        }
        agreedAmount = data.agreedAmountMinor;
        overrideReason = reason;
        creationOverride = true;
      } else if (data.overrideReason?.trim()) {
        // Reason without amount change is ignored for creation (post-create override path handles that).
        overrideReason = null;
      }

      let paymentRequirementType: string | null = data.paymentRequirementType ?? null;
      if (paymentRequirementType != null && !isBookingPaymentRequirementType(paymentRequirementType)) {
        throw new Error("Invalid payment requirement type");
      }
      if (paymentRequirementType == null) paymentRequirementType = "full";

      if (data.priorBookingId != null) {
        const prior = await this.get("bookings", data.priorBookingId);
        if (!prior) throw new Error("Prior booking not found");
      }

      const duplicateByApplication = await this.repo.first(
        "SELECT id FROM bookings WHERE application_id = ? AND status IN ('pending', 'confirmed')",
        data.applicationId
      );
      if (duplicateByApplication) throw new Error("Duplicate active booking for this application");

      if (bookingSessionId != null) {
        const duplicateBySession = await this.repo.first(
          "SELECT id FROM bookings WHERE resident_id = ? AND academic_session_id = ? AND status IN ('pending', 'confirmed')",
          application.resident_id,
          bookingSessionId
        );
        if (duplicateBySession) throw new Error("Duplicate active booking");
      }

      const duplicateByLease = await this.repo.first(
        "SELECT id FROM bookings WHERE resident_id = ? AND lease_period_id = ? AND status IN ('pending', 'confirmed')",
        application.resident_id,
        data.leasePeriodId
      );
      if (duplicateByLease) throw new Error("Duplicate active booking for this lease period");

      const bookingNumber = await this.repo.allocateBookingNumber();
      try {
        const res = await this.repo.run(
          `INSERT INTO bookings (
             resident_id, academic_session_id, application_id, booking_number, status,
             total_amount_minor, currency, expires_at, priced_room_id, priced_room_rate_id,
             lease_period_id, lease_kind, starts_on, ends_on, maintenance_fee_minor,
             payment_requirement_type, payment_fixed_amount_minor, payment_percentage_basis_points,
             partial_payment_authorized, prior_booking_id, override_reason, approved_occupancy_capacity, approved_room_type_id, pricing_rate_card_id
           ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
          application.resident_id,
          bookingSessionId,
          data.applicationId,
          bookingNumber,
          agreedAmount,
          String(rateCard.currency ?? "GHS"),
          data.expiresAt ?? null,
          data.roomId ?? null,
          data.leasePeriodId,
          approvedKind,
          startsOn,
          endsOn,
          maintenanceFeeMinor,
          paymentRequirementType,
          data.paymentFixedAmountMinor ?? null,
          data.paymentPercentageBasisPoints ?? null,
          data.priorBookingId ?? null,
          overrideReason, occupancy, data.roomTypeId ?? null, Number(rateCard.id)
        );
        const bookingId = Number(res.meta.last_row_id);
        await this.repo.audit(actor.id, actor.staffId, "admin.booking.agreement_create", "booking", bookingId, {
          bookingNumber,
          applicationId: data.applicationId,
          residentId: Number(application.resident_id),
          roomId: data.roomId,
          pricingPath: "lease_rate_card",
          requestedLeaseKind: application.lease_kind ?? null,
          approvedLeaseKind: approvedKind,
          leasePeriodId: data.leasePeriodId,
          academicSessionId: bookingSessionId,
          rateCardId: Number(rateCard.id),
          occupancyCapacity: occupancy,
          defaultAmountMinor: defaultAmount,
          agreedAccommodationAmountMinor: agreedAmount,
          maintenanceFeeMinor,
          creationOverride,
          overrideReason
          // never include Ghana Card number, documents, OTP, or tokens
        });
        return this.getBookingAgreement(bookingId);
      } catch (error) {
        const msg = String((error as Error).message);
        if (msg.includes("booking_number") && attempt < 2) continue;
        if (msg.includes("UNIQUE") || msg.includes("one_active")) throw new Error("Duplicate active booking");
        throw error;
      }
    }
    throw new Error("Unable to create booking with unique booking number");
  }

  /**
   * Management override of agreement terms before financial lock.
   * Lock: any verified payment OR booking status not pending → reject material changes.
   * Material financial fields: total_amount_minor (accommodation), maintenance_fee_minor.
   */
  async overrideBookingAgreementTerms(actor: AuthUser, id: number, data: {
    totalAmountMinor?: number;
    maintenanceFeeMinor?: number | null;
    startsOn?: string | null;
    endsOn?: string | null;
    paymentRequirementType?: string | null;
    paymentFixedAmountMinor?: number | null;
    paymentPercentageBasisPoints?: number | null;
    overrideReason: string;
  }) {
    const reason = data.overrideReason?.trim();
    if (!reason) throw new Error("Override reason is required");

    const booking = await this.get("bookings", id) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");

    const status = String(booking.status);
    if (status !== "pending") {
      throw new Error("Booking agreement is locked after confirmation; post-lock amendments belong to a later stage");
    }

    const verified = await this.repo.first<{ verified_count: number }>(
      "SELECT COUNT(*) AS verified_count FROM payments WHERE booking_id = ? AND status = 'verified'",
      id
    );
    if (Number(verified?.verified_count ?? 0) > 0) {
      throw new Error("Booking agreement is financially locked after verified payments exist");
    }

    const financialChange =
      (data.totalAmountMinor !== undefined && data.totalAmountMinor !== Number(booking.total_amount_minor)) ||
      (data.maintenanceFeeMinor !== undefined &&
        Number(data.maintenanceFeeMinor ?? 0) !== Number(booking.maintenance_fee_minor ?? 0));

    if (financialChange && !reason) {
      throw new Error("Override reason is required for material financial overrides");
    }

    const nextTotal = data.totalAmountMinor ?? Number(booking.total_amount_minor);
    if (!Number.isInteger(nextTotal) || nextTotal <= 0) {
      throw new Error("Invalid accommodation amount: must be a positive integer");
    }
    const nextMaintenance = data.maintenanceFeeMinor === undefined
      ? (booking.maintenance_fee_minor == null ? null : Number(booking.maintenance_fee_minor))
      : data.maintenanceFeeMinor;
    if (nextMaintenance != null && (!Number.isInteger(nextMaintenance) || nextMaintenance < 0)) {
      throw new Error("Invalid maintenance fee: must be an integer >= 0");
    }

    const nextStarts = data.startsOn === undefined
      ? (booking.starts_on == null ? null : String(booking.starts_on))
      : data.startsOn;
    const nextEnds = data.endsOn === undefined
      ? (booking.ends_on == null ? null : String(booking.ends_on))
      : data.endsOn;
    if (nextStarts && nextEnds && nextStarts > nextEnds) {
      throw new Error("Invalid agreement dates: starts_on must be <= ends_on");
    }

    let nextPayType = data.paymentRequirementType === undefined
      ? (booking.payment_requirement_type as string | null)
      : data.paymentRequirementType;
    if (nextPayType != null && !isBookingPaymentRequirementType(nextPayType)) {
      throw new Error("Invalid payment requirement type");
    }
    const nextFixed = data.paymentFixedAmountMinor === undefined
      ? (booking.payment_fixed_amount_minor == null ? null : Number(booking.payment_fixed_amount_minor))
      : data.paymentFixedAmountMinor;
    const nextPct = data.paymentPercentageBasisPoints === undefined
      ? (booking.payment_percentage_basis_points == null ? null : Number(booking.payment_percentage_basis_points))
      : data.paymentPercentageBasisPoints;

    const changedFields: string[] = [];
    if (data.totalAmountMinor !== undefined && data.totalAmountMinor !== Number(booking.total_amount_minor)) {
      changedFields.push("total_amount_minor");
    }
    if (data.maintenanceFeeMinor !== undefined &&
        Number(data.maintenanceFeeMinor ?? 0) !== Number(booking.maintenance_fee_minor ?? 0)) {
      changedFields.push("maintenance_fee_minor");
    }
    if (data.startsOn !== undefined && data.startsOn !== booking.starts_on) changedFields.push("starts_on");
    if (data.endsOn !== undefined && data.endsOn !== booking.ends_on) changedFields.push("ends_on");
    if (data.paymentRequirementType !== undefined && data.paymentRequirementType !== booking.payment_requirement_type) {
      changedFields.push("payment_requirement_type");
    }
    if (data.paymentFixedAmountMinor !== undefined) changedFields.push("payment_fixed_amount_minor");
    if (data.paymentPercentageBasisPoints !== undefined) changedFields.push("payment_percentage_basis_points");

    if (changedFields.length === 0) {
      throw new Error("No agreement fields changed");
    }

    // Keep partial_payment_authorized aligned when payment requirement type changes via terms override.
    const nextPartial = nextPayType != null && nextPayType !== "full" ? 1 : 0;
    if (nextPartial !== (Number(booking.partial_payment_authorized ?? 0) === 1 ? 1 : 0)) {
      changedFields.push("partial_payment_authorized");
    }

    await this.repo.run(
      `UPDATE bookings SET
         total_amount_minor = ?,
         maintenance_fee_minor = ?,
         starts_on = ?,
         ends_on = ?,
         payment_requirement_type = ?,
         payment_fixed_amount_minor = ?,
         payment_percentage_basis_points = ?,
         partial_payment_authorized = ?,
         override_reason = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      nextTotal,
      nextMaintenance,
      nextStarts,
      nextEnds,
      nextPayType,
      nextFixed,
      nextPct,
      nextPartial,
      reason,
      id
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.booking.terms_override", "booking", id, {
      changedFields,
      financialChange,
      // do not dump full amounts in audit if avoidable; include before/after for financial keys only
      before: {
        total_amount_minor: Number(booking.total_amount_minor),
        maintenance_fee_minor: booking.maintenance_fee_minor == null ? null : Number(booking.maintenance_fee_minor)
      },
      after: {
        total_amount_minor: nextTotal,
        maintenance_fee_minor: nextMaintenance
      }
    });
    return this.getBookingAgreement(id);
  }

  /**
   * Stage 2L-J: management-controlled per-agreement payment POLICY (schedule/permission).
   * Does NOT change agreed accommodation price or maintenance fee snapshots.
   * Allowed after verified payments (unlike material price overrides).
   * RBAC: callers must enforce admin:write (Super Admin / Manager).
   */
  async setBookingPaymentPolicy(actor: AuthUser, id: number, data: {
    partialPaymentAuthorized: boolean;
    paymentRequirementType?: string | null;
    paymentFixedAmountMinor?: number | null;
    paymentPercentageBasisPoints?: number | null;
    reason: string;
  }) {
    const reason = data.reason?.trim();
    if (!reason) throw new Error("Payment policy reason is required");

    const booking = await this.get("bookings", id) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");

    const status = String(booking.status);
    if (status === "cancelled" || status === "archived" || status === "expired") {
      throw new Error("Cannot change payment policy on a closed booking");
    }

    const previousAuthorized = Number(booking.partial_payment_authorized ?? 0) === 1 ? 1 : 0;
    const previousType = (booking.payment_requirement_type as string | null) ?? null;
    const previousFixed = booking.payment_fixed_amount_minor == null ? null : Number(booking.payment_fixed_amount_minor);
    const previousPct = booking.payment_percentage_basis_points == null ? null : Number(booking.payment_percentage_basis_points);

    let nextAuthorized: 0 | 1 = data.partialPaymentAuthorized ? 1 : 0;
    let nextType: string | null;
    let nextFixed: number | null;
    let nextPct: number | null;

    if (nextAuthorized === 0) {
      nextType = "full";
      nextFixed = null;
      nextPct = null;
    } else {
      nextType = data.paymentRequirementType ?? previousType;
      if (nextType == null || nextType === "full") {
        throw new Error("Partial payment requires payment requirement type fixed or percentage");
      }
      if (!isBookingPaymentRequirementType(nextType) || nextType === "full") {
        throw new Error("Invalid payment requirement type for partial authorization");
      }
      if (nextType === "fixed") {
        nextFixed = data.paymentFixedAmountMinor !== undefined
          ? data.paymentFixedAmountMinor
          : previousFixed;
        nextPct = null;
        if (nextFixed == null || !Number.isInteger(nextFixed) || nextFixed <= 0) {
          throw new Error("Fixed arrangement amount must be a positive integer");
        }
        const obligation = agreementObligationMinor(booking);
        if (nextFixed > obligation) {
          throw new Error("Fixed arrangement amount cannot exceed agreement obligation");
        }
      } else {
        nextPct = data.paymentPercentageBasisPoints !== undefined
          ? data.paymentPercentageBasisPoints
          : previousPct;
        nextFixed = null;
        if (nextPct == null || !Number.isInteger(nextPct) || nextPct <= 0 || nextPct > 10000) {
          throw new Error("Percentage arrangement must be between 1 and 10000 basis points");
        }
      }
    }

    // Safety: revoking partial when verified payments already exist is allowed —
    // verified rows stay authoritative; remaining balance becomes full-payment due.
    // Enabling partial after verified payments is also allowed (schedule/permission only).

    if (
      nextAuthorized === previousAuthorized
      && nextType === previousType
      && nextFixed === previousFixed
      && nextPct === previousPct
    ) {
      throw new Error("No payment policy fields changed");
    }

    await this.repo.run(
      `UPDATE bookings SET
         partial_payment_authorized = ?,
         payment_requirement_type = ?,
         payment_fixed_amount_minor = ?,
         payment_percentage_basis_points = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      nextAuthorized,
      nextType,
      nextFixed,
      nextPct,
      id
    );

    await this.repo.audit(actor.id, actor.staffId, "admin.booking.payment_policy_change", "booking", id, {
      previous: {
        partial_payment_authorized: previousAuthorized,
        payment_requirement_type: previousType,
        payment_fixed_amount_minor: previousFixed,
        payment_percentage_basis_points: previousPct
      },
      next: {
        partial_payment_authorized: nextAuthorized,
        payment_requirement_type: nextType,
        payment_fixed_amount_minor: nextFixed,
        payment_percentage_basis_points: nextPct
      },
      reason
      // never include Ghana Card, OTP, tokens, or slip contents
    });

    return this.getBookingAgreement(id);
  }

  /**
   * Stage 2L-K RENEWAL: create a NEW booking linked via prior_booking_id.
   * Old agreement is never mutated. application_id is NULL (management-created;
   * does not share/reuse the prior application due to one-active-per-application).
   * Full payment default; no payment/partial carry-forward; no auto allocation.
   */
  async renewBooking(actor: AuthUser, priorBookingId: number, data: {
    roomId: number;
    leasePeriodId: number;
    occupancyCapacity?: number;
    maintenanceFeeMinor?: number | null;
    agreedAmountMinor?: number | null;
    overrideReason?: string | null;
    startsOn?: string | null;
    endsOn?: string | null;
    expiresAt?: string | null;
    reason?: string | null;
  }) {
    const prior = await this.get("bookings", priorBookingId) as Record<string, unknown> | null;
    if (!prior) throw new Error("Prior booking not found");
    const priorStatus = String(prior.status);
    const eligible = new Set(["pending", "confirmed", "completed"]);
    if (!eligible.has(priorStatus)) {
      throw new Error("Prior agreement is not eligible for renewal");
    }
    if (priorBookingId === Number(prior.prior_booking_id)) {
      throw new Error("Invalid prior booking reference");
    }

    // Reject renewal cycles in the ancestry of the chosen prior (defensive).
    const seen = new Set<number>([priorBookingId]);
    let walkId = prior.prior_booking_id == null ? null : Number(prior.prior_booking_id);
    let depth = 0;
    while (walkId != null && depth < 50) {
      if (seen.has(walkId)) throw new Error("Renewal cycle detected in prior booking chain");
      seen.add(walkId);
      const node = await this.get("bookings", walkId) as Record<string, unknown> | null;
      walkId = node?.prior_booking_id == null ? null : Number(node.prior_booking_id);
      depth += 1;
    }

    const period = await this.get("lease_periods", data.leasePeriodId) as Record<string, unknown> | null;
    if (!period) throw new Error("Lease period not found");
    if (!isLeaseKind(period.kind)) throw new Error("Invalid lease kind on lease period");
    const approvedKind = period.kind as LeaseKind;

    let bookingSessionId: number | null = null;
    if (approvedKind === "academic_calendar") {
      bookingSessionId = period.academic_session_id == null ? null : Number(period.academic_session_id);
    } else {
      bookingSessionId = null;
    }

    const room = await this.get("rooms", data.roomId) as Record<string, unknown> | null;
    if (!room) throw new Error("Room not found");
    await this.assertResidentRoomGenderEligible(prior.resident_id, data.roomId);
    const occupancy = data.occupancyCapacity ?? Number(room.capacity);
    if (!isRateCardOccupancyCapacity(occupancy)) {
      throw new Error("Invalid occupancy capacity: only 1, 2, or 4 are supported");
    }
    if (Number(room.capacity) !== occupancy) {
      throw new Error("Occupancy capacity must match the room's configured capacity");
    }

    let rateCard: Record<string, unknown>;
    try {
      rateCard = await this.resolveActiveRateCard(data.leasePeriodId, occupancy);
    } catch (error) {
      const msg = String((error as Error).message);
      if (msg.includes("Active rate card not found")) {
        throw new Error("No active rate configured for the selected lease period and room occupancy");
      }
      throw error;
    }
    const defaultAmount = Number(rateCard.amount_minor);
    const startsOn = (data.startsOn ?? String(period.starts_on)).slice(0, 10);
    const endsOn = (data.endsOn ?? String(period.ends_on)).slice(0, 10);
    if (startsOn > endsOn) throw new Error("Invalid agreement dates: starts_on must be <= ends_on");

    // Date overlap with prior agreement: reject by default (do not silently shorten prior).
    const priorStarts = prior.starts_on == null ? null : String(prior.starts_on).slice(0, 10);
    const priorEnds = prior.ends_on == null ? null : String(prior.ends_on).slice(0, 10);
    if (priorStarts) {
      const overlaps = allocationIntervalsOverlap(priorStarts, priorEnds, startsOn, endsOn);
      if (overlaps) {
        throw new Error("Renewal dates overlap the prior agreement; choose non-overlapping dates or use extension");
      }
    }

    // Maintenance is independent — never auto-copy prior maintenance.
    const maintenanceFeeMinor = data.maintenanceFeeMinor ?? 0;
    if (!Number.isInteger(maintenanceFeeMinor) || maintenanceFeeMinor < 0) {
      throw new Error("Invalid maintenance fee: must be an integer >= 0");
    }

    let agreedAmount = defaultAmount;
    let overrideReason: string | null = null;
    let creationOverride = false;
    if (data.agreedAmountMinor != null && data.agreedAmountMinor !== defaultAmount) {
      const reason = data.overrideReason?.trim() ?? "";
      if (!reason) throw new Error("Override reason is required when agreed amount differs from the active rate card");
      if (!Number.isInteger(data.agreedAmountMinor) || data.agreedAmountMinor <= 0) {
        throw new Error("Invalid accommodation amount: must be a positive integer");
      }
      agreedAmount = data.agreedAmountMinor;
      overrideReason = reason;
      creationOverride = true;
    }

    const residentId = Number(prior.resident_id);

    if (bookingSessionId != null) {
      const duplicateBySession = await this.repo.first(
        "SELECT id FROM bookings WHERE resident_id = ? AND academic_session_id = ? AND status IN ('pending', 'confirmed')",
        residentId,
        bookingSessionId
      );
      if (duplicateBySession) throw new Error("Duplicate active booking");
    }

    const duplicateByLease = await this.repo.first(
      "SELECT id FROM bookings WHERE resident_id = ? AND lease_period_id = ? AND status IN ('pending', 'confirmed')",
      residentId,
      data.leasePeriodId
    );
    if (duplicateByLease) throw new Error("Duplicate active booking for this lease period");

    const auditReason = data.reason?.trim() || overrideReason || "Management renewal";

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const bookingNumber = await this.repo.allocateBookingNumber();
      try {
        const res = await this.repo.run(
          `INSERT INTO bookings (
             resident_id, academic_session_id, application_id, booking_number, status,
             total_amount_minor, currency, expires_at, priced_room_id, priced_room_rate_id,
             lease_period_id, lease_kind, starts_on, ends_on, maintenance_fee_minor,
             payment_requirement_type, payment_fixed_amount_minor, payment_percentage_basis_points,
             partial_payment_authorized, prior_booking_id, override_reason
           ) VALUES (?, ?, NULL, ?, 'pending', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 'full', NULL, NULL, 0, ?, ?)`,
          residentId,
          bookingSessionId,
          bookingNumber,
          agreedAmount,
          String(rateCard.currency ?? "GHS"),
          data.expiresAt ?? null,
          data.roomId,
          data.leasePeriodId,
          approvedKind,
          startsOn,
          endsOn,
          maintenanceFeeMinor,
          priorBookingId,
          overrideReason
        );
        const bookingId = Number(res.meta.last_row_id);
        await this.repo.audit(actor.id, actor.staffId, "admin.booking.renewal", "booking", bookingId, {
          priorBookingId,
          newBookingId: bookingId,
          bookingNumber,
          residentId,
          roomId: data.roomId,
          leasePeriodId: data.leasePeriodId,
          approvedLeaseKind: approvedKind,
          academicSessionId: bookingSessionId,
          startsOn,
          endsOn,
          rateCardId: Number(rateCard.id),
          defaultAmountMinor: defaultAmount,
          agreedAccommodationAmountMinor: agreedAmount,
          maintenanceFeeMinor,
          creationOverride,
          overrideReason,
          reason: auditReason,
          partialPaymentAuthorized: 0,
          applicationId: null
          // never include Ghana Card, OTP, tokens
        });
        return this.getBookingAgreement(bookingId);
      } catch (error) {
        const msg = String((error as Error).message);
        if (msg.includes("booking_number") && attempt < 2) continue;
        if (msg.includes("UNIQUE") || msg.includes("one_active")) throw new Error("Duplicate active booking");
        throw error;
      }
    }
    throw new Error("Unable to create renewal with unique booking number");
  }

  /**
   * Stage 2L-K EXTENSION: same agreement, management extends ends_on.
   * Financial change is explicit (no silent day-based pro-rating).
   * Verified payments preserved; unsafe obligation reduction rejected.
   * Active allocation may be extended only after date-overlap validation.
   */
  async extendBookingAgreement(actor: AuthUser, id: number, data: {
    endsOn: string;
    totalAmountMinor?: number;
    maintenanceFeeMinor?: number | null;
    reason: string;
    extendAllocation?: boolean;
  }) {
    const reason = data.reason?.trim();
    if (!reason) throw new Error("Extension reason is required");
    const newEndsOn = data.endsOn.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newEndsOn)) throw new Error("Invalid end date");

    const booking = await this.get("bookings", id) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    const status = String(booking.status);
    if (status === "cancelled" || status === "archived" || status === "expired") {
      throw new Error("Cannot extend a closed booking");
    }
    if (status !== "pending" && status !== "confirmed" && status !== "completed") {
      throw new Error("Agreement is not eligible for extension");
    }

    const oldEndsOn = booking.ends_on == null ? null : String(booking.ends_on).slice(0, 10);
    const startsOn = booking.starts_on == null ? null : String(booking.starts_on).slice(0, 10);
    if (!oldEndsOn) throw new Error("Agreement has no end date to extend");
    if (newEndsOn <= oldEndsOn) throw new Error("New end date must be after the current end date");
    if (startsOn && newEndsOn < startsOn) throw new Error("Invalid agreement dates: starts_on must be <= ends_on");
    // Extending occupancy of a single-gender room requires an eligible resident (before any write).
    await this.assertResidentRoomGenderEligible(booking.resident_id, booking.priced_room_id);

    const oldTotal = Number(booking.total_amount_minor);
    const oldMaintenance = booking.maintenance_fee_minor == null ? null : Number(booking.maintenance_fee_minor);
    const nextTotal = data.totalAmountMinor !== undefined ? data.totalAmountMinor : oldTotal;
    if (!Number.isInteger(nextTotal) || nextTotal <= 0) {
      throw new Error("Invalid accommodation amount: must be a positive integer");
    }
    const nextMaintenance = data.maintenanceFeeMinor === undefined
      ? oldMaintenance
      : data.maintenanceFeeMinor;
    if (nextMaintenance != null && (!Number.isInteger(nextMaintenance) || nextMaintenance < 0)) {
      throw new Error("Invalid maintenance fee: must be an integer >= 0");
    }

    const verifiedRow = await this.repo.first<{ verified_paid_minor: number }>(
      "SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_paid_minor FROM payments WHERE booking_id = ? AND status = 'verified'",
      id
    );
    const verifiedPaid = Number(verifiedRow?.verified_paid_minor ?? 0);
    const nextObligation = nextTotal + Number(nextMaintenance ?? 0);
    if (nextObligation < verifiedPaid) {
      throw new Error("Extension would reduce obligation below verified payments");
    }

    const activeAllocation = await this.repo.first<Record<string, unknown>>(
      "SELECT * FROM allocations WHERE booking_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      id
    );
    const shouldExtendAllocation = data.extendAllocation !== false && activeAllocation != null;
    let allocationExtended = false;

    // Update agreement first, then validate + extend allocation against the new window.
    // On allocation conflict, roll back the agreement so commercial + physical stay consistent.
    await this.repo.run(
      `UPDATE bookings SET
         ends_on = ?,
         total_amount_minor = ?,
         maintenance_fee_minor = ?,
         override_reason = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      newEndsOn,
      nextTotal,
      nextMaintenance,
      reason,
      id
    );

    if (shouldExtendAllocation && activeAllocation) {
      // Re-validate against the updated agreement window.
      try {
        await this.validateAllocation({
          bookingId: id,
          residentId: Number(booking.resident_id),
          academicSessionId: booking.academic_session_id == null ? null : Number(booking.academic_session_id),
          bedId: Number(activeAllocation.bed_id),
          startsOn: String(activeAllocation.starts_on).slice(0, 10),
          endsOn: newEndsOn,
          allowCrossRoom: false,
          ignoreAllocationId: Number(activeAllocation.id),
        });
      } catch (error) {
        // Roll back agreement extension to keep commercial + physical consistent.
        await this.repo.run(
          `UPDATE bookings SET
             ends_on = ?,
             total_amount_minor = ?,
             maintenance_fee_minor = ?,
             override_reason = ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
          oldEndsOn,
          oldTotal,
          oldMaintenance,
          booking.override_reason ?? null,
          id
        );
        throw error;
      }
      await this.repo.run(
        `UPDATE allocations SET ends_on = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'active'`,
        newEndsOn,
        Number(activeAllocation.id)
      );
      allocationExtended = true;
      await this.repo.audit(actor.id, actor.staffId, "admin.allocation.extend", "allocation", Number(activeAllocation.id), {
        bookingId: id,
        oldEndsOn: activeAllocation.ends_on == null ? null : String(activeAllocation.ends_on),
        newEndsOn,
        bedId: Number(activeAllocation.bed_id),
        reason
      });
    }

    await this.repo.audit(actor.id, actor.staffId, "admin.booking.extension", "booking", id, {
      oldEndsOn,
      newEndsOn,
      before: {
        total_amount_minor: oldTotal,
        maintenance_fee_minor: oldMaintenance
      },
      after: {
        total_amount_minor: nextTotal,
        maintenance_fee_minor: nextMaintenance
      },
      verifiedPaidMinor: verifiedPaid,
      allocationExtended,
      activeAllocationId: activeAllocation ? Number(activeAllocation.id) : null,
      reason
    });

    return this.getBookingAgreement(id);
  }

  /**
   * Stage 2L-K Path B cross-room transfer: update agreement room truth, then transfer allocation.
   * Same-room bed transfer remains on transferAllocation. Commercial amount change is explicit.
   * RBAC: callers must enforce admin:write.
   */
  async crossRoomTransferAllocation(actor: AuthUser, allocationId: number, data: {
    destinationBedId: number;
    startsOn: string;
    endsOn?: string | null;
    notes?: string | null;
    reason: string;
    agreedAmountMinor?: number;
    maintenanceFeeMinor?: number | null;
  }) {
    const reason = data.reason?.trim();
    if (!reason) throw new Error("Cross-room transfer reason is required");

    const allocation = await this.get("allocations", allocationId) as Record<string, unknown> | null;
    if (!allocation) throw new Error("Allocation not found");
    if (allocation.status !== "active") throw new Error("Invalid workflow transition");
    const bookingId = Number(allocation.booking_id);
    const booking = await this.get("bookings", bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    if (String(booking.status) !== "confirmed") throw new Error("Booking is not eligible for allocation");

    const sourceBed = await this.repo.first<{ room_id: number }>("SELECT room_id FROM beds WHERE id = ?", allocation.bed_id);
    const destBed = await this.repo.first<{ room_id: number; status: string }>("SELECT room_id, status FROM beds WHERE id = ?", data.destinationBedId);
    if (!sourceBed || !destBed) throw new Error("Bed not found");
    if (Number(sourceBed.room_id) === Number(destBed.room_id)) {
      throw new Error("Destination bed is in the same room; use same-room transfer");
    }
    // Fail before the agreement room is rewritten (validateAllocation re-checks the same rule).
    await this.assertResidentRoomGenderEligible(allocation.resident_id, destBed.room_id);

    const transferStarts = data.startsOn.slice(0, 10);
    const oldStarts = String(allocation.starts_on).slice(0, 10);
    if (transferStarts <= oldStarts) throw new Error("Transfer date must be after the current allocation start");
    const closedEndsOn = dayBeforeIsoDate(transferStarts);

    let endsOn = data.endsOn === undefined ? null : data.endsOn;
    if ((endsOn == null || endsOn === "") && booking.ends_on != null && String(booking.ends_on) !== "") {
      endsOn = String(booking.ends_on);
    }

    const oldRoomId = booking.priced_room_id == null ? null : Number(booking.priced_room_id);
    const newRoomId = Number(destBed.room_id);
    const oldTotal = Number(booking.total_amount_minor);
    const oldMaintenance = booking.maintenance_fee_minor == null ? null : Number(booking.maintenance_fee_minor);
    const nextTotal = data.agreedAmountMinor !== undefined ? data.agreedAmountMinor : oldTotal;
    if (!Number.isInteger(nextTotal) || nextTotal <= 0) {
      throw new Error("Invalid accommodation amount: must be a positive integer");
    }
    const nextMaintenance = data.maintenanceFeeMinor === undefined ? oldMaintenance : data.maintenanceFeeMinor;
    if (nextMaintenance != null && (!Number.isInteger(nextMaintenance) || nextMaintenance < 0)) {
      throw new Error("Invalid maintenance fee: must be an integer >= 0");
    }

    const verifiedRow = await this.repo.first<{ verified_paid_minor: number }>(
      "SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_paid_minor FROM payments WHERE booking_id = ? AND status = 'verified'",
      bookingId
    );
    const verifiedPaid = Number(verifiedRow?.verified_paid_minor ?? 0);
    const nextObligation = nextTotal + Number(nextMaintenance ?? 0);
    if (nextObligation < verifiedPaid) {
      throw new Error("Transfer would reduce obligation below verified payments");
    }

    const commercialChange = nextTotal !== oldTotal || Number(nextMaintenance ?? 0) !== Number(oldMaintenance ?? 0);

    // Update agreement room truth first so validateAllocation accepts the destination bed.
    await this.repo.run(
      `UPDATE bookings SET
         priced_room_id = ?,
         total_amount_minor = ?,
         maintenance_fee_minor = ?,
         override_reason = CASE WHEN ? = 1 THEN ? ELSE override_reason END,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      newRoomId,
      nextTotal,
      nextMaintenance,
      commercialChange ? 1 : 0,
      commercialChange ? reason : null,
      bookingId
    );

    const sessionId = allocation.academic_session_id == null ? null : Number(allocation.academic_session_id);
    try {
      await this.validateAllocation({
        bookingId,
        residentId: Number(allocation.resident_id),
        academicSessionId: sessionId,
        bedId: data.destinationBedId,
        startsOn: transferStarts,
        endsOn,
        allowCrossRoom: false,
        ignoreAllocationId: allocationId,
      });
    } catch (error) {
      // Roll back agreement room/amount to avoid DAISY booking + ROSE allocation contradiction.
      await this.repo.run(
        `UPDATE bookings SET
           priced_room_id = ?,
           total_amount_minor = ?,
           maintenance_fee_minor = ?,
           override_reason = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
        oldRoomId,
        oldTotal,
        oldMaintenance,
        booking.override_reason ?? null,
        bookingId
      );
      throw error;
    }

    await this.repo.run(
      "UPDATE allocations SET status = 'transferred', ends_on = ?, released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'active'",
      closedEndsOn,
      allocationId
    );
    const res = await this.repo.run(
      "INSERT INTO allocations (booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on, assigned_by_staff_id, notes) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)",
      bookingId,
      allocation.resident_id,
      sessionId,
      data.destinationBedId,
      transferStarts,
      endsOn,
      actor.staffId,
      data.notes ?? null
    );
    const newAllocationId = Number(res.meta.last_row_id);
    await this.repo.audit(actor.id, actor.staffId, "admin.allocation.cross_room_transfer", "allocation", newAllocationId, {
      bookingId,
      fromAllocationId: allocationId,
      fromBedId: Number(allocation.bed_id),
      toBedId: data.destinationBedId,
      fromRoomId: oldRoomId,
      toRoomId: newRoomId,
      startsOn: transferStarts,
      endsOn,
      closedPriorEndsOn: closedEndsOn,
      commercialChange,
      before: { total_amount_minor: oldTotal, maintenance_fee_minor: oldMaintenance },
      after: { total_amount_minor: nextTotal, maintenance_fee_minor: nextMaintenance },
      verifiedPaidMinor: verifiedPaid,
      reason
    });
    return {
      allocation: await this.get("allocations", newAllocationId),
      agreement: await this.getBookingAgreement(bookingId)
    };
  }

  async createResident(actor: AuthUser, data: {
    email?: string | null;
    phone?: string | null;
    displayName: string;
    /** Optional; derived from institution when omitted. Must not conflict with Institution/Other. */
    residentKind?: string | null;
    institutionId?: number | null;
    studentId?: string | null;
    /** Required for Other (null institution). Never stored in student_id. */
    ghanaCardNumber?: string | null;
    firstName: string;
    lastName: string;
    gender?: string | null;
    status?: string;
  }) {
    const institutionId = data.institutionId ?? null;
    const studentId = data.studentId?.trim() ? data.studentId.trim() : null;
    const ghanaCardNumber = normalizeGhanaCardNumber(data.ghanaCardNumber);
    if (data.residentKind != null && data.residentKind !== "" && !isResidentKind(data.residentKind)) {
      throw new Error("Invalid resident kind");
    }
    const kindRaw = assertResidentIdentityFields({
      kind: data.residentKind && isResidentKind(data.residentKind) ? data.residentKind : deriveResidentKind(institutionId),
      institutionId,
      studentId,
      ghanaCardNumber,
    });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const residentCode = await this.repo.allocateResidentCode();
      try {
        // D1 executes a batch sequentially in one SQLite transaction. Keep the
        // dependent insert in that transaction: uniqueness races must roll back
        // the new user too, not leave an orphan after a rejected registration.
        const [, res] = await this.repo.batch([
          {
            sql: "INSERT INTO users (email, phone, display_name, user_type, status) VALUES (?, ?, ?, 'resident', 'active')",
            binds: [data.email ?? null, data.phone ?? null, data.displayName],
          },
          {
            sql: "INSERT INTO residents (user_id, institution_id, resident_code, student_id, first_name, last_name, gender, status, resident_kind, ghana_card_number) VALUES (last_insert_rowid(), ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            binds: [institutionId, residentCode, studentId, data.firstName,
              data.lastName, data.gender ?? null, data.status ?? "applicant",
              kindRaw, ghanaCardNumber],
          },
        ]);
        // Never put Ghana Card number in audit metadata.
        await this.repo.audit(actor.id, actor.staffId, "admin.resident.create", "resident", res.meta.last_row_id, {
          residentCode,
          residentKind: kindRaw,
          institutionPath: institutionId == null ? "other" : "listed",
          hasGhanaCardNumber: Boolean(ghanaCardNumber),
        });
        return this.getResident(Number(res.meta.last_row_id));
      } catch (error) {
        const message = String((error as Error).message);
        if (message.includes("resident_code") && attempt < 2) continue;
        if (message.includes("ghana_card_number") || message.includes("idx_residents_ghana_card_number")) {
          throw new Error("Ghana Card number already registered");
        }
        throw error;
      }
    }

    throw new Error("Unable to create resident with unique resident code");
  }

  /** List residents with Ghana Card numbers masked (never raw). Status and totals cover the full set. */
  async listResidents(limit: number, offset: number, search?: string, status?: string | null) {
    const allowed = ["prospect", "applicant", "resident", "past_resident", "suspended", "archived"];
    if (status && status !== "all" && !allowed.includes(status)) throw new Error("Invalid resident status");
    const where: string[] = [];
    const binds: unknown[] = [];
    const term = search?.trim();
    if (term) {
      where.push("(first_name LIKE ? OR last_name LIKE ? OR student_id LIKE ? OR resident_code LIKE ?)");
      binds.push(`%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`);
    }
    if (status && status !== "all") {
      where.push("status = ?");
      binds.push(status);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = await this.repo.first<{ total: number }>(`SELECT COUNT(*) AS total FROM residents ${clause}`, ...binds);
    const rows = await this.repo.all<Record<string, unknown>>(`SELECT * FROM residents ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, ...binds, limit, offset);
    const grouped = await this.repo.all<{ status: string; count: number }>("SELECT status, COUNT(*) AS count FROM residents GROUP BY status");
    const counts: Record<string, number> = { total: 0 };
    for (const row of grouped.results ?? []) {
      const count = Number(row.count ?? 0);
      if (!row.status || !Number.isFinite(count)) continue;
      counts[String(row.status)] = count;
      counts.total += count;
    }
    const results = (rows.results ?? []).map((row) => presentResidentRow(row));
    const ids = results.map((row) => Number(row.id)).filter((id) => Number.isInteger(id) && id > 0);
    const nests = await this.residentStaySummaries(ids);
    return {
      results: results.map((row) => ({ ...row, nest: nests.get(Number(row.id)) ?? { placement: null, verifiedPayments: 0, awaitingMinor: 0 } })),
      total: Number(totalRow?.total ?? results.length),
      counts
    };
  }

  /** One query for the current page. Does not include names, phones, or document numbers. */
  private async residentStaySummaries(ids: number[]) {
    const nests = new Map<number, { placement: string | null; verifiedPayments: number; awaitingMinor: number }>();
    if (!ids.length) return nests;
    const marks = ids.map(() => "?").join(", ");
    const rows = await this.repo.all<{ resident_id: number; room_code: string | null; bed_code: string | null; verified_payments: number; awaiting_minor: number }>(`
      SELECT r.id AS resident_id,
        rm.room_code,
        b.bed_code,
        (SELECT COUNT(*) FROM payments p WHERE p.resident_id = r.id AND p.status = 'verified') AS verified_payments,
        (SELECT COALESCE(SUM(p.amount_minor), 0) FROM payments p WHERE p.resident_id = r.id AND p.status IN ('pending', 'submitted')) AS awaiting_minor
      FROM residents r
      LEFT JOIN allocations a ON a.resident_id = r.id AND a.status = 'active'
      LEFT JOIN beds b ON b.id = a.bed_id
      LEFT JOIN rooms rm ON rm.id = b.room_id
      WHERE r.id IN (${marks})
    `, ...ids);
    for (const row of rows.results ?? []) {
      const placement = row.room_code ? `${row.room_code}${row.bed_code ? ` / ${row.bed_code}` : ""}` : null;
      nests.set(Number(row.resident_id), {
        placement,
        verifiedPayments: Number(row.verified_payments ?? 0),
        awaitingMinor: Number(row.awaiting_minor ?? 0)
      });
    }
    return nests;
  }

  async listRoomsFiltered(limit: number, offset: number, search?: string | null, status?: string | null, genderPolicy?: string | null) {
    const statuses = ["available", "maintenance", "inactive", "archived"];
    const genders = ["female", "male", "any"];
    if (status && status !== "all" && !statuses.includes(status)) throw new Error("Invalid room status");
    if (genderPolicy && genderPolicy !== "all" && !genders.includes(genderPolicy)) throw new Error("Invalid gender policy");
    const where: string[] = [];
    const binds: unknown[] = [];
    const term = search?.trim();
    if (term) {
      where.push("(room_code LIKE ? OR room_name LIKE ?)");
      binds.push(`%${term}%`, `%${term}%`);
    }
    if (status && status !== "all") { where.push("status = ?"); binds.push(status); }
    if (genderPolicy && genderPolicy !== "all") { where.push("gender_policy = ?"); binds.push(genderPolicy); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = await this.repo.first<{ total: number }>(`SELECT COUNT(*) AS total FROM rooms ${clause}`, ...binds);
    const rows = await this.repo.all(`SELECT * FROM rooms ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, ...binds, limit, offset);
    const byStatus = await this.repo.all<{ status: string; count: number }>("SELECT status, COUNT(*) AS count FROM rooms GROUP BY status");
    const beds = await this.repo.first<{ usable: number; occupied: number }>(`
      SELECT
        (SELECT COUNT(*) FROM beds WHERE status <> 'archived') AS usable,
        (SELECT COUNT(*) FROM allocations WHERE status = 'active') AS occupied
    `);
    const counts: Record<string, number> = {
      total: 0,
      usableBeds: Number(beds?.usable ?? 0),
      occupiedBeds: Number(beds?.occupied ?? 0)
    };
    for (const row of byStatus.results ?? []) {
      const count = Number(row.count ?? 0);
      if (!row.status || !Number.isFinite(count)) continue;
      counts[String(row.status)] = count;
      counts.total += count;
    }
    return { results: rows.results ?? [], total: Number(totalRow?.total ?? 0), counts };
  }

  /** Get one resident with Ghana Card number masked (never raw). */
  async getResident(id: number) {
    const row = await this.get("residents", id) as Record<string, unknown> | null;
    if (!row) return null;
    return presentResidentRow(row);
  }

  /**
   * Live list of placements that break the single-gender rule: active allocations whose bed is in a
   * single-gender room, and pending/confirmed bookings whose priced room is single-gender, where the
   * resident's CURRENT recorded gender is not eligible (see gender-eligibility.ts). Optionally scoped
   * to one resident and/or evaluated against a hypothetical gender (used before a correction).
   * Returns ids, room codes and policies only — no names, identifiers or recorded gender values.
   */
  async genderPlacementConflicts(options: { residentId?: number; assumeGender?: ResidentGender | null } = {}) {
    const scoped = options.residentId != null;
    const allocations = await this.repo.all<{ allocation_id: number; booking_id: number; resident_id: number; room_id: number; room_code: string; gender_policy: string; gender: string | null }>(`
      SELECT a.id AS allocation_id, a.booking_id, a.resident_id, r.id AS room_id, r.room_code, r.gender_policy, res.gender
      FROM allocations a
      JOIN beds b ON b.id = a.bed_id
      JOIN rooms r ON r.id = b.room_id
      JOIN residents res ON res.id = a.resident_id
      WHERE a.status = 'active' AND r.gender_policy <> 'any' AND (? = 0 OR a.resident_id = ?)
      ORDER BY a.id
    `, scoped ? 1 : 0, scoped ? Number(options.residentId) : 0);
    const bookings = await this.repo.all<{ booking_id: number; booking_number: string; status: string; resident_id: number; room_id: number; room_code: string; gender_policy: string; gender: string | null }>(`
      SELECT bk.id AS booking_id, bk.booking_number, bk.status, bk.resident_id, r.id AS room_id, r.room_code, r.gender_policy, res.gender
      FROM bookings bk
      JOIN rooms r ON r.id = bk.priced_room_id
      JOIN residents res ON res.id = bk.resident_id
      WHERE bk.status IN ('pending', 'confirmed') AND r.gender_policy <> 'any' AND (? = 0 OR bk.resident_id = ?)
      ORDER BY bk.id
    `, scoped ? 1 : 0, scoped ? Number(options.residentId) : 0);
    const genderFor = (actual: string | null) => ("assumeGender" in options ? options.assumeGender ?? null : actual);
    const conflicts: Array<{ kind: "allocation" | "booking"; allocationId: number | null; bookingId: number; bookingNumber: string | null; bookingStatus: string | null; residentId: number; roomId: number; roomCode: string; roomGenderPolicy: string; code: string }> = [];
    for (const a of allocations.results ?? []) {
      const verdict = evaluateGenderEligibility(a.gender_policy, genderFor(a.gender));
      if (!verdict.eligible) conflicts.push({ kind: "allocation", allocationId: Number(a.allocation_id), bookingId: Number(a.booking_id), bookingNumber: null, bookingStatus: null, residentId: Number(a.resident_id), roomId: Number(a.room_id), roomCode: String(a.room_code), roomGenderPolicy: String(a.gender_policy), code: verdict.code });
    }
    for (const b of bookings.results ?? []) {
      const verdict = evaluateGenderEligibility(b.gender_policy, genderFor(b.gender));
      if (!verdict.eligible) conflicts.push({ kind: "booking", allocationId: null, bookingId: Number(b.booking_id), bookingNumber: String(b.booking_number), bookingStatus: String(b.status), residentId: Number(b.resident_id), roomId: Number(b.room_id), roomCode: String(b.room_code), roomGenderPolicy: String(b.gender_policy), code: verdict.code });
    }
    return conflicts;
  }

  /**
   * Authorized, audited correction of a resident's recorded gender (permission resident:gender_correct).
   *
   * - `gender` must be one of female | male | other | not_specified; `reasonCode` one of
   *   GENDER_CORRECTION_REASONS (fixed codes, no free text).
   * - If the new value would leave an active allocation or a pending/confirmed booking in a single-gender
   *   room the resident is no longer eligible for, nothing is changed and the conflicts are returned
   *   (`requiresAcknowledgement`). Re-submitting with `acknowledgeConflicts: true` applies the correction
   *   and FLAGS each conflicting placement in the audit log (`admin.resident.gender_placement_conflict`);
   *   placements are never moved or cancelled automatically — staff transfer or end them, and they stay
   *   listed by GET /admin/gender-placement-conflicts until resolved.
   * - The update is conditional on the value read (no lost update under concurrency).
   * - Audit metadata: previous/new gender codes, reason code, conflict ids/count. No names, identifiers,
   *   phone numbers or free text.
   */
  async correctResidentGender(actor: AuthUser, residentId: number, input: { gender: unknown; reasonCode: unknown; acknowledgeConflicts?: boolean }) {
    if (!Number.isInteger(residentId) || residentId <= 0) throw new Error("Resident not found");
    if (!isResidentGender(input.gender)) throw new Error("Invalid gender: use female, male, other or not_specified");
    if (!isGenderCorrectionReason(input.reasonCode)) throw new Error("Invalid gender correction reason");
    const gender: ResidentGender = input.gender;
    const reasonCode: GenderCorrectionReason = input.reasonCode;
    const resident = await this.repo.first<{ id: number; gender: string | null }>("SELECT id, gender FROM residents WHERE id = ?", residentId);
    if (!resident) throw new Error("Resident not found");
    const previous = resident.gender ?? null;
    if (previous === gender) throw new Error("Gender already recorded with this value");

    const conflicts = await this.genderPlacementConflicts({ residentId, assumeGender: gender });
    if (conflicts.length && input.acknowledgeConflicts !== true) {
      await this.repo.audit(actor.id, actor.staffId, "admin.resident.gender_correction_held", "resident", residentId, {
        reasonCode,
        conflictCount: conflicts.length
      });
      return { applied: false as const, requiresAcknowledgement: true as const, conflicts };
    }

    const update = await this.repo.run(
      "UPDATE residents SET gender = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND gender IS ?",
      gender, residentId, previous
    );
    if (Number(update?.meta?.changes ?? 0) !== 1) throw new Error("Resident record changed concurrently; reload and retry (Conflict)");

    await this.repo.audit(actor.id, actor.staffId, "admin.resident.gender_corrected", "resident", residentId, {
      previousGender: previous,
      newGender: gender,
      reasonCode,
      conflictCount: conflicts.length,
      conflictingAllocationIds: conflicts.filter((c) => c.kind === "allocation").map((c) => c.allocationId),
      conflictingBookingIds: conflicts.filter((c) => c.kind === "booking").map((c) => c.bookingId)
    });
    for (const c of conflicts) {
      await this.repo.audit(actor.id, actor.staffId, "admin.resident.gender_placement_conflict", c.kind, c.kind === "allocation" ? Number(c.allocationId) : c.bookingId, {
        residentId,
        roomId: c.roomId,
        code: c.code,
        cause: "gender_correction"
      });
    }
    const row = await this.get("residents", residentId) as Record<string, unknown>;
    return { applied: true as const, requiresAcknowledgement: false as const, resident: presentResidentRow(row), conflicts };
  }

  async createApplication(actor: AuthUser, data: {
    residentId: number;
    academicSessionId?: number | null;
    leasePeriodId?: number | null;
    notes?: string | null;
  }) {
    const resident = await this.get("residents", data.residentId) as Record<string, unknown> | null;
    if (!resident) throw new Error("Resident not found");

    let academicSessionId: number | null = data.academicSessionId ?? null;
    let leasePeriodId: number | null = data.leasePeriodId ?? null;
    let leaseKind: string | null = null;

    if (leasePeriodId != null) {
      const period = await this.get("lease_periods", leasePeriodId) as Record<string, unknown> | null;
      if (!period) throw new Error("Lease period not found");
      if (String(period.status) !== "active") throw new Error("Lease period is not active");
      if (!isLeaseKind(period.kind)) throw new Error("Invalid lease kind on lease period");
      leaseKind = String(period.kind);
      if (leaseKind === "academic_calendar") {
        const periodSession = period.academic_session_id == null ? null : Number(period.academic_session_id);
        if (academicSessionId == null) academicSessionId = periodSession;
        else if (periodSession != null && academicSessionId !== periodSession) {
          throw new Error("Academic session does not match the selected lease period");
        }
      } else if (academicSessionId != null) {
        throw new Error("Calendar Year and Short-Term applications must not include an academic session");
      }
    } else if (academicSessionId != null) {
      const session = await this.get("academic_sessions", academicSessionId) as Record<string, unknown> | null;
      if (!session) throw new Error("Academic session not found");
      leaseKind = "academic_calendar";
    } else {
      throw new Error("Application requires a lease period or academic session");
    }

    if (academicSessionId == null && leasePeriodId == null) {
      throw new Error("Application requires a lease period or academic session");
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const applicationNumber = await this.repo.allocateApplicationNumber();
      try {
        const res = await this.repo.run(
          `INSERT INTO applications (
             resident_id, academic_session_id, lease_period_id, lease_kind,
             application_number, status, decision_notes
           ) VALUES (?, ?, ?, ?, ?, 'draft', ?)`,
          data.residentId,
          academicSessionId,
          leasePeriodId,
          leaseKind,
          applicationNumber,
          data.notes ?? null
        );
        await this.repo.audit(actor.id, actor.staffId, "admin.application.create", "application", res.meta.last_row_id, {
          applicationNumber,
          leaseKind,
          leasePeriodId,
          academicSessionId
        });
        return this.get("applications", Number(res.meta.last_row_id));
      } catch (error) {
        const message = String((error as Error).message);
        if (message.includes("application_number") && attempt < 2) continue;
        if (message.includes("UNIQUE") || message.includes("one_active")) {
          throw new Error("Active application already exists for this accommodation period");
        }
        throw error;
      }
    }

    throw new Error("Unable to create application with unique application number");
  }

  async updateApplicationStatus(actor: AuthUser, id: number, status: ApplicationStatus, notes?: string | null) {
    const app = await this.get("applications", id) as Record<string, unknown> | null;
    if (!app) throw new Error("Application not found");
    const current = app.status as ApplicationStatus;
    const allowed: Record<ApplicationStatus, ApplicationStatus[]> = {
      draft: ["submitted", "cancelled", "archived"],
      submitted: ["under_review", "cancelled", "corrections_required"],
      under_review: ["approved", "rejected", "cancelled", "corrections_required"],
      corrections_required: ["archived"],
      approved: ["archived"],
      rejected: ["archived"],
      cancelled: ["archived"],
      withdrawn: ["archived"],
      archived: []
    };
    if (!allowed[current]?.includes(status)) throw new Error("Invalid workflow transition");
    if ((status === "rejected" || status === "cancelled" || status === "corrections_required") && !notes?.trim()) {
      throw new Error("Invalid workflow transition: a reason is required");
    }
    if (status === "approved") {
      const missing = await this.repo.first<{ missing: number }>(`SELECT COUNT(*) AS missing FROM (
        SELECT 'ghana_card' AS kind UNION ALL SELECT 'student_card' WHERE EXISTS (SELECT 1 FROM residents WHERE id=? AND resident_kind='student')
      ) required WHERE NOT EXISTS (SELECT 1 FROM documents d WHERE d.resident_id=? AND d.document_type=required.kind AND d.status='verified')`, app.resident_id, app.resident_id);
      if (Number(missing?.missing ?? 0) > 0) throw new Error("Application requires verified mandatory documents");
    }
    const reviewed = status === "under_review" || status === "approved" || status === "rejected" || status === "corrections_required" || status === "cancelled";
    const transition=await this.repo.run(
      `UPDATE applications SET
         status = ?,
         submitted_at = CASE WHEN ? = 'submitted' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE submitted_at END,
         reviewed_by_staff_id = CASE WHEN ? THEN ? ELSE reviewed_by_staff_id END,
         reviewed_at = CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE reviewed_at END,
         decision_notes = COALESCE(?, decision_notes),
         correction_request = CASE WHEN ? = 'corrections_required' THEN ? ELSE correction_request END,
         correction_requested_at = CASE WHEN ? = 'corrections_required' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE correction_requested_at END,
         correction_requested_by_staff_id = CASE WHEN ? = 'corrections_required' THEN ? ELSE correction_requested_by_staff_id END,
         cancelled_at = CASE WHEN ? = 'cancelled' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE cancelled_at END,
         cancelled_by_staff_id = CASE WHEN ? = 'cancelled' THEN ? ELSE cancelled_by_staff_id END,
         status_actor = CASE WHEN ? IN ('cancelled', 'rejected', 'corrections_required') THEN 'staff' ELSE status_actor END,
         status_reason = COALESCE(?, status_reason),
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND status = ?`,
      status,
      status,
      reviewed ? 1 : 0,
      actor.staffId,
      reviewed ? 1 : 0,
      notes ?? null,
      status,
      notes ?? null,
      status,
      status,
      actor.staffId,
      status,
      status,
      actor.staffId,
      status,
      notes ?? null,
      id, current
    );
    // The primary-key predicate limits the target to one row; D1 also counts trigger writes.
    if(!(Number(transition.meta.changes)>0))throw new Error("Application changed; refresh before recording a decision");
    const action = status === "under_review" ? "admin.application.review_started" : `admin.application.${status}`;
    await this.repo.audit(actor.id, actor.staffId, action, "application", id, { from: current, to: status });
    return this.get("applications", id);
  }

  async createBooking(actor: AuthUser, data: { applicationId: number; roomId: number; expiresAt?: string | null }) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const application = await this.repo.first<Record<string, unknown>>("SELECT * FROM applications WHERE id = ?", data.applicationId);
      if (!application) throw new Error("Application not found");
      if (application.status !== "approved") throw new Error("Only approved applications may be booked");
      if (application.academic_session_id == null) {
        throw new Error("Legacy booking path requires an academic session; Calendar Year / Short-Term applications must use the rate-card booking path after session-optional bookings are enabled");
      }
      const duplicate = await this.repo.first("SELECT id FROM bookings WHERE resident_id = ? AND academic_session_id = ? AND status IN ('pending', 'confirmed')", application.resident_id, application.academic_session_id);
      if (duplicate) throw new Error("Duplicate active booking");
      await this.assertResidentRoomGenderEligible(application.resident_id, data.roomId);
      const rate = await this.repo.first<{ id: number; amount_minor: number; currency: string }>("SELECT id, amount_minor, currency FROM room_rates WHERE room_id = ? AND academic_session_id = ? AND status = 'active' LIMIT 1", data.roomId, application.academic_session_id);
      if (!rate) throw new Error("Missing active room rate");
      const bookingNumber = await this.repo.allocateBookingNumber();
      try {
        const res = await this.repo.run(
          "INSERT INTO bookings (resident_id, academic_session_id, application_id, booking_number, status, total_amount_minor, currency, expires_at, priced_room_id, priced_room_rate_id) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)",
          application.resident_id,
          application.academic_session_id,
          data.applicationId,
          bookingNumber,
          rate.amount_minor,
          rate.currency ?? "GHS",
          data.expiresAt ?? null,
          data.roomId,
          rate.id
        );
        await this.repo.audit(actor.id, actor.staffId, "admin.booking.create", "booking", res.meta.last_row_id, { bookingNumber, applicationId: data.applicationId, roomId: data.roomId });
        return this.get("bookings", Number(res.meta.last_row_id));
      } catch (error) {
        if (String((error as Error).message).includes("booking_number") && attempt < 2) continue;
        throw error;
      }
    }
    throw new Error("Unable to create booking with unique booking number");
  }

  async updateBookingStatus(actor: AuthUser, id: number, status: BookingStatus) {
    const booking = await this.get("bookings", id) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    const current = booking.status as BookingStatus;
    const allowed: Record<BookingStatus, BookingStatus[]> = {
      pending: ["confirmed", "cancelled", "expired", "archived"],
      confirmed: ["completed", "cancelled", "archived"],
      cancelled: ["archived"],
      expired: ["archived"],
      completed: ["archived"],
      archived: []
    };
    if (!allowed[current]?.includes(status)) throw new Error("Invalid workflow transition");
    let confirmationRequired:number|null=null;
    if (current === "pending" && status === "confirmed") {
      // Re-check at approval: the booking may predate the rule or the resident record may have changed.
      await this.assertResidentRoomGenderEligible(booking.resident_id, booking.priced_room_id);
      const summary = await this.bookingPaymentSummary(id);
      confirmationRequired=summary.requiredConfirmationAmountMinor;
      if (!summary.confirmationRequirementMet) throw new Error("Payment confirmation requirement not satisfied");
    }
    const transition=await this.repo.run("UPDATE bookings SET status = ?, cancelled_at = CASE WHEN ? = 'cancelled' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE cancelled_at END, completed_at = CASE WHEN ? = 'completed' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE completed_at END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = ? AND (? IS NULL OR (SELECT COALESCE(SUM(p.amount_minor-p.refunded_amount_minor),0) FROM payments p WHERE p.booking_id=bookings.id AND p.status='verified') >= ?)", status, status, status, id,current,confirmationRequired,confirmationRequired);
    if(!(Number(transition.meta.changes)>0))throw new Error("Booking changed or payment confirmation requirement is no longer satisfied");
    await this.repo.audit(actor.id, actor.staffId, `admin.booking.${status}`, "booking", id, { from: current, to: status });
    return this.get("bookings", id);
  }

  async availability(academicSessionId: number, residentId?: number | null) {
    // Without a resident the listing is a raw inventory view (no gender filter). With a resident,
    // only gender-eligible beds are offered: mixed rooms always, single-gender rooms only when the
    // resident's recorded gender matches (missing / not_specified / other → mixed rooms only).
    const residentScoped = residentId != null && residentId > 0;
    const resident = residentScoped ? await this.repo.first<{ gender: string | null }>("SELECT gender FROM residents WHERE id = ?", residentId) : null;
    const eligibleGender = restrictedRoomGender(resident?.gender ?? null);
    const rows = await this.repo.all(`
      SELECT r.id AS room_id, r.room_code, r.room_name, r.capacity, r.gender_policy,
             b.id AS bed_id, b.bed_code, b.label, rr.amount_minor, rr.currency
      FROM beds b
      JOIN rooms r ON r.id = b.room_id
      JOIN room_rates rr ON rr.room_id = r.id AND rr.academic_session_id = ? AND rr.status = 'active'
      WHERE r.status = 'available'
        AND b.status = 'available'
        AND (? = 0 OR ${genderEligibleRoomSql("r")})
        AND (SELECT COUNT(*) FROM beds bx WHERE bx.room_id = r.id AND bx.status <> 'archived') <= r.capacity
        AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.bed_id = b.id AND a.status = 'active')
      ORDER BY r.room_code, b.label
    `, academicSessionId, residentScoped ? 1 : 0, eligibleGender);
    return rows.results ?? [];
  }

  /**
   * Agreement-aware physical availability: beds in the approved booking room that have
   * no occupying allocation spell overlapping [startsOn, endsOn] (inclusive; NULL end = open).
   * Does not require room_rates or academic_session.
   */
  async availabilityForAgreement(bookingId: number, startsOn: string, endsOn?: string | null, ignoreAllocationId?: number | null) {
    const booking = await this.get("bookings", bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    if (booking.status !== "confirmed") throw new Error("Booking is not eligible for allocation");
    const occupancy = unassignedAgreementOccupancy(booking);
    if (!booking.priced_room_id && occupancy == null) throw new Error("Booking has no approved room");
    if (!startsOn) throw new Error("Allocation start date is required");
    const resolvedEnds = endsOn === undefined ? null : endsOn;
    if (resolvedEnds != null && resolvedEnds !== "" && startsOn > resolvedEnds) throw new Error("Invalid allocation dates: starts_on must be <= ends_on");

    const resident = await this.repo.first<{ gender: string | null }>("SELECT gender FROM residents WHERE id = ?", booking.resident_id);
    const eligibleGender = restrictedRoomGender(resident?.gender ?? null);
    const roomId = booking.priced_room_id == null ? null : Number(booking.priced_room_id);
    const ignoreId = ignoreAllocationId ?? 0;

    const rows = await this.repo.all(`
      SELECT r.id AS room_id, r.room_code, r.room_name, r.capacity, r.gender_policy,
             b.id AS bed_id, b.bed_code, b.label,
             COALESCE(bk.total_amount_minor, 0) AS amount_minor,
             COALESCE(bk.currency, 'GHS') AS currency
      FROM beds b
      JOIN rooms r ON r.id = b.room_id
      JOIN bookings bk ON bk.id = ?
      WHERE ((? IS NOT NULL AND b.room_id = ?) OR (? IS NOT NULL AND r.capacity = ?))
        AND r.status = 'available'
        AND b.status = 'available'
        AND ${genderEligibleRoomSql("r")}
        AND (SELECT COUNT(*) FROM beds bx WHERE bx.room_id = r.id AND bx.status <> 'archived') <= r.capacity
        AND NOT EXISTS (
          SELECT 1 FROM allocations a
          WHERE a.bed_id = b.id
            AND a.id <> ?
            AND a.status IN ('active', 'transferred', 'ended')
            AND NOT (
              (a.ends_on IS NOT NULL AND a.ends_on < ?)
              OR (? IS NOT NULL AND ? != '' AND ? < a.starts_on)
            )
        )
      ORDER BY b.label
    `, bookingId, roomId, roomId, occupancy, occupancy, eligibleGender, ignoreId, startsOn, resolvedEnds, resolvedEnds, resolvedEnds);
    return rows.results ?? [];
  }

  /**
   * Create an active bed allocation for a confirmed agreement.
   * Stage 2L-L / 2L-H Option A (intentional): DB unique indexes allow only one
   * simultaneously-active allocation per bed and per resident. Future non-overlapping
   * "scheduled" active spells are not supported — end/transfer the current spell first.
   * Date-overlap checks remain the authoritative physical freeness rule among candidates.
   */
  async createAllocation(actor: AuthUser, data: {
    bookingId: number;
    bedId: number;
    startsOn: string;
    endsOn?: string | null;
    notes?: string | null;
    residentId?: number | null;
    academicSessionId?: number | null;
  }) {
    const booking = await this.get("bookings", data.bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    const residentId = Number(booking.resident_id);
    if (data.residentId != null && Number(data.residentId) !== residentId) throw new Error("Booking/resident mismatch");
    const sessionFromBooking = booking.academic_session_id == null ? null : Number(booking.academic_session_id);
    if (data.academicSessionId != null && sessionFromBooking != null && Number(data.academicSessionId) !== sessionFromBooking) {
      throw new Error("Session mismatch");
    }
    if (data.academicSessionId != null && sessionFromBooking == null) {
      throw new Error("Session mismatch");
    }

    let endsOn = data.endsOn === undefined ? null : data.endsOn;
    if ((endsOn == null || endsOn === "") && booking.ends_on != null && String(booking.ends_on) !== "") {
      endsOn = String(booking.ends_on);
    }

    await this.validateAllocation({
      bookingId: data.bookingId,
      residentId,
      academicSessionId: sessionFromBooking,
      bedId: data.bedId,
      startsOn: data.startsOn,
      endsOn,
      allowCrossRoom: false,
    });

    const res = await this.repo.run(
      "INSERT INTO allocations (booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on, assigned_by_staff_id, notes) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)",
      data.bookingId,
      residentId,
      sessionFromBooking,
      data.bedId,
      data.startsOn,
      endsOn,
      actor.staffId,
      data.notes ?? null
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.allocation.create", "allocation", res.meta.last_row_id, {
      bookingId: data.bookingId,
      bedId: data.bedId,
      leaseKind: booking.lease_kind ?? null,
      startsOn: data.startsOn,
      endsOn,
    });
    await syncResidentStay(this.repo, residentId, { id: actor.id, staffId: actor.staffId });
    return this.get("allocations", Number(res.meta.last_row_id));
  }

  async transferAllocation(actor: AuthUser, id: number, data: { destinationBedId: number; startsOn: string; endsOn?: string | null; notes?: string | null }) {
    const allocation = await this.get("allocations", id) as Record<string, unknown> | null;
    if (!allocation) throw new Error("Allocation not found");
    if (allocation.status !== "active") throw new Error("Invalid workflow transition");
    const booking = await this.get("bookings", Number(allocation.booking_id)) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");

    const oldStarts = String(allocation.starts_on).slice(0, 10);
    const transferStarts = data.startsOn.slice(0, 10);
    if (transferStarts <= oldStarts) throw new Error("Transfer date must be after the current allocation start");

    const closedEndsOn = dayBeforeIsoDate(transferStarts);
    const sessionId = allocation.academic_session_id == null ? null : Number(allocation.academic_session_id);

    let endsOn = data.endsOn === undefined ? null : data.endsOn;
    if ((endsOn == null || endsOn === "") && booking.ends_on != null && String(booking.ends_on) !== "") {
      endsOn = String(booking.ends_on);
    }

    const sourceBed = await this.repo.first<{ room_id: number }>("SELECT room_id FROM beds WHERE id = ?", allocation.bed_id);
    const destBed = await this.repo.first<{ room_id: number }>("SELECT room_id FROM beds WHERE id = ?", data.destinationBedId);
    if (!sourceBed || !destBed) throw new Error("Bed not found");
    const crossRoom = Number(sourceBed.room_id) !== Number(destBed.room_id);
    const isFlexible = booking.lease_period_id != null || booking.academic_session_id == null
      || booking.lease_kind === "calendar_year" || booking.lease_kind === "short_term";
    if (crossRoom && isFlexible) {
      throw new Error("Cross-room transfer for flexible agreements requires management cross-room transfer (updates agreement room first)");
    }

    await this.validateAllocation({
      bookingId: Number(allocation.booking_id),
      residentId: Number(allocation.resident_id),
      academicSessionId: sessionId,
      bedId: data.destinationBedId,
      startsOn: transferStarts,
      endsOn,
      allowCrossRoom: crossRoom && !isFlexible,
      ignoreAllocationId: id,
    });

    await this.repo.run(
      "UPDATE allocations SET status = 'transferred', ends_on = ?, released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'active'",
      closedEndsOn,
      id
    );
    const res = await this.repo.run(
      "INSERT INTO allocations (booking_id, resident_id, academic_session_id, bed_id, status, starts_on, ends_on, assigned_by_staff_id, notes) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)",
      allocation.booking_id,
      allocation.resident_id,
      sessionId,
      data.destinationBedId,
      transferStarts,
      endsOn,
      actor.staffId,
      data.notes ?? null
    );
    await syncResidentStay(this.repo, Number(allocation.resident_id), { id: actor.id, staffId: actor.staffId });
    await this.repo.audit(actor.id, actor.staffId, "admin.allocation.transfer", "allocation", res.meta.last_row_id, {
      fromAllocationId: id,
      fromBedId: allocation.bed_id,
      toBedId: data.destinationBedId,
      leaseKind: booking.lease_kind ?? null,
      startsOn: transferStarts,
      endsOn,
      closedPriorEndsOn: closedEndsOn,
    });
    return this.get("allocations", Number(res.meta.last_row_id));
  }

  async updateAllocationStatus(actor: AuthUser, id: number, status: AllocationStatus) {
    const allocation = await this.get("allocations", id) as Record<string, unknown> | null;
    if (!allocation) throw new Error("Allocation not found");
    if (allocation.status !== "active" || !["ended", "cancelled", "archived"].includes(status)) throw new Error("Invalid workflow transition");
    await this.repo.run("UPDATE allocations SET status = ?, ends_on = COALESCE(ends_on, date('now')), released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, id);
    await this.repo.audit(actor.id, actor.staffId, `admin.allocation.${status}`, "allocation", id, { from: allocation.status, to: status });
    await syncResidentStay(this.repo, Number(allocation.resident_id), { id: actor.id, staffId: actor.staffId });
    return this.get("allocations", id);
  }

  /** Staff confirmation that the person has left. This ends the allocation and frees the bed. */
  async confirmAllocationDeparture(actor: AuthUser, id: number) {
    const allocation = await this.get("allocations", id) as Record<string, unknown> | null;
    if (!allocation) throw new Error("Allocation not found");
    if (allocation.status !== "active") throw new Error("Invalid workflow transition");
    const endsOn = allocation.ends_on == null ? "" : String(allocation.ends_on).slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (!allocation.expired_at && (!endsOn || endsOn >= today)) throw new Error("Allocation has not expired");
    const updated = await this.repo.run(
      "UPDATE allocations SET status = 'ended', departure_confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ends_on = COALESCE(ends_on, date('now')), released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'active'",
      id
    );
    if (!(Number(updated.meta?.changes) > 0)) throw new Error("Invalid workflow transition");
    await syncResidentStay(this.repo, Number(allocation.resident_id), { id: actor.id, staffId: actor.staffId ?? null });
    await new StaffTaskService(this.repo).upsert({
      dedupeKey: `allocation:${id}:departure`,
      category: "allocation",
      kind: "allocation_departure",
      subjectType: "allocation",
      subjectId: id,
      title: `Confirm departure for allocation ending ${endsOn || "the stay"}`,
      detail: "Departure confirmed. The bed is released.",
      priority: "high",
      status: "completed",
      href: `/allocations?record=${id}`
    });
    await this.repo.audit(actor.id, actor.staffId, "admin.allocation.departure_confirmed", "allocation", id, { endsOn: endsOn || null });
    return this.get("allocations", id);
  }

  async bookingPaymentSummary(bookingId: number) {
    const booking = await this.get("bookings", bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    const paid = await this.repo.first<{ verified_paid_minor: number }>("SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_paid_minor FROM payments WHERE booking_id = ? AND status = 'verified'", bookingId);
    const reservations = await this.repo.first<{ pending_minor:number; submitted_minor:number }>(`SELECT
      COALESCE(SUM(CASE WHEN status='pending' THEN amount_minor ELSE 0 END),0) AS pending_minor,
      COALESCE(SUM(CASE WHEN status='submitted' THEN amount_minor ELSE 0 END),0) AS submitted_minor
      FROM payments WHERE booking_id=?`, bookingId);
    const setting = await this.repo.first<{ requirement_type: string; fixed_amount_minor: number | null; percentage_basis_points: number | null }>("SELECT requirement_type, fixed_amount_minor, percentage_basis_points FROM payment_confirmation_settings WHERE id = 1 AND status = 'active'");
    const financial = computeAgreementFinancial(booking, Number(paid?.verified_paid_minor ?? 0));
    // STR2-027: full confirmation includes every contractual fee; no stored amounts change.
    const accommodation = financial.agreed_accommodation_amount_minor;
    const verifiedPaid = financial.verified_paid_minor;
    const required = isPartialPaymentAuthorized(booking)
      ? arrangementMinimumMinor(financial.total_obligation_minor, booking)
      : this.requiredConfirmationAmount(financial.total_obligation_minor, setting ?? { requirement_type: "full", fixed_amount_minor: null, percentage_basis_points: null });
    return {
      bookingId,
      bookingTotalMinor: accommodation,
      maintenanceFeeMinor: financial.maintenance_fee_minor,
      agreementObligationMinor: financial.total_obligation_minor,
      verifiedPaidMinor: verifiedPaid,
      pendingMinor: Number(reservations?.pending_minor??0),
      submittedMinor: Number(reservations?.submitted_minor??0),
      // Authoritative outstanding uses accommodation + maintenance.
      balanceMinor: financial.balance_minor,
      requiredConfirmationAmountMinor: required,
      remainingToConfirmationMinor: Math.max(required - verifiedPaid, 0),
      confirmationRequirementMet: verifiedPaid >= required,
      bookingStatus: booking.status,
      paymentAttentionRequired: Boolean(booking.payment_attention_required),
      partialPaymentAuthorized: isPartialPaymentAuthorized(booking),
      paymentRequirementType: (booking.payment_requirement_type as string | null) ?? null,
      paymentFixedAmountMinor: booking.payment_fixed_amount_minor == null ? null : Number(booking.payment_fixed_amount_minor),
      paymentPercentageBasisPoints: booking.payment_percentage_basis_points == null ? null : Number(booking.payment_percentage_basis_points)
    };
  }

  async createPayment(actor: AuthUser, data: { bookingId: number; residentId: number; amountMinor: number; currency?: string; method: string; paidAt?: string | null; notes?: string | null; historicalSettlementReason?: string | null }) {
    const booking = await this.get("bookings", data.bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    if (Number(booking.resident_id) !== data.residentId) throw new Error("Payment resident/booking mismatch");
    const historicalSettlement = booking.status === "completed" && Boolean(data.historicalSettlementReason?.trim());
    const eligibilityError = paymentEligibility(booking, historicalSettlement);
    if (eligibilityError) throw new Error(eligibilityError);
    if (!Number.isSafeInteger(data.amountMinor) || data.amountMinor <= 0) throw new Error("Payment amount must be a safe positive integer");
    if (String(data.currency ?? "GHS").toUpperCase() !== String(booking.currency).toUpperCase()) throw new Error("Payment currency must match booking currency");
    if (!Number.isInteger(data.amountMinor) || data.amountMinor <= 0) throw new Error("Payment amount must be positive");
    const paid = await this.repo.first<{ verified_paid_minor: number }>(
      "SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_paid_minor FROM payments WHERE booking_id = ? AND status = 'verified'",
      data.bookingId
    );
    const outstanding = Math.max(agreementObligationMinor(booking) - Number(paid?.verified_paid_minor ?? 0), 0);
    if (data.amountMinor > outstanding) throw new Error("Payment would exceed booking total");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const paymentReference = await this.repo.allocatePaymentReference();
      try {
        const res = await this.repo.run(
          GUARDED_PAYMENT_INSERT,
          data.bookingId,
          data.residentId,
          paymentReference,
          data.amountMinor,
          data.currency ?? "GHS",
          data.method,
          data.paidAt ?? null,
          data.notes ?? null,
          data.bookingId, data.residentId, historicalSettlement ? 1 : 0, String(data.currency ?? "GHS").toUpperCase(), data.amountMinor,
          data.amountMinor,data.method,data.paidAt??null,data.notes??null
        );
        if (Number(res.meta.changes) !== 1) throw new Error("Payment is ineligible, already pending, or would exceed the remaining obligation");
        await this.repo.audit(actor.id, actor.staffId, "admin.payment.create", "payment", res.meta.last_row_id, { bookingId: data.bookingId, amountMinor: data.amountMinor, historicalSettlementReason: historicalSettlement ? data.historicalSettlementReason!.trim() : null });
        return this.get("payments", Number(res.meta.last_row_id));
      } catch (error) {
        if (String((error as Error).message).includes("payment_reference") && attempt < 2) continue;
        throw error;
      }
    }
    throw new Error("Unable to create payment with unique payment reference");
  }

  async updatePaymentStatus(actor: AuthUser, id: number, status: PaymentStatus, notes?: string | null) {
    // Refunds have side effects (receipt void, booking payment-attention, audit) that live only in
    // RefundService (POST /admin/payments/:id/refund + /admin/refunds/:id/*). The generic status path
    // must never mark a payment refunded.
    if (status === "refunded") throw new Error(REFUND_VIA_STATUS_ERROR);
    const payment = await this.get("payments", id) as Record<string, unknown> | null;
    if (!payment) throw new Error("Payment not found");
    const current = payment.status as PaymentStatus;
    const allowed: Record<PaymentStatus, PaymentStatus[]> = {
      pending: ["submitted", "cancelled", "archived"],
      submitted: ["rejected", "cancelled"],
      verified: ["archived"],
      rejected: ["archived"],
      refunded: ["archived"],
      cancelled: ["archived"],
      archived: []
    };
    if (!allowed[current]?.includes(status)) throw new Error("Invalid workflow transition");
    // Archiving a verified payment drops it from verified totals without voiding its receipt or
    // re-evaluating the booking. While the booking is active (pending/confirmed) that would silently
    // under-count what the resident paid, so it is refused; refund (POST /payments/:id/refund) or end
    // the booking first. The guard is repeated inside the UPDATE so a booking that becomes active
    // between the read and the write cannot slip through.
    if (status === "archived" && current === "verified") {
      const open = await this.repo.first<{ id: number }>("SELECT id FROM refunds WHERE payment_id = ? AND status IN ('requested', 'approved') LIMIT 1", id);
      if (open) throw new Error(ARCHIVE_OPEN_REFUND_ERROR);
    }
    if (status === "archived" && current === "verified" && payment.booking_id != null) {
      const booking = await this.repo.first<{ status: string }>("SELECT status FROM bookings WHERE id = ?", Number(payment.booking_id));
      if (booking && (ACTIVE_BOOKING_STATUSES as readonly string[]).includes(booking.status)) {
        await this.repo.audit(actor.id, actor.staffId, "admin.payment.archive_blocked", "payment", id, { bookingId: Number(payment.booking_id), bookingStatus: booking.status });
        throw new Error(ARCHIVE_VERIFIED_ACTIVE_BOOKING_ERROR);
      }
    }
    const transition = await this.repo.run(`UPDATE payments SET status = ?, notes = COALESCE(?, notes), submitted_at = CASE WHEN ? = 'submitted' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE submitted_at END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = ?
      AND NOT (? = 'archived' AND status = 'verified' AND EXISTS (SELECT 1 FROM bookings b WHERE b.id = payments.booking_id AND b.status IN ('pending', 'confirmed')))
      AND NOT (? = 'archived' AND status = 'verified' AND EXISTS (SELECT 1 FROM refunds r WHERE r.payment_id = payments.id AND r.status IN ('requested', 'approved')))`, status, notes ?? null, status, id, current, status, status);
    if (!(Number(transition?.meta?.changes) > 0)) throw new Error("Invalid workflow transition");
    await this.repo.audit(actor.id, actor.staffId, `admin.payment.${status}`, "payment", id, { from: current, to: status });
    if (status === "archived" && current === "verified" && payment.booking_id != null) {
      await this.recalculatePaymentAttention(actor, Number(payment.booking_id), "archive", id);
    }
    return this.get("payments", id);
  }

  async verifyPayment(actor: AuthUser, id: number, notes?: string | null) {
    const payment = await this.get("payments", id) as Record<string, unknown> | null;
    if (!payment) throw new Error("Payment not found");
    if (payment.status !== "submitted") throw new Error("Invalid workflow transition");
    const before = await this.bookingPaymentSummary(Number(payment.booking_id));
    const obligation = before.agreementObligationMinor ?? before.bookingTotalMinor;
    if (before.verifiedPaidMinor + Number(payment.amount_minor) > obligation) throw new Error("Payment would exceed booking total");
    const update = await this.repo.run(`
      UPDATE payments
      SET status = 'verified',
          verified_by_staff_id = ?,
          verified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
          notes = COALESCE(?, notes),
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
        AND status = 'submitted'
        AND (
          SELECT b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)
          FROM bookings b WHERE b.id = ?
        ) >= (
          SELECT COALESCE(SUM(p.amount_minor), 0) - COALESCE(SUM(p.refunded_amount_minor), 0) + ?
          FROM payments p
          WHERE p.booking_id = ?
            AND p.status = 'verified'
            AND p.id <> ?
        )
    `, actor.staffId, notes ?? null, id, payment.booking_id, payment.amount_minor, payment.booking_id, id);
    if (!(Number(update.meta.changes) > 0)) throw new Error("Payment would exceed booking total");
    const after = await this.bookingPaymentSummary(Number(payment.booking_id));
    await this.repo.audit(actor.id, actor.staffId, "admin.payment.verified", "payment", id, { bookingId: payment.booking_id, eligibleForConfirmation: after.confirmationRequirementMet });
    if (!before.confirmationRequirementMet && after.confirmationRequirementMet) {
      await this.repo.audit(actor.id, actor.staffId, "admin.booking.payment_threshold_reached", "booking", Number(payment.booking_id), { paymentId: id });
    }
    const recalculated = await this.recalculatePaymentAttention(actor, Number(payment.booking_id), "verification", id);
    return { payment: await this.get("payments", id), summary: recalculated ?? after };
  }

  /**
   * Recalculates the booking's payment-attention flag from NET verified payments
   * (SUM(amount_minor - refunded_amount_minor) over verified payments; see bookingPaymentSummary).
   *
   * - Sets the flag (with a cause-specific reason) when a CONFIRMED booking no longer meets its
   *   confirmation requirement and is not already flagged.
   * - Clears the flag only when the confirmation requirement is genuinely met again on net
   *   verified payments (the same requirement booking confirmation enforces).
   * Both writes are conditional so concurrent recalculations audit at most once. Nothing historical
   * is deleted: every set/clear is a new audit event, and payments/refunds/credit notes stay as-is.
   */
  async recalculatePaymentAttention(actor: AuthUser, bookingId: number, cause: PaymentAttentionCause, paymentId: number | null) {
    const booking = await this.get("bookings", bookingId) as Record<string, unknown> | null;
    if (!booking) return null;
    let summary = await this.bookingPaymentSummary(bookingId);
    const flagged = Boolean(booking.payment_attention_required);
    if (!flagged && booking.status === "confirmed" && !summary.confirmationRequirementMet && cause !== "verification") {
      const reason = cause === "archive" ? ARCHIVE_ATTENTION_REASON : REFUND_ATTENTION_REASON;
      const set = await this.repo.run(`UPDATE bookings SET payment_attention_required = 1, payment_attention_reason = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND payment_attention_required = 0`, reason, bookingId);
      if (Number(set?.meta?.changes ?? 0) === 1) {
        await this.repo.audit(actor.id, actor.staffId, cause === "archive" ? "admin.booking.payment_deficiency_after_archive" : "admin.booking.payment_deficiency_after_refund", "booking", bookingId, {
          paymentId,
          netVerifiedPaidMinor: summary.verifiedPaidMinor,
          requiredConfirmationAmountMinor: summary.requiredConfirmationAmountMinor
        });
        summary = await this.bookingPaymentSummary(bookingId);
      }
    } else if (flagged && summary.confirmationRequirementMet) {
      const cleared = await this.repo.run(`UPDATE bookings SET payment_attention_required = 0, payment_attention_reason = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND payment_attention_required = 1`, bookingId);
      if (Number(cleared?.meta?.changes ?? 0) === 1) {
        await this.repo.audit(actor.id, actor.staffId, "admin.booking.payment_attention_cleared", "booking", bookingId, {
          cause,
          paymentId,
          netVerifiedPaidMinor: summary.verifiedPaidMinor,
          requiredConfirmationAmountMinor: summary.requiredConfirmationAmountMinor
        });
        summary = await this.bookingPaymentSummary(bookingId);
      }
    }
    return summary;
  }

  async uploadPaymentSlip(actor: AuthUser, paymentId: number, file: File) {
    if (!this.documents) throw new Error("Document storage is not configured");
    const payment = await this.get("payments", paymentId) as Record<string, unknown> | null;
    if (!payment) throw new Error("Payment not found");
    const booking = await this.get("bookings", Number(payment.booking_id)) as Record<string, unknown> | null;
    if (!booking || Number(booking.resident_id) !== Number(payment.resident_id)) throw new Error("Payment resident/booking mismatch");
    const validated = validateUploadFile(file, "Payment slip");
    await assertUploadMagicBytes(file, "Payment slip");
    const key = opaqueObjectKey();
    await this.documents.put(key, file.stream(), { httpMetadata: { contentType: validated.contentType } });
    const res = await this.repo.run(
      "INSERT INTO documents (owner_user_id, resident_id, booking_id, payment_id, document_type, status, r2_bucket, r2_key, original_filename, content_type, size_bytes, uploaded_by_user_id) SELECT u.id, ?, ?, ?, 'payment_slip', 'uploaded', 'DOCUMENTS', ?, ?, ?, ?, ? FROM residents r JOIN users u ON u.id = r.user_id WHERE r.id = ?",
      payment.resident_id,
      payment.booking_id,
      paymentId,
      key,
      validated.safeFilename,
      validated.contentType,
      validated.size,
      actor.id,
      payment.resident_id
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.payment.slip_uploaded", "document", res.meta.last_row_id, { paymentId });
    const uploaded = await this.get("documents", Number(res.meta.last_row_id)) as Record<string, unknown> | null;
    if (!uploaded) throw new Error("Document not found");
    const { r2_key: _rk, r2_bucket: _rb, ...safe } = uploaded;
    return safe;
  }

  async issueReceipt(actor: AuthUser, paymentId: number) {
    const payment = await this.get("payments", paymentId) as Record<string, unknown> | null;
    if (!payment) throw new Error("Payment not found");
    if (payment.status !== "verified") throw new Error("Receipt requires verified payment");
    if (await this.repo.first("SELECT id FROM receipts WHERE payment_id = ? AND status = 'issued'", paymentId)) throw new Error("Payment already has an active receipt");
    const receiptNumber = await this.repo.allocateReceiptNumber();
    const res = await this.repo.run("INSERT INTO receipts (payment_id, receipt_number, status, issued_by_staff_id) VALUES (?, ?, 'issued', ?)", paymentId, receiptNumber, actor.staffId);
    await this.repo.audit(actor.id, actor.staffId, "admin.receipt.issued", "receipt", res.meta.last_row_id, { paymentId, receiptNumber });
    return this.receipt(Number(res.meta.last_row_id));
  }

  async receipt(id: number) {
    return this.repo.first(`
      SELECT rec.*, p.payment_reference, p.amount_minor, p.method, p.paid_at, p.verified_at,
             b.booking_number, b.total_amount_minor,
             r.resident_code, r.first_name || ' ' || r.last_name AS resident_name, r.student_id,
             i.name AS institution_name,
             su.display_name AS issuing_staff_name
      FROM receipts rec
      JOIN payments p ON p.id = rec.payment_id
      LEFT JOIN bookings b ON b.id = p.booking_id
      JOIN residents r ON r.id = p.resident_id
      LEFT JOIN institutions i ON i.id = r.institution_id
      LEFT JOIN staff st ON st.id = rec.issued_by_staff_id
      LEFT JOIN users su ON su.id = st.user_id
      WHERE rec.id = ?
    `, id);
  }

  async voidReceipt(actor: AuthUser, id: number, reason?: string | null) {
    const receipt = await this.get("receipts", id) as Record<string, unknown> | null;
    if (!receipt) throw new Error("Receipt not found");
    if (receipt.status !== "issued") throw new Error("Invalid workflow transition");
    await this.repo.run("UPDATE receipts SET status = 'voided', voided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), void_reason = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", reason ?? null, id);
    await this.repo.audit(actor.id, actor.staffId, "admin.receipt.voided", "receipt", id);
    return this.receipt(id);
  }

  async listIdentityDocuments(actor: AuthUser, includeGhanaCard: boolean) {
    const typeClause = includeGhanaCard
      ? "document_type IN ('student_card', 'ghana_card')"
      : "document_type = 'student_card'";
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT id, resident_id, document_type, status, rejection_reason, verified_at,
           (SELECT u.display_name FROM staff s JOIN users u ON u.id=s.user_id WHERE s.id=documents.verified_by_staff_id) AS reviewer_name,
           original_filename, content_type, size_bytes, created_at
         FROM documents
        WHERE ${typeClause}
          AND status NOT IN ('deleted', 'archived')
        ORDER BY id DESC`
    );
    const documents = await this.attachLastAccessed((rows.results ?? []) as Record<string, unknown>[]);
    let restrictedResidentIds: number[] = [];
    if (!includeGhanaCard) {
      const restricted = await this.repo.all<{ resident_id: number }>(
        `SELECT DISTINCT resident_id FROM documents
          WHERE document_type = 'ghana_card'
            AND status NOT IN ('deleted', 'archived')
            AND resident_id IS NOT NULL`
      );
      restrictedResidentIds = (restricted.results ?? [])
        .map((row) => Number(row.resident_id))
        .filter((id) => Number.isInteger(id) && id > 0);
    }
    await this.repo.audit(actor.id, actor.staffId, "admin.identity_document.listed", "document", null, {
      resultCount: documents.length,
      includedGhanaCard: includeGhanaCard
    });
    return { documents, restrictedResidentIds };
  }

  async identityDocument(actor: AuthUser, id: number, includeSensitive = false) {
    const doc = await this.loadIdentityDocumentMeta(id, includeSensitive);
    await this.repo.audit(actor.id, actor.staffId, "admin.identity_document.metadata_accessed", "document", id, { documentType: doc.document_type });
    const [withAccess] = await this.attachLastAccessed([doc]);
    return withAccess;
  }

  async identityDocumentContent(actor: AuthUser, id: number, allowGhanaCard: boolean) {
    const doc = await this.loadIdentityDocumentMeta(id, allowGhanaCard);
    const stored = await this.loadStoredObject(id);
    await this.repo.audit(actor.id, actor.staffId, "admin.identity_document.content_accessed", "document", id, { documentType: doc.document_type });
    return { object: stored.object, document: doc };
  }

  async paymentSlipContent(actor: AuthUser, paymentId: number) {
    const payment = await this.get("payments", paymentId) as Record<string, unknown> | null;
    if (!payment) throw new Error("Payment not found");
    const doc = await this.repo.first<{ id: number; original_filename: string | null; content_type: string | null }>(
      `SELECT id, original_filename, content_type FROM documents
        WHERE payment_id = ? AND document_type = 'payment_slip' AND status NOT IN ('deleted', 'archived')
        ORDER BY id DESC`,
      paymentId
    );
    if (!doc) throw new Error("Payment slip not found");
    const stored = await this.loadStoredObject(Number(doc.id));
    await this.repo.audit(actor.id, actor.staffId, "admin.payment.slip_accessed", "document", Number(doc.id), { paymentId });
    return { object: stored.object, document: doc };
  }

  async receiptPdfContent(actor: AuthUser, receiptId: number) {
    const receipt = await this.get("receipts", receiptId) as Record<string, unknown> | null;
    if (!receipt) throw new Error("Receipt not found");
    const doc = await this.repo.first<{ id: number; original_filename: string | null; content_type: string | null }>(
      `SELECT id, original_filename, content_type FROM documents
        WHERE receipt_id = ? AND document_type = 'receipt_pdf' AND status NOT IN ('deleted', 'archived')
        ORDER BY id DESC`,
      receiptId
    );
    if (!doc) throw new Error("Receipt PDF not found");
    const stored = await this.loadStoredObject(Number(doc.id));
    await this.repo.audit(actor.id, actor.staffId, "admin.receipt.pdf_accessed", "document", Number(doc.id), { receiptId });
    return { object: stored.object, document: doc };
  }

  private async loadIdentityDocumentMeta(id: number, includeSensitive: boolean) {
    const doc = await this.repo.first<Record<string, unknown>>(
      `SELECT id, resident_id, document_type, status, rejection_reason, verified_at,
           (SELECT u.display_name FROM staff s JOIN users u ON u.id=s.user_id WHERE s.id=documents.verified_by_staff_id) AS reviewer_name,
           original_filename, content_type, size_bytes, created_at
         FROM documents
        WHERE id = ? AND document_type IN ('student_card', 'ghana_card') AND status NOT IN ('deleted')`,
      id
    );
    if (!doc) throw new Error("Document not found");
    if (doc.document_type === "ghana_card" && !includeSensitive) throw new Error("Forbidden");
    return doc;
  }

  private async loadStoredObject(id: number) {
    if (!this.documents) throw new Error("Document storage is not configured");
    const stored = await this.repo.first<{ r2_key: string }>("SELECT r2_key FROM documents WHERE id = ?", id);
    if (!stored?.r2_key) throw new Error("Document content not found");
    const object = await this.documents.get(stored.r2_key);
    if (!object) throw new Error("Document content not found");
    return { object };
  }

  private async attachLastAccessed(documents: Record<string, unknown>[]) {
    const ids = documents
      .map((doc) => Number(doc.id))
      .filter((id) => Number.isInteger(id) && id > 0);
    if (!ids.length) return documents;
    const placeholders = ids.map(() => "?").join(",");
    const rows = await this.repo.all<{ entity_id: number; last_accessed_at: string; last_accessed_by: string | null }>(
      `SELECT al.entity_id, al.created_at AS last_accessed_at, u.display_name AS last_accessed_by
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_user_id
        WHERE al.entity_type = 'document'
          AND al.action IN (
            'admin.identity_document.content_accessed',
            'admin.identity_document.accessed',
            'admin.payment.slip_accessed',
            'admin.receipt.pdf_accessed'
          )
          AND al.entity_id IN (${placeholders})
        ORDER BY al.id DESC`,
      ...ids
    );
    const latest = new Map<number, { last_accessed_at: string; last_accessed_by: string | null }>();
    for (const row of rows.results ?? []) {
      const id = Number(row.entity_id);
      if (!latest.has(id)) {
        latest.set(id, { last_accessed_at: String(row.last_accessed_at), last_accessed_by: row.last_accessed_by ?? null });
      }
    }
    return documents.map((doc) => {
      const access = latest.get(Number(doc.id));
      return access ? { ...doc, ...access } : { ...doc, last_accessed_at: null, last_accessed_by: null };
    });
  }

  async updateIdentityDocumentStatus(actor: AuthUser, id: number, status: "verified" | "rejected", reason?: string | null) {
    if (!actor.staffId || !hasPermission(actor.role, "document:write")) throw new Error("Forbidden");
    const doc = await this.repo.first<Record<string, unknown>>("SELECT id, document_type, status FROM documents WHERE id = ? AND document_type IN ('student_card', 'ghana_card')", id);
    if (!doc) throw new Error("Document not found");
    if (doc.document_type === "ghana_card" && !hasPermission(actor.role, "document:ghana_card")) throw new Error("Forbidden");
    if (!["uploaded", "verified", "rejected"].includes(String(doc.status))) throw new Error("Invalid document state");
    if (status === "rejected" && !reason?.trim()) throw new Error("Document rejection reason is required");
    if (doc.status === status) return this.repo.first("SELECT id,resident_id,document_type,status,rejection_reason,original_filename,content_type,size_bytes,created_at,verified_at FROM documents WHERE id=?",id);
    const result = await this.repo.run(`UPDATE documents SET status = ?, rejection_reason = ?, verified_by_staff_id = ?, verified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = ?`, status, status === "rejected" ? reason!.trim() : null, actor.staffId, id, doc.status);
    if (!(Number(result.meta.changes) > 0)) throw new Error("Document changed; refresh before reviewing again");
    await this.repo.audit(actor.id, actor.staffId, `admin.identity_document.${status}`, "document", id, { documentType: doc.document_type, reason: status === "rejected" ? reason!.trim() : null });
    return this.repo.first("SELECT id, resident_id, document_type, status, rejection_reason, original_filename, content_type, size_bytes, created_at, verified_at FROM documents WHERE id = ?", id);
  }

  async documentHistory(actor: AuthUser, id: number) {
    await this.identityDocument(actor, id, hasPermission(actor.role, "document:ghana_card"));
    return this.repo.all(`SELECT dd.id, dd.status, dd.reason, dd.created_at, u.display_name AS reviewer_name
      FROM document_decisions dd JOIN staff s ON s.id=dd.staff_id JOIN users u ON u.id=s.user_id
      WHERE dd.document_id=? ORDER BY dd.id DESC`, id);
  }

  async completeLegacyDocumentReview(actor: AuthUser,id:number,reason:string) {
    if(!actor.staffId||!hasPermission(actor.role,"application:write"))throw new Error("Forbidden");
    if(!reason.trim())throw new Error("Application review reason is required");
    const result=await this.repo.run(`UPDATE legacy_document_reviews SET status='reviewed',reviewed_by_staff_id=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),reason=?
      WHERE application_id=? AND status='needs_review'
      AND EXISTS(SELECT 1 FROM applications a WHERE a.id=application_id
        AND EXISTS(SELECT 1 FROM documents d WHERE d.resident_id=a.resident_id AND d.document_type='ghana_card' AND d.status='verified')
        AND (NOT EXISTS(SELECT 1 FROM residents r WHERE r.id=a.resident_id AND r.resident_kind='student')
          OR EXISTS(SELECT 1 FROM documents d WHERE d.resident_id=a.resident_id AND d.document_type='student_card' AND d.status='verified')))`,actor.staffId,reason.trim(),id);
    if(Number(result.meta.changes)!==1)throw new Error("Application legacy review requires all mandatory documents to be verified");
    await this.repo.audit(actor.id,actor.staffId,"admin.application.legacy_documents_reviewed","application",id,{reason:reason.trim()});
    return this.applicationReviewDetails(id);
  }

  async applicationReviewDetails(id: number) {
    const application = await this.repo.first<Record<string, unknown>>(`SELECT a.*, u.display_name AS reviewer_name,
      CASE WHEN EXISTS(SELECT 1 FROM documents d WHERE d.resident_id=a.resident_id AND d.document_type='ghana_card' AND d.status='verified')
        AND (NOT EXISTS(SELECT 1 FROM residents r WHERE r.id=a.resident_id AND r.resident_kind='student')
          OR EXISTS(SELECT 1 FROM documents d WHERE d.resident_id=a.resident_id AND d.document_type='student_card' AND d.status='verified')) THEN 1 ELSE 0 END AS mandatory_documents_verified,
      (SELECT b.id FROM bookings b WHERE b.application_id=a.id AND b.status IN ('pending','confirmed') ORDER BY b.id DESC LIMIT 1) AS linked_booking_id,
      lr.status AS legacy_document_review_status
      FROM applications a LEFT JOIN staff s ON s.id=a.reviewed_by_staff_id LEFT JOIN users u ON u.id=s.user_id
      LEFT JOIN legacy_document_reviews lr ON lr.application_id=a.id WHERE a.id=?`, id);
    if (!application) throw new Error("Application not found");
    return application;
  }

  async createMaintenance(actor: AuthUser, data: { residentId?: number | null; roomId?: number | null; bedId?: number | null; category: string; priority?: string; title: string; description?: string | null }) {
    if (data.residentId != null) {
      const stay = await this.repo.first<{ id: number }>(
        `SELECT id FROM allocations WHERE resident_id = ? AND ${CURRENT_STAY_SQL} LIMIT 1`,
        data.residentId
      );
      if (!stay) throw new Error("Invalid workflow transition: an active allocation is required");
    }
    const number = await this.repo.allocateMaintenanceRequestNumber();
    const res = await this.repo.run(
      "INSERT INTO maintenance_requests (request_number, resident_id, room_id, bed_id, category, priority, status, title, description) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)",
      number, data.residentId ?? null, data.roomId ?? null, data.bedId ?? null, data.category, data.priority ?? "normal", data.title, data.description ?? null
    );
    await this.repo.audit(actor.id, actor.staffId, actor.userType === "resident" ? "resident.maintenance.created" : "admin.maintenance.created", "maintenance_request", res.meta.last_row_id, { requestNumber: number });
    return this.get("maintenance_requests", Number(res.meta.last_row_id));
  }

  async assignMaintenance(actor: AuthUser, id: number, staffId: number) {
    const req = await this.get("maintenance_requests", id) as Record<string, unknown> | null;
    if (!req) throw new Error("Maintenance request not found");
    if (!["open", "assigned"].includes(String(req.status))) throw new Error("Invalid workflow transition");
    const staff = await this.repo.first("SELECT st.id FROM staff st JOIN roles r ON r.id = st.role_id WHERE st.id = ? AND st.status = 'active' AND r.code IN ('maintenance', 'manager', 'super_admin')", staffId);
    if (!staff) throw new Error("Staff cannot be assigned to maintenance");
    await this.repo.run("UPDATE maintenance_requests SET assigned_to_staff_id = ?, status = 'assigned', assigned_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", staffId, id);
    await this.repo.audit(actor.id, actor.staffId, "admin.maintenance.assigned", "maintenance_request", id, { staffId });
    return this.get("maintenance_requests", id);
  }

  async updateMaintenanceStatus(actor: AuthUser, id: number, status: MaintenanceStatus) {
    const req = await this.get("maintenance_requests", id) as Record<string, unknown> | null;
    if (!req) throw new Error("Maintenance request not found");
    const allowed: Record<MaintenanceStatus, MaintenanceStatus[]> = {
      open: ["assigned", "cancelled"],
      assigned: ["in_progress", "cancelled"],
      in_progress: ["resolved", "cancelled"],
      resolved: ["closed", "in_progress"],
      closed: ["archived"],
      cancelled: ["archived"],
      archived: []
    };
    if (!allowed[req.status as MaintenanceStatus]?.includes(status)) throw new Error("Invalid workflow transition");
    await this.repo.run(
      "UPDATE maintenance_requests SET status = ?, started_at = CASE WHEN ? = 'in_progress' THEN COALESCE(started_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ELSE started_at END, resolved_at = CASE WHEN ? = 'resolved' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE resolved_at END, closed_at = CASE WHEN ? = 'closed' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE closed_at END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      status, status, status, status, id
    );
    const action = status === "in_progress" ? "admin.maintenance.started" : `admin.maintenance.${status}`;
    await this.repo.audit(actor.id, actor.staffId, action, "maintenance_request", id);
    return this.get("maintenance_requests", id);
  }

  async listAnnouncements(limit: number, offset: number, search?: string, status?: string | null, severity?: string | null) {
    const statuses = ["draft", "published", "expired", "archived"];
    const severities = ["normal", "important", "high_alert"];
    if (status && status !== "all" && !statuses.includes(status)) throw new Error("Invalid announcement status");
    if (severity && severity !== "all" && !severities.includes(severity)) throw new Error("Invalid announcement severity");
    const where: string[] = [];
    const binds: unknown[] = [];
    const term = search?.trim();
    if (term) {
      where.push("(title LIKE ? OR audience LIKE ? OR status LIKE ? OR severity LIKE ?)");
      binds.push(`%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`);
    }
    if (status && status !== "all") { where.push("status = ?"); binds.push(status); }
    if (severity && severity !== "all") { where.push("severity = ?"); binds.push(severity); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = await this.repo.first<{ total: number }>(`SELECT COUNT(*) AS total FROM announcements ${clause}`, ...binds);
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT * FROM announcements ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`,
      ...binds,
      limit,
      offset
    );
    return {
      results: await Promise.all((rows.results ?? []).map((row) => this.decorateAnnouncement(row))),
      total: Number(totalRow?.total ?? (rows.results ?? []).length)
    };
  }

  async announcement(id: number) {
    const row = await this.get("announcements", id) as Record<string, unknown> | null;
    if (!row) throw new Error("Announcement not found");
    return this.decorateAnnouncement(row);
  }

  async createAnnouncement(actor: AuthUser, data: { title: string; body: string; audience?: string; severity?: string; channels?: string[]; startsAt?: string | null; expiresAt?: string | null }) {
    const audience = this.assertAnnouncementValue(data.audience ?? "all", announcementAudiences, "Invalid announcement audience") as AnnouncementAudience;
    const severity = this.assertAnnouncementValue(data.severity ?? "normal", announcementSeverities, "Invalid announcement severity") as AnnouncementSeverity;
    const channels = this.normalizeAnnouncementChannels(data.channels, audience);
    const res = await this.repo.run(
      "INSERT INTO announcements (title, body, audience, severity, status, starts_at, expires_at, created_by_staff_id) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?)",
      data.title,
      data.body,
      audience,
      severity,
      data.startsAt ?? null,
      data.expiresAt ?? null,
      actor.staffId
    );
    const id = Number(res.meta.last_row_id);
    await this.replaceAnnouncementChannels(id, channels);
    await this.repo.audit(actor.id, actor.staffId, "admin.announcement.created", "announcement", id, { severity, audience, channels });
    return this.announcement(id);
  }

  async updateAnnouncement(actor: AuthUser, id: number, data: { title?: string | null; body?: string | null; audience?: string | null; severity?: string | null; channels?: string[] | null; startsAt?: string | null; expiresAt?: string | null }) {
    const ann = await this.get("announcements", id) as Record<string, unknown> | null;
    if (!ann) throw new Error("Announcement not found");
    const audience = data.audience ? this.assertAnnouncementValue(data.audience, announcementAudiences, "Invalid announcement audience") as AnnouncementAudience : ann.audience as AnnouncementAudience;
    const severity = data.severity ? this.assertAnnouncementValue(data.severity, announcementSeverities, "Invalid announcement severity") as AnnouncementSeverity : ann.severity as AnnouncementSeverity;
    await this.repo.run(
      "UPDATE announcements SET title = COALESCE(?, title), body = COALESCE(?, body), audience = ?, severity = ?, starts_at = COALESCE(?, starts_at), expires_at = COALESCE(?, expires_at), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      data.title ?? null,
      data.body ?? null,
      audience,
      severity,
      data.startsAt ?? null,
      data.expiresAt ?? null,
      id
    );
    if (data.channels) await this.replaceAnnouncementChannels(id, this.normalizeAnnouncementChannels(data.channels, audience));
    await this.repo.audit(actor.id, actor.staffId, "admin.announcement.updated", "announcement", id);
    return this.announcement(id);
  }

  async publishAnnouncement(actor: AuthUser, id: number, options: { confirmHighAlert?: boolean; idempotencyKey?: string } = {}) {
    const ann = await this.announcement(id) as Record<string, unknown> & { channels: AnnouncementChannel[] };
    if (ann.status !== "draft") throw new Error("Invalid workflow transition");
    if (ann.severity === "high_alert" && !options.confirmHighAlert) throw new Error("High alert publication requires confirmation");
    await this.repo.run("UPDATE announcements SET status = 'published', published_by_staff_id = ?, published_at = COALESCE(published_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", actor.staffId, id);
    await this.deliverAnnouncement(ann, options.idempotencyKey ?? `publish-${id}`);
    await this.repo.audit(actor.id, actor.staffId, "admin.announcement.published", "announcement", id, { channels: ann.channels, severity: ann.severity });
    return this.announcement(id);
  }

  async updateAnnouncementStatus(actor: AuthUser, id: number, status: AnnouncementStatus) {
    const ann = await this.get("announcements", id) as Record<string, unknown> | null;
    if (!ann) throw new Error("Announcement not found");
    const allowed: Record<AnnouncementStatus, AnnouncementStatus[]> = { draft: ["published", "archived"], published: ["expired", "archived"], expired: ["archived"], archived: [] };
    if (!allowed[ann.status as AnnouncementStatus]?.includes(status)) throw new Error("Invalid workflow transition");
    if (status === "published") return this.publishAnnouncement(actor, id, { confirmHighAlert: ann.severity !== "high_alert" });
    await this.repo.run("UPDATE announcements SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, id);
    await this.repo.audit(actor.id, actor.staffId, `admin.announcement.${status}`, "announcement", id);
    return this.announcement(id);
  }

  announcementReport() {
    return this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM announcements WHERE status = 'published' AND (starts_at IS NULL OR starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) AS published,
        (SELECT COUNT(*) FROM announcements WHERE status = 'draft') AS drafts,
        (SELECT COUNT(*) FROM announcements WHERE severity = 'high_alert' AND status IN ('draft', 'published')) AS high_alerts,
        (SELECT COUNT(*) FROM announcements WHERE status = 'published' AND expires_at IS NOT NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+7 days')) AS expiring_soon
    `);
  }

  publicAnnouncements() {
    return this.repo.all(`
      SELECT a.id, a.title, a.body, a.severity, a.audience, a.published_at, a.starts_at, a.expires_at
      FROM announcements a
      JOIN announcement_channels c ON c.announcement_id = a.id AND c.channel = 'public_website' AND c.status = 'enabled'
      WHERE a.status = 'published'
        AND (a.starts_at IS NULL OR a.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        AND (a.expires_at IS NULL OR a.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ORDER BY CASE a.severity WHEN 'high_alert' THEN 3 WHEN 'important' THEN 2 ELSE 1 END DESC, COALESCE(a.starts_at, a.published_at, a.created_at) DESC
      LIMIT 25
    `);
  }

  async listMessages(limit: number, offset: number, filters: { search?: string; status?: string | null; targetType?: string | null; channel?: string | null } = {}) {
    const statuses = ["draft", "queued", "sent", "partially_failed", "failed", "archived"];
    if (filters.status && filters.status !== "all" && !statuses.includes(filters.status)) throw new Error("Invalid message status");
    const where: string[] = [];
    const binds: unknown[] = [];
    if (filters.search) {
      where.push("(m.subject LIKE ? OR m.target_label LIKE ? OR m.status LIKE ? OR m.target_type LIKE ?)");
      binds.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }
    if (filters.status && filters.status !== "all") { where.push("m.status = ?"); binds.push(filters.status); }
    if (filters.targetType) { where.push("m.target_type = ?"); binds.push(filters.targetType); }
    if (filters.channel) { where.push("EXISTS (SELECT 1 FROM message_channels mc WHERE mc.message_id = m.id AND mc.channel = ? AND mc.status = 'enabled')"); binds.push(filters.channel); }
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT m.*, u.display_name AS sent_by_name,
        (SELECT COUNT(*) FROM message_recipient_snapshots rs WHERE rs.message_id = m.id) AS recipient_count
       FROM messages m
       LEFT JOIN staff st ON st.id = m.sent_by_staff_id
       LEFT JOIN users u ON u.id = st.user_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY m.id DESC LIMIT ? OFFSET ?`,
      ...binds,
      limit,
      offset
    );
    const countRows = await this.repo.all<{ status: string; count: number }>("SELECT status, COUNT(*) AS count FROM messages GROUP BY status");
    const counts: Record<string, number> = {};
    for (const row of countRows.results ?? []) {
      if (row.status != null && row.count != null) counts[String(row.status)] = Number(row.count);
    }
    const totalRow = await this.repo.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM messages m ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`,
      ...binds
    );
    return {
      results: await Promise.all((rows.results ?? []).map((row) => this.decorateMessage(row, false))),
      total: totalRow ? Number(totalRow.total) : (rows.results ?? []).length,
      counts
    };
  }

  async message(id: number, includeRecipients = false) {
    const row = await this.repo.first<Record<string, unknown>>(
      `SELECT m.*, u.display_name AS sent_by_name,
        (SELECT COUNT(*) FROM message_recipient_snapshots rs WHERE rs.message_id = m.id) AS recipient_count
       FROM messages m
       LEFT JOIN staff st ON st.id = m.sent_by_staff_id
       LEFT JOIN users u ON u.id = st.user_id
       WHERE m.id = ?`,
      id
    );
    if (!row) throw new Error("Message not found");
    return this.decorateMessage(row, includeRecipients);
  }

  async previewMessageTarget(data: { targetType: string; targetIds?: number[]; group?: string | null; academicSessionId?: number | null; staffRoleCodes?: string[]; staffIds?: number[] }) {
    const targetType = this.assertMessageValue(data.targetType, messageTargetTypes, "Invalid message target type") as MessageTargetType;
    const recipients = await this.resolveMessageRecipients({ ...data, targetType });
    return this.messagePreview(targetType, recipients, data);
  }

  async createMessage(actor: AuthUser, data: { subject: string; body: string; targetType: string; targetIds?: number[]; group?: string | null; academicSessionId?: number | null; staffRoleCodes?: string[]; staffIds?: number[]; channels: string[] }) {
    const targetType = this.assertMessageValue(data.targetType, messageTargetTypes, "Invalid message target type") as MessageTargetType;
    const channels = this.normalizeMessageChannels(data.channels);
    const target = await this.messagePreview(targetType, await this.resolveMessageRecipients({ ...data, targetType }), data);
    if (!target.totalRecipients) throw new Error("No target recipients matched");
    const config = JSON.stringify({ targetIds: data.targetIds ?? [], group: data.group ?? null, academicSessionId: data.academicSessionId ?? null, staffRoleCodes: data.staffRoleCodes ?? [], staffIds: data.staffIds ?? [] });
    const res = await this.repo.run(
      "INSERT INTO messages (subject, body, target_type, target_label, target_config_json, status, created_by_staff_id) VALUES (?, ?, ?, ?, ?, 'draft', ?)",
      data.subject,
      data.body,
      targetType,
      target.targetLabel,
      config,
      actor.staffId
    );
    const id = Number(res.meta.last_row_id);
    await this.replaceMessageChannels(id, channels);
    await this.repo.audit(actor.id, actor.staffId, "admin.message.created", "message", id, { targetType, resolvedRecipientCount: target.totalRecipients, channels });
    return this.message(id);
  }

  async sendMessage(actor: AuthUser, id: number, options: { idempotencyKey: string }) {
    const msg = await this.message(id) as Record<string, unknown> & { channels: MessageChannel[] };
    if (msg.status !== "draft" && msg.status !== "queued") throw new Error("Invalid workflow transition");
    if (!options.idempotencyKey) throw new Error("idempotencyKey is required");
    const existing = await this.repo.first("SELECT id FROM messages WHERE id = ? AND idempotency_key = ?", id, options.idempotencyKey);
    if (existing && msg.status !== "draft" && msg.status !== "queued") return this.message(id, true);
    await this.repo.run("UPDATE messages SET status = 'queued', idempotency_key = COALESCE(idempotency_key, ?), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", options.idempotencyKey, id);
    const recipients = await this.resolveMessageRecipients({ targetType: msg.target_type as MessageTargetType, ...(this.parseJson(String(msg.target_config_json ?? "{}"))) });
    await this.snapshotMessageRecipients(id, recipients);
    const snapshots = await this.repo.all<Record<string, unknown>>("SELECT * FROM message_recipient_snapshots WHERE message_id = ? ORDER BY id", id);
    const channels = msg.channels;
    let sent = 0;
    let failed = 0;
    for (const snapshot of snapshots.results ?? []) {
      if (channels.includes("portal") && Number(snapshot.portal_eligible) === 1) {
        await this.repo.run("INSERT OR IGNORE INTO portal_message_deliveries (message_id, recipient_snapshot_id, user_id, status) VALUES (?, ?, ?, 'unread')", id, snapshot.id, snapshot.user_id);
        sent += 1;
      }
      for (const channel of channels.filter((c) => c === "sms" || c === "email") as MessageExternalChannel[]) {
        const eligible = channel === "sms" ? Number(snapshot.sms_eligible) === 1 : Number(snapshot.email_eligible) === 1;
        if (!eligible) continue;
        const result = await this.messageDelivery.send({ messageId: id, recipientSnapshotId: Number(snapshot.id), channel, subject: String(msg.subject), body: String(msg.body) });
        if (result.status === "failed") failed += 1;
        else sent += 1;
        try {
          await this.repo.run(
            "INSERT INTO message_delivery_attempts (message_id, recipient_snapshot_id, channel, status, provider_message_id, provider_status, failure_reason, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            id,
            snapshot.id,
            channel,
            result.status,
            result.providerMessageId ?? null,
            result.providerStatus ?? null,
            result.failureReason ?? null,
            options.idempotencyKey
          );
        } catch (error) {
          if (!String((error as Error).message).includes("UNIQUE")) throw error;
        }
      }
    }
    const status: MessageStatus = failed > 0 && sent > 0 ? "partially_failed" : failed > 0 ? "failed" : "sent";
    await this.repo.run("UPDATE messages SET status = ?, sent_by_staff_id = ?, sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, actor.staffId, id);
    await this.repo.audit(actor.id, actor.staffId, "admin.message.sent", "message", id, { targetType: msg.target_type, resolvedRecipientCount: snapshots.results?.length ?? 0, channels, status });
    return this.message(id, true);
  }

  async archiveMessage(actor: AuthUser, id: number) {
    const msg = await this.message(id) as Record<string, unknown>;
    if (msg.status === "archived") return msg;
    await this.repo.run("UPDATE messages SET status = 'archived', archived_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", id);
    await this.repo.audit(actor.id, actor.staffId, "admin.message.archived", "message", id);
    return this.message(id, true);
  }

  operationalOverview() {
    return this.dashboard();
  }

  async occupancyReport(academicSessionId?: number | null) {
    const summary = await this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM beds WHERE status = 'available') AS total_usable_beds,
        (SELECT COUNT(*) FROM allocations WHERE status = 'active' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS occupied_beds,
        ((SELECT COUNT(*) FROM beds WHERE status = 'available') - (SELECT COUNT(*) FROM allocations WHERE status = 'active' ${academicSessionId ? "AND academic_session_id = ?" : ""})) AS available_beds
    `, ...(academicSessionId ? [academicSessionId, academicSessionId] : []));
    const rooms = await this.repo.all(`
      SELECT r.room_code, r.capacity AS configured_capacity, r.gender_policy, r.status AS room_status,
        (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'available') AS active_bed_count,
        (SELECT COUNT(*) FROM allocations a JOIN beds b ON b.id = a.bed_id WHERE b.room_id = r.id AND a.status = 'active' ${academicSessionId ? "AND a.academic_session_id = ?" : ""}) AS occupied_bed_count,
        (SELECT amount_minor FROM room_rates rr WHERE rr.room_id = r.id ${academicSessionId ? "AND rr.academic_session_id = ?" : ""} AND rr.status = 'active' LIMIT 1) AS active_rate_minor
      FROM rooms r ORDER BY r.room_code
    `, ...(academicSessionId ? [academicSessionId, academicSessionId] : []));
    const usable = Number(summary?.total_usable_beds ?? 0);
    const occupied = Number(summary?.occupied_beds ?? 0);
    return { ...summary, occupancy_percentage: usable ? Math.round((occupied * 10000) / usable) / 100 : 0, rooms: rooms.results ?? [] };
  }

  /**
   * Dashboard finance snapshot.
   * Stage 2L-L: expected revenue / paid classification use agreement obligation
   * (accommodation + maintenance), matching reportFinance / agreement-financial.
   */
  financialReport() {
    return this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COALESCE(SUM(total_amount_minor + COALESCE(maintenance_fee_minor, 0)), 0) FROM bookings WHERE status IN ('pending', 'confirmed', 'completed')) AS expected_booking_revenue,
        (SELECT COALESCE(SUM(amount_minor - refunded_amount_minor), 0) FROM payments WHERE status = 'verified') AS verified_payments,
        (SELECT COALESCE(SUM(amount_minor), 0) FROM payments WHERE status IN ('verified', 'refunded')) AS gross_verified_payments,
        ((SELECT COALESCE(SUM(total_amount_minor + COALESCE(maintenance_fee_minor, 0)), 0) FROM bookings WHERE status IN ('pending', 'confirmed', 'completed')) - (SELECT COALESCE(SUM(amount_minor - refunded_amount_minor), 0) FROM payments WHERE status = 'verified')) AS outstanding_booking_balances,
        (SELECT COALESCE(SUM(amount_minor), 0) FROM payments WHERE status IN ('pending', 'submitted')) AS pending_submitted_payment_totals,
        (SELECT COALESCE(SUM(refunded_amount_minor), 0) FROM payments) AS refunded_totals,
        (SELECT COALESCE(SUM(amount_minor), 0) FROM refunds WHERE status IN ('requested', 'approved')) AS open_refund_totals,
        (SELECT COUNT(*) FROM bookings b WHERE b.status IN ('pending', 'confirmed', 'completed') AND (b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)) <= (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified')) AS fully_paid_bookings,
        (SELECT COUNT(*) FROM bookings b WHERE b.status IN ('pending', 'confirmed', 'completed') AND (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified') > 0 AND (b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)) > (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified')) AS partially_paid_bookings,
        (SELECT COUNT(*) FROM bookings b WHERE b.status IN ('pending', 'confirmed', 'completed') AND (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified') = 0) AS unpaid_bookings,
        (SELECT COUNT(*) FROM bookings WHERE payment_attention_required = 1) AS bookings_requiring_payment_attention
    `);
  }

  applicationBookingReport(academicSessionId?: number | null) {
    return this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM applications WHERE status = 'draft' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS draft_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'submitted' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS submitted_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'under_review' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS under_review_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'approved' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS approved_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'rejected' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS rejected_applications,
        (SELECT COUNT(*) FROM applications WHERE status = 'cancelled' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS cancelled_applications,
        (SELECT COUNT(*) FROM bookings WHERE status = 'pending' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS pending_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS confirmed_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'cancelled' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS cancelled_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'expired' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS expired_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'completed' ${academicSessionId ? "AND academic_session_id = ?" : ""}) AS completed_bookings
    `, ...(academicSessionId ? Array(11).fill(academicSessionId) : []));
  }

  maintenanceReport() {
    return this.repo.first<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM maintenance_requests WHERE status = 'open') AS open,
        (SELECT COUNT(*) FROM maintenance_requests WHERE status = 'assigned') AS assigned,
        (SELECT COUNT(*) FROM maintenance_requests WHERE status = 'in_progress') AS in_progress,
        (SELECT COUNT(*) FROM maintenance_requests WHERE status = 'resolved') AS resolved,
        (SELECT COUNT(*) FROM maintenance_requests WHERE status = 'closed') AS closed,
        (SELECT COUNT(*) FROM maintenance_requests WHERE priority = 'urgent' AND status NOT IN ('closed', 'archived', 'cancelled')) AS urgent
    `);
  }

  async reportOverview(filters: { academicSessionId?: number | null } = {}) {
    const [overview, occupancy, applicationsBookings, maintenance] = await Promise.all([
      this.operationalOverview(),
      this.occupancyReport(filters.academicSessionId),
      this.applicationBookingReport(filters.academicSessionId),
      this.maintenanceReport()
    ]);
    return { scope: { academicSession: filters.academicSessionId ? "selected_session" : "all_sessions" }, overview, occupancy, applicationsBookings, maintenance };
  }

  async reportOccupancy(filters: { academicSessionId?: number | null } = {}) {
    return this.occupancyReport(filters.academicSessionId);
  }

  async reportResidents(filters: { status?: string | null; academicSessionId?: number | null } = {}) {
    const where: string[] = ["u.status = 'active'"];
    const binds: unknown[] = [];
    if (filters.status) { where.push("r.status = ?"); binds.push(filters.status); }
    const counts = await this.repo.all<Record<string, unknown>>("SELECT r.status, COUNT(*) AS count FROM residents r JOIN users u ON u.id = r.user_id WHERE u.status = 'active' GROUP BY r.status ORDER BY r.status");
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT r.id, r.resident_code, r.first_name, r.last_name, r.student_id, r.status,
        i.name AS institution_name,
        room.room_code, b.label AS bed_label, a.starts_on AS assigned_date
       FROM residents r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       LEFT JOIN allocations a ON a.resident_id = r.id AND a.status = 'active' ${filters.academicSessionId ? "AND a.academic_session_id = ?" : ""}
       LEFT JOIN beds b ON b.id = a.bed_id
       LEFT JOIN rooms room ON room.id = b.room_id
       WHERE ${where.join(" AND ")}
       ORDER BY r.resident_code`,
      ...(filters.academicSessionId ? [filters.academicSessionId] : []),
      ...binds
    );
    return { statusCounts: counts.results ?? [], residents: rows.results ?? [] };
  }

  async reportApplicationsBookings(filters: { academicSessionId?: number | null; bookingStatus?: string | null } = {}) {
    const summary = await this.applicationBookingReport(filters.academicSessionId);
    const where: string[] = [];
    const binds: unknown[] = [];
    if (filters.academicSessionId) { where.push("b.academic_session_id = ?"); binds.push(filters.academicSessionId); }
    if (filters.bookingStatus) { where.push("b.status = ?"); binds.push(filters.bookingStatus); }
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT b.id, b.booking_number, b.status, b.total_amount_minor, b.currency, b.payment_attention_required,
        s.name AS academic_session_name,
        r.resident_code, r.first_name, r.last_name,
        room.room_code AS priced_room_code,
        COALESCE((SELECT SUM(p.amount_minor - p.refunded_amount_minor) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified'), 0) AS verified_amount_minor,
        (b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)) - COALESCE((SELECT SUM(p.amount_minor - p.refunded_amount_minor) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified'), 0) AS outstanding_amount_minor
       FROM bookings b
       JOIN residents r ON r.id = b.resident_id
       LEFT JOIN academic_sessions s ON s.id = b.academic_session_id
       LEFT JOIN rooms room ON room.id = b.priced_room_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY b.id DESC LIMIT 100`,
      ...binds
    );
    return { summary, bookings: rows.results ?? [] };
  }

  async reportFinance(filters: { academicSessionId?: number | null; dateFrom?: string | null; dateTo?: string | null } = {}) {
    const bookingWhere: string[] = ["b.status IN ('pending', 'confirmed', 'completed')"];
    const bookingBinds: unknown[] = [];
    if (filters.academicSessionId) { bookingWhere.push("b.academic_session_id = ?"); bookingBinds.push(filters.academicSessionId); }
    const paymentWhere: string[] = [];
    const paymentBinds: unknown[] = [];
    if (filters.dateFrom) { paymentWhere.push("p.created_at >= ?"); paymentBinds.push(filters.dateFrom); }
    if (filters.dateTo) { paymentWhere.push("p.created_at <= ?"); paymentBinds.push(filters.dateTo); }
    if (filters.academicSessionId) { paymentWhere.push("b.academic_session_id = ?"); paymentBinds.push(filters.academicSessionId); }
    const paymentScope = paymentWhere.length ? `AND ${paymentWhere.join(" AND ")}` : "";
    const summary = await this.repo.first<Record<string, unknown>>(
      `SELECT
        (SELECT COALESCE(SUM(b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)), 0) FROM bookings b WHERE ${bookingWhere.join(" AND ")}) AS expected_booking_revenue,
        (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id WHERE p.status = 'verified' ${paymentScope}) AS verified_payments,
        (SELECT COALESCE(SUM(p.amount_minor), 0) FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id WHERE p.status IN ('pending', 'submitted') ${paymentScope}) AS pending_submitted_payment_totals,
        (SELECT COALESCE(SUM(p.amount_minor), 0) FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id WHERE p.status IN ('verified', 'refunded') ${paymentScope}) AS gross_verified_payments,
        (SELECT COALESCE(SUM(p.refunded_amount_minor), 0) FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id WHERE 1 = 1 ${paymentScope}) AS refunded_totals,
        (SELECT COUNT(*) FROM bookings b WHERE ${bookingWhere.join(" AND ")} AND (b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)) <= (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified')) AS fully_paid_bookings,
        (SELECT COUNT(*) FROM bookings b WHERE ${bookingWhere.join(" AND ")} AND b.payment_attention_required = 1) AS bookings_requiring_payment_attention`,
      ...bookingBinds,
      ...paymentBinds,
      ...paymentBinds,
      ...paymentBinds,
      ...paymentBinds,
      ...bookingBinds,
      ...bookingBinds
    );
    const outstanding = await this.reportOutstanding(filters);
    const methods = await this.repo.all<Record<string, unknown>>(
      `SELECT p.method, COUNT(*) AS count, COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) AS verified_amount_minor
       FROM payments p
       LEFT JOIN bookings b ON b.id = p.booking_id
       WHERE p.status = 'verified' ${paymentScope}
       GROUP BY p.method ORDER BY p.method`,
      ...paymentBinds
    );
    return { summary: { ...summary, outstanding_booking_balances: outstanding.totalOutstandingMinor }, paymentMethods: methods.results ?? [], outstanding };
  }

  async reportOutstanding(filters: { academicSessionId?: number | null } = {}) {
    const where: string[] = ["b.status IN ('pending', 'confirmed', 'completed')"];
    const binds: unknown[] = [];
    if (filters.academicSessionId) { where.push("b.academic_session_id = ?"); binds.push(filters.academicSessionId); }
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT b.id, b.booking_number, b.status, b.total_amount_minor, b.maintenance_fee_minor, b.currency, b.payment_attention_required,
        b.lease_kind, b.academic_session_id,
        r.resident_code, r.first_name, r.last_name,
        COALESCE((SELECT SUM(p.amount_minor - p.refunded_amount_minor) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified'), 0) AS verified_amount_minor,
        (b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0)) - COALESCE((SELECT SUM(p.amount_minor - p.refunded_amount_minor) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified'), 0) AS outstanding_amount_minor
       FROM bookings b
       JOIN residents r ON r.id = b.resident_id
       WHERE ${where.join(" AND ")}
       ORDER BY outstanding_amount_minor DESC, b.id DESC`,
      ...binds
    );
    const balances = (rows.results ?? []).filter((row) => Number(row.outstanding_amount_minor ?? 0) > 0);
    return { totalOutstandingMinor: balances.reduce((sum, row) => sum + Number(row.outstanding_amount_minor ?? 0), 0), balances };
  }

  async reportMaintenance(filters: { dateFrom?: string | null; dateTo?: string | null } = {}) {
    const where: string[] = [];
    const binds: unknown[] = [];
    if (filters.dateFrom) { where.push("created_at >= ?"); binds.push(filters.dateFrom); }
    if (filters.dateTo) { where.push("created_at <= ?"); binds.push(filters.dateTo); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const [summary, byCategory, byPriority] = await Promise.all([
      this.repo.first<Record<string, unknown>>(`SELECT
        COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open,
        COALESCE(SUM(CASE WHEN status = 'assigned' THEN 1 ELSE 0 END), 0) AS assigned,
        COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress,
        COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved,
        COALESCE(SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END), 0) AS closed,
        COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled
       FROM maintenance_requests ${clause}`, ...binds),
      this.repo.all<Record<string, unknown>>(`SELECT category, COUNT(*) AS count FROM maintenance_requests ${clause} GROUP BY category ORDER BY category`, ...binds),
      this.repo.all<Record<string, unknown>>(`SELECT priority, COUNT(*) AS count FROM maintenance_requests ${clause} GROUP BY priority ORDER BY priority`, ...binds)
    ]);
    return { summary, byCategory: byCategory.results ?? [], byPriority: byPriority.results ?? [] };
  }

  async settingsOverview() {
    const [general, payment, activeSession] = await Promise.all([
      this.repo.first<Record<string, unknown>>("SELECT id, organization_name, admin_portal_title, resident_portal_title, support_email, support_phone, address_text, default_currency, application_availability, application_availability_note, application_opens_on, allocation_notice_days, created_at, updated_at FROM system_settings WHERE id = 1"),
      this.repo.first<Record<string, unknown>>("SELECT id, requirement_type, fixed_amount_minor, percentage_basis_points, currency, status, created_at, updated_at FROM payment_confirmation_settings WHERE id = 1"),
      this.repo.first<Record<string, unknown>>("SELECT id, code, name, starts_on, ends_on, status FROM academic_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1")
    ]);
    return {
      general: general ?? {
        id: 1,
        organization_name: "Kissmet Hostel",
        admin_portal_title: "Kissmet Admin Portal",
        resident_portal_title: "Kissmet Resident Portal",
        support_email: null,
        support_phone: null,
        address_text: null,
        default_currency: "GHS"
      },
      academic: { activeSession },
      paymentConfirmation: payment,
      applicationAvailability: {
        status: String(general?.application_availability ?? "open"),
        note: general?.application_availability_note ?? null,
        opensOn: general?.application_opens_on ?? null
      },
      allocationNoticeDays: Number(general?.allocation_notice_days ?? 14),
      communications: {
        smsProvider: "Development / Mock",
        emailProvider: "Development / Mock",
        secretsManagedIn: "Cloudflare environment secrets"
      },
      system: {
        runtime: "Cloudflare Workers",
        framework: "Hono",
        database: "Cloudflare D1",
        documentStorage: "Private Cloudflare R2",
        authentication: "Staff password sessions and resident institution/student ID OTP",
        auditLogging: "Enabled"
      }
    };
  }

  async updateGeneralSettings(actor: AuthUser, data: { organizationName: string; adminPortalTitle: string; residentPortalTitle: string; supportEmail?: string | null; supportPhone?: string | null; addressText?: string | null; defaultCurrency?: string | null }) {
    const currency = (data.defaultCurrency ?? "GHS").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Default currency must be a three-letter code");
    await this.repo.run(
      `INSERT INTO system_settings (id, organization_name, admin_portal_title, resident_portal_title, support_email, support_phone, address_text, default_currency)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET organization_name = excluded.organization_name, admin_portal_title = excluded.admin_portal_title, resident_portal_title = excluded.resident_portal_title, support_email = excluded.support_email, support_phone = excluded.support_phone, address_text = excluded.address_text, default_currency = excluded.default_currency, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
      data.organizationName,
      data.adminPortalTitle,
      data.residentPortalTitle,
      data.supportEmail ?? null,
      data.supportPhone ?? null,
      data.addressText ?? null,
      currency
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.settings.general_updated", "system_settings", 1, { defaultCurrency: currency });
    return (await this.settingsOverview()).general;
  }

  async updateApplicationAvailability(actor: AuthUser, data: { status: string; note?: string | null; opensOn?: string | null }) {
    if (!["open", "closed", "upcoming"].includes(data.status)) throw new Error("Invalid application availability");
    const opensOn = data.opensOn?.trim() || null;
    if (data.status === "upcoming" && (!opensOn || !/^\d{4}-\d{2}-\d{2}$/.test(opensOn))) throw new Error("Upcoming applications need an opening date");
    const note = data.note?.trim() || null;
    if (note && note.length > 500) throw new Error("Application note is too long");
    await this.repo.run(
      `UPDATE system_settings
       SET application_availability = ?, application_availability_note = ?, application_opens_on = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = 1`,
      data.status,
      note,
      data.status === "upcoming" ? opensOn : null
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.settings.application_availability", "system_settings", 1, { status: data.status, opensOn: data.status === "upcoming" ? opensOn : null });
    return readApplicationAvailability(this.repo);
  }

  async updateAllocationNoticeDays(actor: AuthUser, days: number) {
    if (!Number.isInteger(days) || days < 0 || days > 90) throw new Error("Allocation notice must be 0 to 90 days");
    await this.repo.run(
      "UPDATE system_settings SET allocation_notice_days = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1",
      days
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.settings.allocation_notice", "system_settings", 1, { days });
    return { days };
  }

  async updatePaymentConfirmationSettings(actor: AuthUser, data: { requirementType: string; fixedAmountMinor?: number | null; percentageBasisPoints?: number | null; currency?: string | null }) {
    if (!confirmationTypes.has(data.requirementType)) throw new Error("Invalid payment confirmation requirement");
    const currency = (data.currency ?? "GHS").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Currency must be a three-letter code");
    let fixed: number | null = null;
    let percentage: number | null = null;
    if (data.requirementType === "fixed") {
      if (!Number.isInteger(data.fixedAmountMinor) || Number(data.fixedAmountMinor) <= 0) throw new Error("Fixed amount must be positive");
      fixed = Number(data.fixedAmountMinor);
    }
    if (data.requirementType === "percentage") {
      if (!Number.isInteger(data.percentageBasisPoints) || Number(data.percentageBasisPoints) <= 0 || Number(data.percentageBasisPoints) > 10000) throw new Error("Percentage must be between 0.01 and 100");
      percentage = Number(data.percentageBasisPoints);
    }
    await this.repo.run(
      "UPDATE payment_confirmation_settings SET requirement_type = ?, fixed_amount_minor = ?, percentage_basis_points = ?, currency = ?, status = 'active', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1",
      data.requirementType,
      fixed,
      percentage,
      currency
    );
    await this.repo.audit(actor.id, actor.staffId, "admin.settings.payment_confirmation_updated", "payment_confirmation_settings", 1, { requirementType: data.requirementType, fixedAmountMinor: fixed, percentageBasisPoints: percentage, currency });
    return (await this.settingsOverview()).paymentConfirmation;
  }

  async auditLogs(actor: AuthUser, filters: { search?: string | null; action?: string | null; entityType?: string | null; actorUserId?: number | null; actorStaffId?: number | null; dateFrom?: string | null; dateTo?: string | null }, limit = 25, offset = 0) {
    const where: string[] = [];
    const binds: unknown[] = [];
    if (filters.search) {
      where.push("(audit.action LIKE ? OR audit.entity_type LIKE ? OR CAST(audit.entity_id AS TEXT) LIKE ? OR u.display_name LIKE ? OR st.staff_code LIKE ?)");
      binds.push(...Array(5).fill(`%${filters.search}%`));
    }
    if (filters.action) { where.push("audit.action = ?"); binds.push(filters.action); }
    if (filters.entityType) { where.push("audit.entity_type = ?"); binds.push(filters.entityType); }
    if (filters.actorUserId) { where.push("audit.actor_user_id = ?"); binds.push(filters.actorUserId); }
    if (filters.actorStaffId) { where.push("audit.actor_staff_id = ?"); binds.push(filters.actorStaffId); }
    if (filters.dateFrom) { where.push("audit.created_at >= ?"); binds.push(filters.dateFrom); }
    if (filters.dateTo) { where.push("audit.created_at <= ?"); binds.push(filters.dateTo); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const joined = `FROM audit_logs audit
       LEFT JOIN users u ON u.id = audit.actor_user_id
       LEFT JOIN staff st ON st.id = audit.actor_staff_id
       LEFT JOIN roles r ON r.id = st.role_id
       ${clause}`;
    const [rows, total] = await Promise.all([
      this.repo.all<Record<string, unknown>>(
        `SELECT audit.id, audit.actor_user_id, audit.actor_staff_id, u.display_name AS actor_display_name, st.staff_code AS actor_staff_code, r.code AS actor_role_code, r.name AS actor_role_name,
          audit.action, audit.entity_type, audit.entity_id, audit.metadata_json, audit.ip_hash, audit.user_agent, audit.created_at
         ${joined}
         ORDER BY audit.id DESC LIMIT ? OFFSET ?`,
        ...binds,
        limit,
        offset
      ),
      this.repo.first<{ total: number }>(`SELECT COUNT(*) AS total ${joined}`, ...binds)
    ]);
    await this.repo.audit(actor.id, actor.staffId, "admin.audit_logs.accessed", "audit_log", null);
    return { results: (rows.results ?? []).map((row) => this.sanitizeAuditRow(row)), total: Number(total?.total ?? 0) };
  }

  async auditLog(actor: AuthUser, id: number) {
    const row = await this.repo.first<Record<string, unknown>>(
      `SELECT audit.id, audit.actor_user_id, audit.actor_staff_id, u.display_name AS actor_display_name, st.staff_code AS actor_staff_code, r.code AS actor_role_code, r.name AS actor_role_name,
        audit.action, audit.entity_type, audit.entity_id, audit.metadata_json, audit.ip_hash, audit.user_agent, audit.created_at
       FROM audit_logs audit
       LEFT JOIN users u ON u.id = audit.actor_user_id
       LEFT JOIN staff st ON st.id = audit.actor_staff_id
       LEFT JOIN roles r ON r.id = st.role_id
       WHERE audit.id = ?`,
      id
    );
    if (!row) throw new Error("Audit log not found");
    await this.repo.audit(actor.id, actor.staffId, "admin.audit_logs.detail_accessed", "audit_log", id);
    return this.sanitizeAuditRow(row);
  }

  private sanitizeAuditRow(row: Record<string, unknown>) {
    const metadata = this.parseAuditMetadata(row.metadata_json);
    return { ...row, metadata_json: metadata == null ? null : JSON.stringify(metadata), metadata };
  }

  private parseAuditMetadata(value: unknown): unknown {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
      return this.redactAuditMetadata(JSON.parse(value));
    } catch {
      return "[Unparseable metadata]";
    }
  }

  private redactAuditMetadata(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((item) => this.redactAuditMetadata(item));
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [
      key,
      this.isSensitiveAuditKey(key) ? "[REDACTED]" : this.redactAuditMetadata(child)
    ]));
  }

  private isSensitiveAuditKey(key: string) {
    const normalized = key.replace(/[-\s]/g, "_");
    const lower = normalized.toLowerCase();
    return (
      sensitiveAuditKeys.has(key) ||
      sensitiveAuditKeys.has(normalized) ||
      sensitiveAuditKeys.has(lower) ||
      lower.includes("password") ||
      lower.includes("token") ||
      lower.includes("secret") ||
      lower.includes("authorization") ||
      lower.includes("otp") ||
      lower.includes("ghana_card") ||
      lower.includes("ghanacard")
    );
  }

  private requiredConfirmationAmount(total: number, setting: { requirement_type: string; fixed_amount_minor: number | null; percentage_basis_points: number | null }) {
    if (setting.requirement_type === "fixed") return Math.min(Number(setting.fixed_amount_minor ?? total), total);
    if (setting.requirement_type === "percentage") return Math.ceil((total * Number(setting.percentage_basis_points ?? 10000)) / 10000);
    return total;
  }

  /**
   * Shared gender-restricted room check for booking workflows (allocation workflows go through
   * validateAllocation, which uses the same assertGenderEligible rule). Throws
   * GenderEligibilityError with a stable code; never leaks resident details.
   */
  private async assertResidentRoomGenderEligible(residentId: unknown, roomId: unknown) {
    if (roomId == null) return;
    const room = await this.get("rooms", Number(roomId)) as { gender_policy?: string | null } | null;
    if (!room) throw new Error("Room not found");
    // Mixed rooms accept every resident: skip the resident lookup entirely.
    if (room.gender_policy === "any") return;
    const resident = await this.repo.first<{ gender: string | null }>("SELECT gender FROM residents WHERE id = ?", Number(residentId));
    assertGenderEligible(room.gender_policy, resident?.gender ?? null);
  }

  private async validateAllocation(data: {
    bookingId: number;
    residentId: number;
    academicSessionId: number | null;
    bedId: number;
    startsOn: string;
    endsOn?: string | null;
    allowCrossRoom?: boolean;
    ignoreAllocationId?: number;
  }) {
    const booking = await this.get("bookings", data.bookingId) as Record<string, unknown> | null;
    if (!booking) throw new Error("Booking not found");
    if (Number(booking.resident_id) !== data.residentId) throw new Error("Booking/resident mismatch");
    const bookingSession = booking.academic_session_id == null ? null : Number(booking.academic_session_id);
    if (bookingSession !== (data.academicSessionId == null ? null : Number(data.academicSessionId))) {
      throw new Error("Session mismatch");
    }
    if (booking.status !== "confirmed") throw new Error("Booking is not eligible for allocation");
    if (!data.startsOn) throw new Error("Allocation start date is required");
    const endsOn = data.endsOn == null || data.endsOn === "" ? null : String(data.endsOn);
    if (endsOn != null && data.startsOn > endsOn) throw new Error("Invalid allocation dates: starts_on must be <= ends_on");

    if (booking.starts_on != null && String(booking.starts_on) !== "" && data.startsOn < String(booking.starts_on).slice(0, 10)) {
      throw new Error("Allocation starts before agreement period");
    }
    if (booking.ends_on != null && String(booking.ends_on) !== "") {
      const agreementEnd = String(booking.ends_on).slice(0, 10);
      if (endsOn == null) throw new Error("Allocation end date is required when the agreement has an end date");
      if (endsOn > agreementEnd) throw new Error("Allocation ends after agreement period");
    }

    const bed = await this.repo.first<{ id: number; status: string; room_id: number; room_status: string; capacity: number; gender_policy: string; gender: string | null }>(`
      SELECT b.id, b.status, b.room_id, r.status AS room_status, r.capacity, r.gender_policy, res.gender
      FROM beds b
      JOIN rooms r ON r.id = b.room_id
      JOIN residents res ON res.id = ?
      WHERE b.id = ?
    `, data.residentId, data.bedId);
    if (!bed) throw new Error("Bed not found");
    if (bed.room_status !== "available") throw new Error("Inactive room");
    if (bed.status !== "available") throw new Error("Inactive bed");
    assertGenderEligible(bed.gender_policy, bed.gender);

    const pricedRoomId = booking.priced_room_id == null ? null : Number(booking.priced_room_id);
    if (pricedRoomId != null && Number(bed.room_id) !== pricedRoomId) {
      if (!data.allowCrossRoom) {
        throw new Error("Bed must belong to the approved booking room");
      }
      // Legacy Path A cross-room: destination active room_rate must match booking financial basis.
      if (data.academicSessionId == null) {
        throw new Error("Bed must belong to the approved booking room");
      }
      const destinationRate = await this.repo.first<{ amount_minor: number; currency: string }>(
        "SELECT amount_minor, currency FROM room_rates WHERE room_id = ? AND academic_session_id = ? AND status = 'active' LIMIT 1",
        bed.room_id,
        data.academicSessionId
      );
      if (!destinationRate || Number(destinationRate.amount_minor) !== Number(booking.total_amount_minor) || destinationRate.currency !== booking.currency) {
        throw new Error("Destination room rate differs from booking financial basis");
      }
    } else if (unassignedAgreementOccupancy(booking) != null) {
      if (Number(bed.capacity) !== unassignedAgreementOccupancy(booking)) {
        throw new Error("Destination room capacity differs from approved occupancy");
      }
    } else if (pricedRoomId == null) {
      // Legacy bookings without priced_room_id: require matching active room_rate when session present.
      if (data.academicSessionId != null) {
        const destinationRate = await this.repo.first<{ amount_minor: number; currency: string }>(
          "SELECT amount_minor, currency FROM room_rates WHERE room_id = ? AND academic_session_id = ? AND status = 'active' LIMIT 1",
          bed.room_id,
          data.academicSessionId
        );
        if (!destinationRate || Number(destinationRate.amount_minor) !== Number(booking.total_amount_minor) || destinationRate.currency !== booking.currency) {
          throw new Error("Destination room rate differs from booking financial basis");
        }
      }
    }

    const ignoreId = data.ignoreAllocationId ?? 0;
    const bedConflict = await this.repo.first<{ id: number }>(`
      SELECT id FROM allocations
      WHERE bed_id = ?
        AND id <> ?
        AND status IN ('active', 'transferred', 'ended')
        AND NOT (
          (ends_on IS NOT NULL AND ends_on < ?)
          OR (? IS NOT NULL AND ? != '' AND ? < starts_on)
        )
      LIMIT 1
    `, data.bedId, ignoreId, data.startsOn, endsOn, endsOn, endsOn);
    if (bedConflict) throw new Error("Unavailable bed");

    const residentConflict = await this.repo.first<{ id: number }>(`
      SELECT id FROM allocations
      WHERE resident_id = ?
        AND id <> ?
        AND status IN ('active', 'transferred', 'ended')
        AND NOT (
          (ends_on IS NOT NULL AND ends_on < ?)
          OR (? IS NOT NULL AND ? != '' AND ? < starts_on)
        )
      LIMIT 1
    `, data.residentId, ignoreId, data.startsOn, endsOn, endsOn, endsOn);
    if (residentConflict) throw new Error("Resident already allocated");
  }

  async listStaff(limit: number, offset: number, search?: string) {
    const where: string[] = [];
    const binds: unknown[] = [];
    if (search) {
      where.push("(s.staff_code LIKE ? OR u.display_name LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR role.code LIKE ? OR s.status LIKE ? OR u.status LIKE ?)");
      binds.push(...Array(7).fill(`%${search}%`));
    }
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT s.id, s.user_id, s.role_id, s.staff_code, s.job_title, s.status AS staff_status, s.created_at, s.updated_at,
        u.display_name, u.username, u.email, u.phone, u.status AS user_status, u.created_at AS user_created_at,
        role.code AS role_code, role.name AS role_name
       FROM staff s
       JOIN users u ON u.id = s.user_id
       JOIN roles role ON role.id = s.role_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY s.id DESC LIMIT ? OFFSET ?`,
      ...binds,
      limit,
      offset
    );
    const totalRow = await this.repo.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM staff s JOIN users u ON u.id = s.user_id JOIN roles role ON role.id = s.role_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`,
      ...binds
    );
    const roleRows = await this.repo.all<{ role_code: string; count: number }>(`
      SELECT role.code AS role_code, COUNT(*) AS count
      FROM staff s
      JOIN users u ON u.id = s.user_id
      JOIN roles role ON role.id = s.role_id
      WHERE s.status = 'active' AND u.status = 'active'
      GROUP BY role.code
    `);
    const counts: Record<string, number> = { active: 0 };
    for (const row of roleRows.results ?? []) {
      if (row.role_code == null || row.count == null) continue;
      const count = Number(row.count);
      counts[String(row.role_code)] = count;
      counts.active += count;
    }
    return { results: rows.results ?? [], total: totalRow ? Number(totalRow.total) : (rows.results ?? []).length, counts };
  }

  async staffMember(id: number) {
    const row = await this.repo.first<Record<string, unknown>>(
      `SELECT s.id, s.user_id, s.role_id, s.staff_code, s.job_title, s.status AS staff_status, s.created_at, s.updated_at,
        u.display_name, u.username, u.email, u.phone, u.status AS user_status, u.created_at AS user_created_at,
        role.code AS role_code, role.name AS role_name
       FROM staff s
       JOIN users u ON u.id = s.user_id
       JOIN roles role ON role.id = s.role_id
       WHERE s.id = ?`,
      id
    );
    if (!row) throw new Error("Staff not found");
    return row;
  }

  async createStaff(actor: AuthUser, data: { email: string; username: string; phone?: string | null; displayName: string; roleId: number; staffCode: string; jobTitle?: string | null; password?: string }) {
    const role = await this.repo.first<{ id: number; code: string }>("SELECT id, code FROM roles WHERE id = ?", data.roleId);
    if (!role || !staffRoleCodes.has(role.code)) throw new Error("Invalid staff role");
    this.assertStaffRoleManageAllowed(actor, role.code);
    const password = data.password ?? randomToken(12);
    // The initial password is known to the creating admin: force rotation at first login.
    const user = await this.repo.run("INSERT INTO users (email, username, phone, display_name, user_type, status, password_hash, must_change_password) VALUES (?, ?, ?, ?, 'staff', 'active', ?, 1)", data.email, data.username, data.phone ?? null, data.displayName, await hashPassword(password));
    let res: { meta: { last_row_id?: number | string | null } };
    try {
      res = await this.repo.run("INSERT INTO staff (user_id, role_id, staff_code, job_title, status) VALUES (?, ?, ?, ?, 'active')", user.meta.last_row_id, data.roleId, data.staffCode, data.jobTitle ?? null);
    } catch (error) {
      await this.repo.run("DELETE FROM users WHERE id = ?", user.meta.last_row_id);
      throw error;
    }
    await this.repo.audit(actor.id, actor.staffId, "admin.staff.create", "staff", Number(res.meta.last_row_id));
    return { staff: await this.staffMember(Number(res.meta.last_row_id)), initialPassword: password };
  }

  async changeStaffRole(actor: AuthUser, id: number, roleId: number) {
    const staff = await this.staffMember(id);
    const next = await this.repo.first<{ id: number; code: string }>("SELECT id, code FROM roles WHERE id = ?", roleId);
    if (!next || !staffRoleCodes.has(next.code)) throw new Error("Invalid staff role");
    this.assertStaffRoleManageAllowed(actor, String(staff.role_code));
    this.assertStaffRoleManageAllowed(actor, next.code);
    if (String(staff.role_code) === "super_admin" && next.code !== "super_admin") await this.ensureAnotherActiveSuperAdmin(Number(staff.id));
    await this.repo.run("UPDATE staff SET role_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", roleId, id);
    await this.revokeStaffSessions(Number(staff.user_id), "role_changed");
    await this.repo.audit(actor.id, actor.staffId, "admin.staff.role_changed", "staff", id, { from: staff.role_code, to: next.code });
    return this.staffMember(id);
  }

  async changeStaffStatus(actor: AuthUser, id: number, status: string) {
    this.assertAnnouncementValue(status, staffStatuses, "Invalid staff status");
    const staff = await this.staffMember(id);
    this.assertStaffRoleManageAllowed(actor, String(staff.role_code));
    if (String(staff.role_code) === "super_admin" && status !== "active") await this.ensureAnotherActiveSuperAdmin(Number(staff.id));
    if (actor.staffId === id && status !== "active") throw new Error("Cannot deactivate your own staff record");
    await this.repo.run("UPDATE staff SET status = ?, archived_at = CASE WHEN ? = 'archived' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE archived_at END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, status, id);
    if (status !== "active") await this.revokeStaffSessions(Number(staff.user_id), `staff_${status}`);
    await this.repo.audit(actor.id, actor.staffId, "admin.staff.status_changed", "staff", id, { status });
    return this.staffMember(id);
  }

  async changeStaffAccountStatus(actor: AuthUser, id: number, status: string) {
    this.assertAnnouncementValue(status, userStatuses, "Invalid account status");
    const staff = await this.staffMember(id);
    this.assertStaffRoleManageAllowed(actor, String(staff.role_code));
    if (String(staff.role_code) === "super_admin" && status !== "active") await this.ensureAnotherActiveSuperAdmin(Number(staff.id));
    if (actor.staffId === id && status !== "active") throw new Error("Cannot deactivate your own account");
    await this.repo.run("UPDATE users SET status = ?, archived_at = CASE WHEN ? = 'archived' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE archived_at END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", status, status, staff.user_id);
    if (status !== "active") await this.revokeStaffSessions(Number(staff.user_id), `account_${status}`);
    await this.repo.audit(actor.id, actor.staffId, "admin.staff.account_status_changed", "staff", id, { userId: staff.user_id, status });
    return this.staffMember(id);
  }

  async resetStaffPassword(actor: AuthUser, id: number) {
    const staff = await this.staffMember(id);
    this.assertStaffRoleManageAllowed(actor, String(staff.role_code));
    const password = randomToken(12);
    // Temporary password is known to the resetting admin: mandatory rotation at next login.
    await this.repo.run("UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", await hashPassword(password), staff.user_id);
    await this.revokeStaffSessions(Number(staff.user_id), "password_reset");
    await this.repo.audit(actor.id, actor.staffId, "admin.staff.password_reset", "staff", id, { mustChangePassword: true });
    return { staff: await this.staffMember(id), temporaryPassword: password };
  }

  private assertStaffRoleManageAllowed(actor: AuthUser, roleCode: string) {
    if (actor.role !== "super_admin") throw new Error(roleCode === "super_admin" ? "Only super admins can manage super admin accounts" : "Only super admins can manage staff accounts");
  }

  private async ensureAnotherActiveSuperAdmin(staffId: number) {
    const row = await this.repo.first<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM staff s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = s.role_id
       WHERE s.id <> ? AND s.status = 'active' AND u.status = 'active' AND r.code = 'super_admin'`,
      staffId
    );
    if (Number(row?.count ?? 0) < 1) throw new Error("At least one other active Super Admin is required");
  }

  private async revokeStaffSessions(userId: number, reason: string) {
    await this.repo.run("UPDATE sessions SET status = 'revoked', revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), revocation_reason = ? WHERE user_id = ? AND status = 'active'", reason, userId);
  }

  private assertAnnouncementValue(value: string, allowed: Set<string>, message: string) {
    if (!allowed.has(value)) throw new Error(message);
    return value;
  }

  private normalizeAnnouncementChannels(channels: string[] | undefined | null, audience: AnnouncementAudience) {
    const fallback = audience === "staff" ? ["staff_portal"] : ["resident_portal", ...(audience === "all" ? ["staff_portal"] as const : [])];
    const unique = Array.from(new Set((channels?.length ? channels : fallback).map((channel) => String(channel))));
    for (const channel of unique) this.assertAnnouncementValue(channel, announcementChannels, "Invalid announcement channel");
    return unique as AnnouncementChannel[];
  }

  private async replaceAnnouncementChannels(id: number, channels: AnnouncementChannel[]) {
    await this.repo.run("DELETE FROM announcement_channels WHERE announcement_id = ?", id);
    for (const channel of channels) {
      await this.repo.run("INSERT INTO announcement_channels (announcement_id, channel, status) VALUES (?, ?, 'enabled')", id, channel);
    }
  }

  private async decorateAnnouncement(row: Record<string, unknown>) {
    const channels = await this.repo.all<{ channel: AnnouncementChannel }>("SELECT channel FROM announcement_channels WHERE announcement_id = ? AND status = 'enabled' ORDER BY channel", row.id);
    const delivery = await this.repo.all<Record<string, unknown>>("SELECT channel, status, COUNT(*) AS count FROM announcement_delivery_attempts WHERE announcement_id = ? GROUP BY channel, status", row.id);
    return {
      ...row,
      severity: row.severity ?? "normal",
      channels: (channels.results ?? []).map((item) => item.channel),
      recipient_counts: await this.announcementRecipientCounts(row.audience as AnnouncementAudience),
      delivery_summary: delivery.results ?? []
    };
  }

  private async announcementRecipientCounts(audience: AnnouncementAudience) {
    const residentFilter = audience === "residents"
      ? "r.status = 'resident'"
      : audience === "applicants"
        ? "r.status = 'applicant' AND NOT EXISTS (SELECT 1 FROM applications ap WHERE ap.resident_id = r.id AND ap.status = 'approved') AND NOT EXISTS (SELECT 1 FROM bookings bk WHERE bk.resident_id = r.id AND bk.status IN ('pending', 'confirmed', 'completed'))"
        : audience === "approved_applicants"
          ? "r.status = 'applicant' AND (EXISTS (SELECT 1 FROM applications ap WHERE ap.resident_id = r.id AND ap.status = 'approved') OR EXISTS (SELECT 1 FROM bookings bk WHERE bk.resident_id = r.id AND bk.status IN ('pending', 'confirmed', 'completed')))"
          : "r.status <> 'archived'";
    const includeResidents = audience !== "staff";
    const includeStaff = audience === "all" || audience === "staff";
    const residentSms = includeResidents ? await this.repo.first<{ count: number }>(`SELECT COUNT(*) AS count FROM users u JOIN residents r ON r.user_id = u.id WHERE u.status = 'active' AND u.phone IS NOT NULL AND ${residentFilter}`) : { count: 0 };
    const staffSms = includeStaff ? await this.repo.first<{ count: number }>("SELECT COUNT(*) AS count FROM users u JOIN staff s ON s.user_id = u.id WHERE u.status = 'active' AND u.phone IS NOT NULL AND s.status = 'active'") : { count: 0 };
    const residentEmail = includeResidents ? await this.repo.first<{ count: number }>(`SELECT COUNT(*) AS count FROM users u JOIN residents r ON r.user_id = u.id WHERE u.status = 'active' AND u.email IS NOT NULL AND ${residentFilter}`) : { count: 0 };
    const staffEmail = includeStaff ? await this.repo.first<{ count: number }>("SELECT COUNT(*) AS count FROM users u JOIN staff s ON s.user_id = u.id WHERE u.status = 'active' AND u.email IS NOT NULL AND s.status = 'active'") : { count: 0 };
    return {
      sms: Number(residentSms?.count ?? 0) + Number(staffSms?.count ?? 0),
      email: Number(residentEmail?.count ?? 0) + Number(staffEmail?.count ?? 0)
    };
  }

  private async announcementRecipients(audience: AnnouncementAudience, channel: ExternalAnnouncementChannel) {
    const contactColumn = channel === "sms" ? "phone" : "email";
    const residentFilter = audience === "residents"
      ? "r.status = 'resident'"
      : audience === "applicants"
        ? "r.status = 'applicant' AND NOT EXISTS (SELECT 1 FROM applications ap WHERE ap.resident_id = r.id AND ap.status = 'approved') AND NOT EXISTS (SELECT 1 FROM bookings bk WHERE bk.resident_id = r.id AND bk.status IN ('pending', 'confirmed', 'completed'))"
        : audience === "approved_applicants"
          ? "r.status = 'applicant' AND (EXISTS (SELECT 1 FROM applications ap WHERE ap.resident_id = r.id AND ap.status = 'approved') OR EXISTS (SELECT 1 FROM bookings bk WHERE bk.resident_id = r.id AND bk.status IN ('pending', 'confirmed', 'completed')))"
          : "r.status <> 'archived'";
    const residents = audience === "staff" ? { results: [] } : await this.repo.all<{ id: number; kind: "resident" }>(
      `SELECT u.id, 'resident' AS kind FROM users u JOIN residents r ON r.user_id = u.id WHERE u.status = 'active' AND u.${contactColumn} IS NOT NULL AND ${residentFilter}`
    );
    const staff = audience === "all" || audience === "staff"
      ? await this.repo.all<{ id: number; kind: "staff" }>(
        `SELECT u.id, 'staff' AS kind FROM users u JOIN staff s ON s.user_id = u.id WHERE u.status = 'active' AND u.${contactColumn} IS NOT NULL AND s.status = 'active'`
      )
      : { results: [] as Array<{ id: number; kind: "staff" }> };
    return [...(residents.results ?? []), ...(staff.results ?? [])];
  }

  private async deliverAnnouncement(announcement: Record<string, unknown> & { channels: AnnouncementChannel[] }, idempotencyKey: string) {
    const external = announcement.channels.filter((channel) => externalAnnouncementChannels.has(channel)) as ExternalAnnouncementChannel[];
    for (const channel of external) {
      const recipients = await this.announcementRecipients(announcement.audience as AnnouncementAudience, channel);
      for (const recipient of recipients) {
        const result = await this.announcementDelivery.send({
          announcementId: Number(announcement.id),
          channel,
          recipientUserId: recipient.id,
          recipientKind: recipient.kind,
          title: String(announcement.title),
          body: String(announcement.body)
        });
        try {
          await this.repo.run(
            "INSERT INTO announcement_delivery_attempts (announcement_id, channel, recipient_kind, recipient_user_id, status, provider_message_id, provider_status, failure_reason, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            announcement.id,
            channel,
            recipient.kind,
            recipient.id,
            result.status,
            result.providerMessageId ?? null,
            result.providerStatus ?? null,
            result.failureReason ?? null,
            idempotencyKey
          );
        } catch (error) {
          if (!String((error as Error).message).includes("UNIQUE")) throw error;
        }
      }
    }
  }

  private assertMessageValue(value: string, allowed: Set<string>, message: string) {
    if (!allowed.has(value)) throw new Error(message);
    return value;
  }

  private normalizeMessageChannels(channels: string[] | undefined | null) {
    const unique = Array.from(new Set((channels?.length ? channels : ["portal"]).map(String)));
    for (const channel of unique) this.assertMessageValue(channel, messageChannels, "Invalid message channel");
    return unique as MessageChannel[];
  }

  private parseJson(value: string) {
    try { return JSON.parse(value) as Record<string, unknown>; }
    catch { return {}; }
  }

  private async replaceMessageChannels(id: number, channels: MessageChannel[]) {
    await this.repo.run("DELETE FROM message_channels WHERE message_id = ?", id);
    for (const channel of channels) await this.repo.run("INSERT INTO message_channels (message_id, channel, status) VALUES (?, ?, 'enabled')", id, channel);
  }

  private async decorateMessage(row: Record<string, unknown>, includeRecipients: boolean) {
    const channels = await this.repo.all<{ channel: MessageChannel }>("SELECT channel FROM message_channels WHERE message_id = ? AND status = 'enabled' ORDER BY channel", row.id);
    const summary = await this.repo.all<Record<string, unknown>>(
      `SELECT channel, status, COUNT(*) AS count FROM (
        SELECT 'portal' AS channel, status FROM portal_message_deliveries WHERE message_id = ?
        UNION ALL
        SELECT channel, status FROM message_delivery_attempts WHERE message_id = ?
      ) GROUP BY channel, status`,
      row.id,
      row.id
    );
    const recipients = includeRecipients ? await this.repo.all<Record<string, unknown>>(
      "SELECT id, recipient_kind, display_name, resident_code, student_id, institution_name, staff_code, room_code, sms_eligible, email_eligible, portal_eligible FROM message_recipient_snapshots WHERE message_id = ? ORDER BY display_name",
      row.id
    ) : { results: [] };
    return {
      ...row,
      channels: (channels.results ?? []).map((item) => item.channel),
      delivery_summary: summary.results ?? [],
      recipients: recipients.results ?? []
    };
  }

  private messagePreview(targetType: MessageTargetType, recipients: Array<Record<string, unknown>>, data: Record<string, unknown>) {
    const deduped = Array.from(new Map(recipients.map((r) => [Number(r.user_id), r])).values());
    return {
      targetType,
      targetLabel: this.messageTargetLabel(targetType, deduped, data),
      totalRecipients: deduped.length,
      smsEligible: deduped.filter((r) => r.sms_eligible).length,
      emailEligible: deduped.filter((r) => r.email_eligible).length,
      portalEligible: deduped.filter((r) => r.portal_eligible).length
    };
  }

  private messageTargetLabel(targetType: MessageTargetType, recipients: Array<Record<string, unknown>>, data: Record<string, unknown>) {
    if (targetType === "room" && recipients[0]?.room_code) return `Room ${recipients[0].room_code}`;
    if (targetType === "selected_rooms") return `Selected rooms: ${this.uniqueMessageTargetIdCount(data.targetIds as number[] | undefined)}`;
    if (targetType === "group") return String(data.group ?? "Group");
    if (targetType === "staff") return "Staff";
    if (targetType === "all_residents") return "All residents";
    if (targetType === "individual_resident" && recipients[0]) return String(recipients[0].display_name);
    return `Selected residents: ${recipients.length}`;
  }

  private async resolveMessageRecipients(data: { targetType: MessageTargetType; targetIds?: number[]; group?: string | null; academicSessionId?: number | null; staffRoleCodes?: string[]; staffIds?: number[] }) {
    if (data.targetType === "individual_resident") {
      const ids = this.requiredMessageTargetIds(data.targetIds, "A resident must be selected");
      if (ids.length !== 1) throw new Error("Exactly one resident must be selected");
      return this.residentRecipients("r.id", ids);
    }
    if (data.targetType === "selected_residents") {
      return this.residentRecipients("r.id", this.requiredMessageTargetIds(data.targetIds, "At least one resident must be selected"));
    }
    if (data.targetType === "room") {
      const ids = this.requiredMessageTargetIds(data.targetIds, "A room must be selected");
      if (ids.length !== 1) throw new Error("Exactly one room must be selected");
      return this.roomRecipients(ids);
    }
    if (data.targetType === "selected_rooms") {
      return this.roomRecipients(this.requiredMessageTargetIds(data.targetIds, "At least one room must be selected"));
    }
    if (data.targetType === "all_residents") {
      return this.residentRecipients("r.status <> 'archived'");
    }
    if (data.targetType === "staff") {
      return this.staffRecipients(data.staffIds ?? [], data.staffRoleCodes ?? []);
    }
    if (data.targetType === "group") {
      const group = String(data.group ?? "");
      this.assertMessageValue(group, messageGroups, "Invalid message group");
      if (group === "current_residents") return this.residentRecipients("r.status = 'resident'");
      if (group === "applicants") return this.residentRecipients("r.status = 'applicant'");
      if (group === "active_allocations") return this.activeAllocationRecipients();
      if (group === "academic_session") return this.academicSessionRecipients(Number(data.academicSessionId));
      if (group === "outstanding_balance") return this.outstandingBalanceRecipients();
    }
    return [];
  }

  private requiredMessageTargetIds(ids: number[] | undefined, message: string) {
    const unique = Array.from(new Set((ids ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0)));
    if (!unique.length) throw new Error(message);
    return unique;
  }

  private uniqueMessageTargetIdCount(ids: number[] | undefined) {
    return new Set((ids ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0)).size;
  }

  private async residentRecipients(where: string, ids?: number[]) {
    const binds = ids?.length ? ids : [];
    const condition = ids?.length ? `${where} IN (${ids.map(() => "?").join(",")})` : where;
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, r.id AS resident_id, NULL AS staff_id, 'resident' AS recipient_kind,
        u.display_name, r.resident_code, r.student_id, i.name AS institution_name, NULL AS staff_code,
        NULL AS room_id, NULL AS room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        1 AS portal_eligible
       FROM residents r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       WHERE u.status = 'active' AND ${condition}`,
      ...binds
    );
    return rows.results ?? [];
  }

  private async roomRecipients(roomIds: number[]) {
    if (!roomIds.length) return [];
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, r.id AS resident_id, NULL AS staff_id, 'resident' AS recipient_kind,
        u.display_name, r.resident_code, r.student_id, i.name AS institution_name, NULL AS staff_code,
        room.id AS room_id, room.room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        1 AS portal_eligible
       FROM allocations a
       JOIN beds b ON b.id = a.bed_id
       JOIN rooms room ON room.id = b.room_id
       JOIN residents r ON r.id = a.resident_id
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       WHERE a.status = 'active' AND u.status = 'active' AND room.id IN (${roomIds.map(() => "?").join(",")})`,
      ...roomIds
    );
    return rows.results ?? [];
  }

  private activeAllocationRecipients() {
    return this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, r.id AS resident_id, NULL AS staff_id, 'resident' AS recipient_kind,
        u.display_name, r.resident_code, r.student_id, i.name AS institution_name, NULL AS staff_code,
        room.id AS room_id, room.room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        1 AS portal_eligible
       FROM allocations a
       JOIN beds b ON b.id = a.bed_id
       JOIN rooms room ON room.id = b.room_id
       JOIN residents r ON r.id = a.resident_id
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       WHERE a.status = 'active' AND u.status = 'active'`
    ).then((r) => r.results ?? []);
  }

  private academicSessionRecipients(sessionId: number) {
    if (!sessionId) throw new Error("academicSessionId is required");
    return this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, r.id AS resident_id, NULL AS staff_id, 'resident' AS recipient_kind,
        u.display_name, r.resident_code, r.student_id, i.name AS institution_name, NULL AS staff_code,
        NULL AS room_id, NULL AS room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        1 AS portal_eligible
       FROM applications app
       JOIN residents r ON r.id = app.resident_id
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       WHERE app.academic_session_id = ? AND app.status IN ('submitted', 'under_review', 'approved') AND u.status = 'active'`,
      sessionId
    ).then((r) => r.results ?? []);
  }

  private outstandingBalanceRecipients() {
    return this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, r.id AS resident_id, NULL AS staff_id, 'resident' AS recipient_kind,
        u.display_name, r.resident_code, r.student_id, i.name AS institution_name, NULL AS staff_code,
        NULL AS room_id, NULL AS room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        1 AS portal_eligible
       FROM bookings b
       JOIN residents r ON r.id = b.resident_id
       JOIN users u ON u.id = r.user_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       WHERE b.status IN ('pending', 'confirmed')
         AND b.total_amount_minor > (SELECT COALESCE(SUM(p.amount_minor - p.refunded_amount_minor), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'verified')
         AND u.status = 'active'`
    ).then((r) => r.results ?? []);
  }

  private async staffRecipients(staffIds: number[], roleCodes: string[]) {
    const where: string[] = ["u.status = 'active'", "s.status = 'active'"];
    const binds: unknown[] = [];
    if (staffIds.length) { where.push(`s.id IN (${staffIds.map(() => "?").join(",")})`); binds.push(...staffIds); }
    if (roleCodes.length) { where.push(`role.code IN (${roleCodes.map(() => "?").join(",")})`); binds.push(...roleCodes); }
    const rows = await this.repo.all<Record<string, unknown>>(
      `SELECT u.id AS user_id, NULL AS resident_id, s.id AS staff_id, 'staff' AS recipient_kind,
        u.display_name, NULL AS resident_code, NULL AS student_id, NULL AS institution_name, s.staff_code,
        NULL AS room_id, NULL AS room_code,
        CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END AS sms_eligible,
        CASE WHEN u.email IS NOT NULL THEN 1 ELSE 0 END AS email_eligible,
        0 AS portal_eligible
       FROM staff s JOIN users u ON u.id = s.user_id JOIN roles role ON role.id = s.role_id
       WHERE ${where.join(" AND ")}`,
      ...binds
    );
    return rows.results ?? [];
  }

  private async snapshotMessageRecipients(messageId: number, recipients: Array<Record<string, unknown>>) {
    const deduped = Array.from(new Map(recipients.map((r) => [Number(r.user_id), r])).values());
    for (const r of deduped) {
      await this.repo.run(
        `INSERT OR IGNORE INTO message_recipient_snapshots
         (message_id, user_id, resident_id, staff_id, recipient_kind, display_name, resident_code, student_id, institution_name, staff_code, room_id, room_code, sms_eligible, email_eligible, portal_eligible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        messageId,
        r.user_id,
        r.resident_id ?? null,
        r.staff_id ?? null,
        r.recipient_kind,
        r.display_name,
        r.resident_code ?? null,
        r.student_id ?? null,
        r.institution_name ?? null,
        r.staff_code ?? null,
        r.room_id ?? null,
        r.room_code ?? null,
        r.sms_eligible ? 1 : 0,
        r.email_eligible ? 1 : 0,
        r.portal_eligible ? 1 : 0
      );
    }
  }
}
