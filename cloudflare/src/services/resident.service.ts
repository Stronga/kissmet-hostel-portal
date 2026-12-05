import type { AuthUser } from "../auth/context";
import { GUARDED_PAYMENT_INSERT, paymentEligibility } from "./payment-eligibility";
import { hashPassword, randomOtp, randomToken, sha256Hex, verifyPassword } from "../auth/crypto";
import { checkRateLimit } from "../auth/rate-limit";
import type { Env } from "../types/bindings";
import { AdminRepository } from "../repositories/admin.repository";
import { CURRENT_STAY_SQL, syncResidentStay } from "./resident-stay";
import { applicationStartError, readApplicationAvailability } from "./application-availability";
import type { SmsProvider } from "./sms.service";
import { OTP_DELIVERY_FAILURE_MESSAGE } from "./sms.service";
import { normalizeGhanaPhoneForSms } from "./phone";
import { assertUploadMagicBytes, opaqueObjectKey, validateUploadFile } from "../http/uploads";
import {
  assertIdentityDocsForSubmit,
  assertResidentIdentityFields,
  isResidentKind,
  normalizeGhanaCardNumber,
  presentResidentRow,
  type ResidentKind
} from "../types/resident-kind";
import { isOtherInstitutionSelection, normalizeStudentId } from "../auth/resident-identity";
import {
  agreementObligationMinor,
  arrangementMinimumMinor,
  computeAgreementFinancial,
  isPartialPaymentAuthorized,
} from "./agreement-financial";

const OTP_MINUTES = 10;
const SESSION_HOURS = 8;
const paymentMethods = new Set(["cash", "bank_transfer", "mobile_money", "card", "other"]);
const maintenanceCategories = new Set(["plumbing", "electrical", "furniture", "cleaning", "security", "other"]);
const maintenancePriorities = new Set(["low", "normal", "high", "urgent"]);

function futureIso(minutes: number) {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function pastIso(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export class ResidentService {
  private readonly repo: AdminRepository;

  constructor(env: Env, private readonly sms: SmsProvider, private readonly documents?: R2Bucket, repo?: AdminRepository) {
    this.repo = repo ?? new AdminRepository(env.DB);
  }

  activeInstitutions() {
    return this.repo.all("SELECT code, name FROM institutions WHERE status = 'active' ORDER BY name");
  }

  activeAcademicSession() {
    return this.repo.first("SELECT id, code, name, starts_on, ends_on, status FROM academic_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  }

  activeLeasePeriods() {
    return this.repo.all(
      `SELECT id, kind, code, name, starts_on, ends_on, status, academic_session_id, notes
       FROM lease_periods WHERE status = 'active' ORDER BY starts_on DESC, id DESC`
    );
  }

  async requestRegistrationOtp(data: {
    firstName: string;
    middleName?: string | null;
    lastName: string;
    phone: string;
    email?: string | null;
    institutionCode: string;
    studentId?: string | null;
    ghanaCardNumber?: string | null;
  }) {
    const generic = { ok: true as const, message: "If registration can proceed, an OTP has been sent." };

    // Validate phone before identity lookups so format errors do not leak identifier availability.
    const normalized = normalizeGhanaPhoneForSms(data.phone);
    if (!normalized.ok) {
      return {
        ok: false as const,
        status: 400,
        body: { error: "Enter a valid Ghana phone number." }
      };
    }
    const phone = normalized.e164Digits;
    const other = isOtherInstitutionSelection(data.institutionCode);
    const studentId = normalizeStudentId(data.studentId);
    const ghanaCardNumber = normalizeGhanaCardNumber(data.ghanaCardNumber);

    if (other) {
      if (studentId || !ghanaCardNumber) {
        await this.repo.audit(null, null, "resident.registration.invalid_identity", "registration", null, {
          authMethod: "other",
          outcome: "rejected_input"
        });
        return generic;
      }
      try {
        assertResidentIdentityFields({ institutionId: null, studentId: null, ghanaCardNumber });
      } catch {
        return generic;
      }
      const duplicate = await this.repo.first("SELECT id FROM residents WHERE ghana_card_number = ?", ghanaCardNumber);
      if (duplicate) {
        await this.repo.audit(null, null, "resident.registration.existing_identity", "resident", null, {
          authMethod: "other",
          outcome: "duplicate"
        });
        return generic;
      }
      // Rate key uses a hash-like suffix without embedding the raw Ghana Card number.
      const gHash = await sha256Hex(ghanaCardNumber);
      const key = `otp:phone_verification:other:${gHash.slice(0, 32)}`;
      const recent = await this.repo.first<{ count: number }>(
        "SELECT COUNT(*) AS count FROM otp_codes WHERE rate_limit_key = ? AND purpose = 'phone_verification' AND requested_at >= ?",
        key,
        pastIso(15)
      );
      if ((recent?.count ?? 0) >= 3 || !checkRateLimit(key, 3, 15 * 60_000)) return generic;
      const otp = randomOtp();
      const payload = {
        firstName: data.firstName,
        middleName: data.middleName ?? null,
        lastName: data.lastName,
        phone,
        email: data.email ?? null,
        institutionId: null as number | null,
        studentId: null as string | null,
        ghanaCardNumber,
        authMethod: "other" as const
      };
      await this.repo.run(
        "INSERT INTO otp_codes (destination, purpose, code_hash, rate_limit_key, expires_at, registration_payload_json) VALUES (?, 'phone_verification', ?, ?, ?, ?)",
        phone,
        await hashPassword(otp),
        key,
        futureIso(OTP_MINUTES),
        JSON.stringify(payload)
      );
      const delivery = await this.sms.sendOtp({ phone, code: otp, expiresInMinutes: OTP_MINUTES });
      if (!delivery.ok) {
        await this.repo.audit(null, null, "resident.registration.otp_delivery_failed", "registration", null, { authMethod: "other" });
        return { ok: false as const, status: 503, body: { error: OTP_DELIVERY_FAILURE_MESSAGE } };
      }
      await this.repo.audit(null, null, "resident.registration.initiated", "registration", null, { authMethod: "other" });
      return generic;
    }

    // Listed institution path
    if (!studentId || ghanaCardNumber) {
      // Ghana Card must not be the listed login/registration identifier.
      if (ghanaCardNumber && !studentId) {
        await this.repo.audit(null, null, "resident.registration.invalid_identity", "registration", null, {
          authMethod: "listed_institution",
          outcome: "rejected_input"
        });
        return generic;
      }
    }
    if (!studentId) return generic;

    const institution = await this.repo.first<{ id: number; code: string }>(
      "SELECT id, code FROM institutions WHERE lower(code) = lower(?) AND status = 'active'",
      data.institutionCode
    );
    if (!institution) return generic;
    try {
      assertResidentIdentityFields({ institutionId: institution.id, studentId, ghanaCardNumber: null });
    } catch {
      return generic;
    }
    const duplicate = await this.repo.first(
      "SELECT id FROM residents WHERE institution_id = ? AND student_id = ?",
      institution.id,
      studentId
    );
    if (duplicate) {
      await this.repo.audit(null, null, "resident.registration.existing_identity", "resident", null, {
        authMethod: "listed_institution",
        outcome: "duplicate"
      });
      return generic;
    }

    const key = `otp:phone_verification:${institution.code}:${studentId}`;
    const recent = await this.repo.first<{ count: number }>(
      "SELECT COUNT(*) AS count FROM otp_codes WHERE rate_limit_key = ? AND purpose = 'phone_verification' AND requested_at >= ?",
      key,
      pastIso(15)
    );
    if ((recent?.count ?? 0) >= 3 || !checkRateLimit(key, 3, 15 * 60_000)) return generic;
    const otp = randomOtp();
    const payload = {
      firstName: data.firstName,
      middleName: data.middleName ?? null,
      lastName: data.lastName,
      phone,
      email: data.email ?? null,
      institutionId: institution.id,
      studentId,
      ghanaCardNumber: null as string | null,
      authMethod: "listed_institution" as const
    };
    await this.repo.run(
      "INSERT INTO otp_codes (destination, purpose, code_hash, rate_limit_key, expires_at, registration_payload_json) VALUES (?, 'phone_verification', ?, ?, ?, ?)",
      phone,
      await hashPassword(otp),
      key,
      futureIso(OTP_MINUTES),
      JSON.stringify(payload)
    );
    const delivery = await this.sms.sendOtp({ phone, code: otp, expiresInMinutes: OTP_MINUTES });
    if (!delivery.ok) {
      await this.repo.audit(null, null, "resident.registration.otp_delivery_failed", "registration", null, { authMethod: "listed_institution" });
      return { ok: false as const, status: 503, body: { error: OTP_DELIVERY_FAILURE_MESSAGE } };
    }
    await this.repo.audit(null, null, "resident.registration.initiated", "registration", null, { authMethod: "listed_institution" });
    return generic;
  }

  async verifyRegistrationOtp(
    input: { institutionCode: string; studentId?: string | null; ghanaCardNumber?: string | null; otp: string } | string,
    studentIdOrOtp?: string,
    otpArg?: string,
    userAgent?: string
  ) {
    // Back-compat: verifyRegistrationOtp(institutionCode, studentId, otp, userAgent?)
    let institutionCode: string;
    let studentId: string | null;
    let ghanaCardNumber: string | null;
    let otp: string;
    let ua: string | undefined;
    if (typeof input === "string") {
      institutionCode = input;
      studentId = studentIdOrOtp ?? null;
      ghanaCardNumber = null;
      otp = otpArg ?? "";
      ua = userAgent;
    } else {
      institutionCode = input.institutionCode;
      studentId = input.studentId ?? null;
      ghanaCardNumber = input.ghanaCardNumber ?? null;
      otp = input.otp;
      ua = typeof studentIdOrOtp === "string" ? studentIdOrOtp : undefined;
    }

    const other = isOtherInstitutionSelection(institutionCode);
    const normalizedStudentId = normalizeStudentId(studentId);
    const normalizedGhana = normalizeGhanaCardNumber(ghanaCardNumber);

    let key: string;
    if (other) {
      if (!normalizedGhana) throw new Error("Invalid or expired OTP");
      const gHash = await sha256Hex(normalizedGhana);
      key = `otp:phone_verification:other:${gHash.slice(0, 32)}`;
    } else {
      const institution = await this.repo.first<{ code: string }>(
        "SELECT code FROM institutions WHERE lower(code) = lower(?) AND status = 'active'",
        institutionCode
      );
      if (!normalizedStudentId) throw new Error("Invalid or expired OTP");
      key = `otp:phone_verification:${institution?.code ?? institutionCode}:${normalizedStudentId}`;
    }

    const record = await this.repo.first<{ id: number; code_hash: string; attempt_count: number; max_attempts: number; expires_at: string; registration_payload_json: string }>(
      "SELECT id, code_hash, attempt_count, max_attempts, expires_at, registration_payload_json FROM otp_codes WHERE purpose = 'phone_verification' AND status = 'pending' AND rate_limit_key = ? ORDER BY requested_at DESC LIMIT 1",
      key
    );
    if (!record || new Date(record.expires_at).getTime() <= Date.now()) throw new Error("Invalid or expired OTP");
    if (record.attempt_count >= record.max_attempts) throw new Error("OTP attempt limit reached");
    if (!await verifyPassword(otp, record.code_hash)) {
      await this.repo.run("UPDATE otp_codes SET attempt_count = attempt_count + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", record.id);
      throw new Error("Invalid or expired OTP");
    }

    type RegPayload = {
      firstName: string;
      middleName?: string | null;
      lastName: string;
      phone: string;
      email?: string | null;
      institutionId: number | null;
      studentId: string | null;
      ghanaCardNumber?: string | null;
      authMethod?: string;
    };
    const payload = JSON.parse(record.registration_payload_json) as RegPayload;
    const kind = assertResidentIdentityFields({
      institutionId: payload.institutionId,
      studentId: payload.studentId,
      ghanaCardNumber: payload.ghanaCardNumber ?? null
    });

    if (kind === "student") {
      if (await this.repo.first("SELECT id FROM residents WHERE institution_id = ? AND student_id = ?", payload.institutionId, payload.studentId)) {
        throw new Error("Registration already exists");
      }
    } else {
      const gcn = normalizeGhanaCardNumber(payload.ghanaCardNumber);
      if (!gcn) throw new Error("Invalid or expired OTP");
      if (await this.repo.first("SELECT id FROM residents WHERE ghana_card_number = ?", gcn)) {
        throw new Error("Registration already exists");
      }
    }

    const displayName = [payload.firstName, payload.middleName, payload.lastName].filter(Boolean).join(" ");
    const user = await this.repo.run(
      "INSERT INTO users (email, phone, display_name, user_type, status) VALUES (?, ?, ?, 'resident', 'active')",
      payload.email ?? null,
      payload.phone,
      displayName
    );
    const residentCode = await this.repo.allocateResidentCode();
    const gcn = kind === "non_student" ? normalizeGhanaCardNumber(payload.ghanaCardNumber) : null;
    const resident = await this.repo.run(
      "INSERT INTO residents (user_id, institution_id, resident_code, student_id, first_name, middle_name, last_name, status, phone_verified_at, resident_kind, ghana_card_number) VALUES (?, ?, ?, ?, ?, ?, ?, 'applicant', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?, ?)",
      user.meta.last_row_id,
      payload.institutionId,
      residentCode,
      payload.studentId,
      payload.firstName,
      payload.middleName ?? null,
      payload.lastName,
      kind,
      gcn
    );
    await this.repo.run(
      "UPDATE otp_codes SET user_id = ?, resident_id = ?, status = 'used', used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      user.meta.last_row_id,
      resident.meta.last_row_id,
      record.id
    );
    const token = randomToken(32);
    await this.repo.run(
      "INSERT INTO sessions (user_id, session_token_hash, status, user_agent, expires_at) VALUES (?, ?, 'active', ?, ?)",
      user.meta.last_row_id,
      await sha256Hex(token),
      ua ?? null,
      futureIso(SESSION_HOURS * 60)
    );
    await this.repo.audit(Number(user.meta.last_row_id), null, "resident.registration.phone_verified", "resident", Number(resident.meta.last_row_id), {
      authMethod: kind === "student" ? "listed_institution" : "other"
    });
    await this.repo.audit(Number(user.meta.last_row_id), null, "resident.registration.resident_created", "resident", Number(resident.meta.last_row_id), {
      residentCode,
      authMethod: kind === "student" ? "listed_institution" : "other",
      hasGhanaCardNumber: Boolean(gcn)
    });
    return { token, resident: await this.me({ residentId: Number(resident.meta.last_row_id) } as AuthUser) };
  }

  async me(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    const row = await this.repo.first<Record<string, unknown>>(`
      SELECT r.id, r.resident_code, r.first_name, r.middle_name, r.last_name, r.status, r.gender, r.phone_verified_at,
             r.resident_kind, r.institution_id, r.ghana_card_number, u.phone, u.email,
             i.code AS institution_code, i.name AS institution_name, r.student_id
      FROM residents r JOIN users u ON u.id = r.user_id LEFT JOIN institutions i ON i.id = r.institution_id
      WHERE r.id = ?
    `, actor.residentId);
    if (!row) return null;
    return presentResidentRow(row);
  }

  async updateMe(actor: AuthUser, data: { firstName?: string | null; middleName?: string | null; lastName?: string | null; email?: string | null; gender?: string | null }) {
    if (!actor.residentId) throw new Error("Resident session required");
    if (data.gender != null && !["female", "male", "other", "not_specified"].includes(data.gender)) throw new Error("Invalid gender");
    const current = await this.repo.first<Record<string, unknown>>("SELECT first_name,middle_name,last_name,gender FROM residents WHERE id = ?", actor.residentId);
    const nameChanged = [["firstName","first_name"],["middleName","middle_name"],["lastName","last_name"]].some(([input,column]) => data[input as keyof typeof data] != null && data[input as keyof typeof data] !== current?.[column]);
    const genderChanged = data.gender != null && data.gender !== current?.gender;
    if (nameChanged || (genderChanged && current?.gender)) {
      const verified = await this.repo.first("SELECT id FROM documents WHERE resident_id = ? AND document_type IN ('ghana_card','student_card') AND status = 'verified' LIMIT 1", actor.residentId);
      if(verified) throw new Error("Verified identity changes require management review");
    }
    if (genderChanged) {
      const allocated = await this.repo.first("SELECT id FROM allocations WHERE resident_id = ? AND status = 'active' LIMIT 1", actor.residentId);
      if (allocated) throw new Error("Invalid gender change: an active allocation uses the staff correction route");
    }
    await this.repo.run(
      "UPDATE residents SET first_name = COALESCE(?, first_name), middle_name = COALESCE(?, middle_name), last_name = COALESCE(?, last_name), gender = COALESCE(?, gender), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      data.firstName ?? null,
      data.middleName ?? null,
      data.lastName ?? null,
      data.gender ?? null,
      actor.residentId
    );
    if (data.email) await this.repo.run("UPDATE users SET email = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", data.email, actor.id);
    await this.repo.audit(actor.id, null, "resident.profile.updated", "resident", actor.residentId, data.gender ? { genderSet: true } : undefined);
    return this.me(actor);
  }

  async uploadIdentityDocument(actor: AuthUser, type: "student_card" | "ghana_card", file: File) {
    if (!actor.residentId) throw new Error("Resident session required");
    if (!this.documents) throw new Error("Document storage is not configured");
    const validated = validateUploadFile(file, "Document");
    await assertUploadMagicBytes(file, "Document");
    const existing = await this.repo.first<{ id: number; status: string }>(
      "SELECT id, status FROM documents WHERE resident_id = ? AND document_type = ? AND status IN ('uploaded', 'verified', 'rejected') ORDER BY id DESC",
      actor.residentId,
      type
    );
    if (existing && existing.status === "verified") {
      throw new Error("A verified identity document of this type is already on file and cannot be replaced until it is rejected");
    }
    if (existing && existing.status === "uploaded") {
      throw new Error("An identity document of this type is already on file and cannot be replaced until it is rejected");
    }
    const key = opaqueObjectKey();
    await this.documents.put(key, file.stream(), { httpMetadata: { contentType: validated.contentType } });
    if (existing && existing.status === "rejected") {
      await this.repo.run(
        "UPDATE documents SET status = 'archived', archived_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND resident_id = ? AND status = 'rejected'",
        existing.id,
        actor.residentId
      );
    }
    const res = await this.repo.run("INSERT INTO documents (owner_user_id, resident_id, document_type, status, r2_bucket, r2_key, original_filename, content_type, size_bytes, uploaded_by_user_id, replaces_document_id) VALUES (?, ?, ?, 'uploaded', 'DOCUMENTS', ?, ?, ?, ?, ?, ?)", actor.id, actor.residentId, type, key, validated.safeFilename, validated.contentType, validated.size, actor.id, existing?.id ?? null);
    await this.repo.audit(actor.id, null, `resident.document.${type}_uploaded`, "document", res.meta.last_row_id, { replacedRejected: Boolean(existing) });
    return this.ownDocument(actor, Number(res.meta.last_row_id));
  }

  documentsFor(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all("SELECT id, document_type, status, rejection_reason, verified_at, original_filename, content_type, size_bytes, created_at FROM documents WHERE resident_id = ? AND status NOT IN ('deleted', 'archived') ORDER BY id DESC", actor.residentId);
  }

  async ownDocument(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const doc = await this.repo.first<Record<string, unknown>>("SELECT id, document_type, status, rejection_reason, verified_at, original_filename, content_type, size_bytes, created_at FROM documents WHERE id = ? AND resident_id = ? AND status NOT IN ('deleted')", id, actor.residentId);
    if (!doc) throw new Error("Document not found");
    return doc;
  }

  async ownDocumentContent(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    if (!this.documents) throw new Error("Document storage is not configured");
    const doc = await this.ownDocument(actor, id);
    const stored = await this.repo.first<{ r2_key: string }>("SELECT r2_key FROM documents WHERE id = ? AND resident_id = ?", id, actor.residentId);
    if (!stored?.r2_key) throw new Error("Document content not found");
    const object = await this.documents.get(stored.r2_key);
    if (!object) throw new Error("Document content not found");
    await this.repo.audit(actor.id, null, "resident.document.content_accessed", "document", id, { documentType: doc.document_type });
    return { object, document: doc };
  }

  async createApplication(actor: AuthUser, input: number | { academicSessionId?: number | null; leasePeriodId?: number | null; roomTypeId?: number | null }) {
    if (!actor.residentId) throw new Error("Resident session required");
    const availability = await readApplicationAvailability(this.repo);
    const availabilityError = applicationStartError(availability);
    if (availabilityError) throw new Error(availabilityError);
    const data = typeof input === "number" ? { academicSessionId: input, leasePeriodId: null as number | null, roomTypeId: null as number | null } : input;
    let academicSessionId: number | null = data.academicSessionId ?? null;
    let leasePeriodId: number | null = data.leasePeriodId ?? null;
    let leaseKind: string | null = null;

    if (leasePeriodId != null) {
      const period = await this.repo.first<Record<string, unknown>>(
        "SELECT id, kind, status, academic_session_id FROM lease_periods WHERE id = ?",
        leasePeriodId
      );
      if (!period || String(period.status) !== "active") throw new Error("Active lease period not found");
      leaseKind = String(period.kind);
      if (leaseKind === "academic_calendar") {
        const periodSession = period.academic_session_id == null ? null : Number(period.academic_session_id);
        if (academicSessionId == null) academicSessionId = periodSession;
        else if (periodSession != null && academicSessionId !== periodSession) {
          throw new Error("Academic session does not match the selected lease period");
        }
        if (academicSessionId != null) {
          const session = await this.repo.first("SELECT id FROM academic_sessions WHERE id = ? AND status = 'active'", academicSessionId);
          if (!session) throw new Error("Active academic session not found");
        }
      } else if (academicSessionId != null) {
        throw new Error("Calendar Year and Short-Term applications must not include an academic session");
      }
      const existingPeriod = await this.repo.first(
        "SELECT id FROM applications WHERE resident_id = ? AND lease_period_id = ? AND status IN ('draft', 'submitted', 'under_review', 'corrections_required', 'approved')",
        actor.residentId,
        leasePeriodId
      );
      if (existingPeriod) throw new Error("Active application already exists for this accommodation period");
    } else if (academicSessionId != null) {
      const session = await this.repo.first("SELECT id FROM academic_sessions WHERE id = ? AND status = 'active'", academicSessionId);
      if (!session) throw new Error("Active academic session not found");
      leaseKind = "academic_calendar";
      const existing = await this.repo.first(
        "SELECT id FROM applications WHERE resident_id = ? AND academic_session_id = ? AND lease_period_id IS NULL AND status IN ('draft', 'submitted', 'under_review', 'corrections_required', 'approved')",
        actor.residentId,
        academicSessionId
      );
      if (existing) throw new Error("Active application already exists for this session");
    } else {
      throw new Error("Application requires a lease period or academic session");
    }

    const roomTypeId = await this.assertPreferredRoomType(data.roomTypeId ?? null);
    const number = await this.repo.allocateApplicationNumber();
    try {
      const res = await this.repo.run(
        "INSERT INTO applications (resident_id, academic_session_id, lease_period_id, lease_kind, preferred_room_type_id, application_number, status) VALUES (?, ?, ?, ?, ?, ?, 'draft')",
        actor.residentId,
        academicSessionId,
        leasePeriodId,
        leaseKind,
        roomTypeId,
        number
      );
      await this.repo.audit(actor.id, null, "resident.application.created", "application", res.meta.last_row_id, { leaseKind, leasePeriodId, academicSessionId });
      return this.repo.get("applications", Number(res.meta.last_row_id));
    } catch (error) {
      const message = String((error as Error).message);
      if (message.includes("UNIQUE") || message.includes("one_active")) {
        throw new Error(leasePeriodId != null
          ? "Active application already exists for this accommodation period"
          : "Active application already exists for this session");
      }
      throw error;
    }
  }

  applications(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all("SELECT id, application_number, academic_session_id, lease_period_id, lease_kind, preferred_room_type_id, status, created_at, submitted_at, reviewed_at, decision_notes, correction_request, status_reason, withdrawn_at, cancelled_at FROM applications WHERE resident_id = ? ORDER BY id DESC", actor.residentId);
  }

  async ownApplication(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const app = await this.repo.first<Record<string, unknown>>("SELECT id, application_number, academic_session_id, lease_period_id, lease_kind, preferred_room_type_id, status, created_at, submitted_at, reviewed_at, decision_notes, correction_request, status_reason, withdrawn_at, cancelled_at FROM applications WHERE id = ? AND resident_id = ?", id, actor.residentId);
    if (!app) throw new Error("Application not found");
    return app;
  }

  async updateApplication(actor: AuthUser, id: number, data: { notes?: string | null }) {
    const app = await this.ownApplication(actor, id);
    if (app.status !== "draft" && app.status !== "corrections_required") throw new Error("Invalid workflow transition");
    await this.repo.run("UPDATE applications SET decision_notes = COALESCE(?, decision_notes), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", data.notes ?? null, id);
    await this.repo.audit(actor.id, null, "resident.application.updated", "application", id);
    return this.ownApplication(actor, id);
  }

  async submitApplication(actor: AuthUser, id: number) {
    const app = await this.ownApplication(actor, id);
    if (app.status !== "draft" && app.status !== "corrections_required") throw new Error("Invalid workflow transition");
    const profile = await this.me(actor) as Record<string, unknown> | null;
    if (!profile?.phone_verified_at || !profile?.first_name || !profile?.last_name) throw new Error("Incomplete application");
    const kindRaw = profile.resident_kind ?? "student";
    if (!isResidentKind(kindRaw)) throw new Error("Incomplete application");
    const kind = kindRaw as ResidentKind;
    if (kind === "student" && (!profile.student_id || !profile.institution_code)) {
      throw new Error("Incomplete application");
    }
    if (kind === "non_student" && !profile.has_ghana_card_number) {
      throw new Error("Incomplete application");
    }
    const docs = await this.repo.all(
      "SELECT document_type, status FROM documents WHERE resident_id = ? AND document_type IN ('student_card', 'ghana_card') AND status IN ('uploaded', 'verified')",
      actor.residentId
    );
    const docRows = (docs.results ?? docs) as Array<{ document_type: string; status: string }>;
    try {
      assertIdentityDocsForSubmit(kind, Array.isArray(docRows) ? docRows : []);
    } catch {
      throw new Error("Incomplete application");
    }
    if (!profile.gender) throw new Error("Incomplete application");
    const activeTypes = await this.repo.first<{ total: number }>("SELECT COUNT(*) AS total FROM room_types WHERE status = 'active'");
    if (Number(activeTypes?.total ?? 0) > 0 && !app.preferred_room_type_id) throw new Error("Incomplete application");
    await this.repo.run("UPDATE applications SET status = 'submitted', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status IN ('draft', 'corrections_required')", id);
    await this.repo.audit(actor.id, null, "resident.application.submitted", "application", id);
    return this.ownApplication(actor, id);
  }

  async withdrawApplication(actor: AuthUser, id: number, reason: string) {
    const app = await this.ownApplication(actor, id);
    if (!["draft", "submitted", "under_review", "corrections_required"].includes(String(app.status))) {
      throw new Error("Invalid workflow transition");
    }
    const note = reason.trim();
    if (note.length < 3 || note.length > 2000) throw new Error("Invalid withdrawal reason");
    const commitment = await this.repo.first(
      "SELECT id FROM bookings WHERE application_id = ? AND status IN ('pending', 'confirmed', 'completed') LIMIT 1",
      id
    );
    if (commitment) throw new Error("Invalid workflow transition: a booking already exists");
    await this.repo.run(
      `UPDATE applications
       SET status = 'withdrawn', withdrawn_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           status_actor = 'resident', status_reason = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND resident_id = ? AND status IN ('draft', 'submitted', 'under_review', 'corrections_required')`,
      note,
      id,
      actor.residentId
    );
    await this.repo.audit(actor.id, null, "resident.application.withdrawn", "application", id, { status: "withdrawn" });
    return this.ownApplication(actor, id);
  }

  async setPreferredRoomType(actor: AuthUser, id: number, roomTypeId: number) {
    const app = await this.ownApplication(actor, id);
    if (app.status !== "draft" && app.status !== "corrections_required") throw new Error("Invalid workflow transition");
    const typeId = await this.assertPreferredRoomType(roomTypeId);
    await this.repo.run(
      "UPDATE applications SET preferred_room_type_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND resident_id = ?",
      typeId,
      id,
      actor.residentId
    );
    return this.ownApplication(actor, id);
  }

  roomTypes() {
    return this.repo.all("SELECT id, code, name, description FROM room_types WHERE status = 'active' ORDER BY name");
  }

  async applicationRequirements(actor: AuthUser, id: number) {
    const app = await this.ownApplication(actor, id);
    const profile = await this.me(actor) as Record<string, unknown>;
    const docs = await this.documentsFor(actor);
    const docRows = ((docs.results ?? docs) as Array<{ document_type: string; status: string }>);
    const has = (type: string) => docRows.some((row) => row.document_type === type && (row.status === "uploaded" || row.status === "verified"));
    const student = profile.resident_kind !== "non_student";
    const items = [
      { key: "phone", label: "Verify your phone", ready: Boolean(profile.phone_verified_at), href: "/profile" },
      { key: "name", label: "Complete your name", ready: Boolean(profile.first_name && profile.last_name), href: "/profile" },
      { key: "gender", label: "Record accommodation gender", ready: Boolean(profile.gender), href: "/profile" },
      { key: "ghana_card", label: "Upload a Ghana Card", ready: has("ghana_card") || Boolean(profile.has_ghana_card_number), href: "/documents" }
    ];
    if (student) items.push({ key: "student_card", label: "Upload a Student Card", ready: has("student_card"), href: "/documents" });
    const types = await this.repo.first<{ total: number }>("SELECT COUNT(*) AS total FROM room_types WHERE status = 'active'");
    if (Number(types?.total ?? 0) > 0) {
      items.push({ key: "room_type", label: "Choose a preferred room type", ready: Boolean(app.preferred_room_type_id), href: "/application" });
    }
    return { applicationId: id, status: app.status, correctionRequest: app.correction_request ?? null, items };
  }

  async portalAccess(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    await syncResidentStay(this.repo, actor.residentId, { id: actor.id, staffId: null });
    const approved = await this.repo.first("SELECT id FROM applications WHERE resident_id = ? AND status = 'approved' LIMIT 1", actor.residentId);
    const booking = await this.repo.first("SELECT id FROM bookings WHERE resident_id = ? AND status IN ('pending', 'confirmed', 'completed') LIMIT 1", actor.residentId);
    const allocation = await this.repo.first(`SELECT id FROM allocations WHERE resident_id = ? AND ${CURRENT_STAY_SQL} LIMIT 1`, actor.residentId);
    const resident = Boolean(allocation);
    const admitted = Boolean(approved || booking);
    return {
      stage: resident ? "resident" : admitted ? "approved_applicant" : "applicant",
      modules: {
        home: true,
        profile: true,
        documents: true,
        application: true,
        messages: true,
        announcements: true,
        booking: admitted,
        payments: true,
        room: resident,
        maintenance: resident,
        internet: resident
      }
    };
  }

  private async assertPreferredRoomType(roomTypeId: number | null) {
    if (roomTypeId == null) return null;
    if (!Number.isInteger(roomTypeId) || roomTypeId <= 0) throw new Error("Invalid room type");
    const row = await this.repo.first("SELECT id FROM room_types WHERE id = ? AND status = 'active'", roomTypeId);
    if (!row) throw new Error("Invalid room type");
    return roomTypeId;
  }

  bookings(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT b.id, b.booking_number, b.academic_session_id, b.application_id, b.status,
             b.total_amount_minor, b.currency, b.booked_at, b.expires_at, b.cancelled_at,
             b.completed_at, b.created_at, b.payment_attention_required, b.payment_attention_reason,
             b.lease_period_id, b.lease_kind, b.starts_on, b.ends_on, b.maintenance_fee_minor,
             b.partial_payment_authorized, b.payment_requirement_type,
             b.payment_fixed_amount_minor, b.payment_percentage_basis_points,
             b.prior_booking_id,
             s.code AS academic_session_code, s.name AS academic_session_name,
             lp.code AS lease_period_code, lp.name AS lease_period_name,
             a.application_number,
             room.room_code AS priced_room_code, room.room_name AS priced_room_name
      FROM bookings b
      LEFT JOIN academic_sessions s ON s.id = b.academic_session_id
      LEFT JOIN lease_periods lp ON lp.id = b.lease_period_id
      LEFT JOIN applications a ON a.id = b.application_id
      LEFT JOIN rooms room ON room.id = b.priced_room_id
      WHERE b.resident_id = ?
      ORDER BY b.id DESC
    `, actor.residentId);
  }

  payments(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT p.id, p.booking_id, p.payment_reference, p.status, p.amount_minor, p.currency,
             p.method, p.paid_at, p.submitted_at, p.verified_at, p.created_at,
             b.booking_number,
             d.id AS slip_document_id, d.original_filename AS slip_filename,
             d.content_type AS slip_content_type, d.size_bytes AS slip_size_bytes
      FROM payments p
      LEFT JOIN bookings b ON b.id = p.booking_id
      LEFT JOIN documents d ON d.payment_id = p.id AND d.document_type = 'payment_slip' AND d.status <> 'archived'
      WHERE p.resident_id = ?
      ORDER BY p.id DESC
    `, actor.residentId);
  }

  async paymentSummary(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    const booking = await this.repo.first<Record<string, unknown>>("SELECT * FROM bookings WHERE resident_id = ? AND status IN ('pending', 'confirmed') ORDER BY id DESC LIMIT 1", actor.residentId);
    if (!booking) return null;
    const totals = await this.repo.first<{ verified_minor: number; submitted_minor: number; pending_minor: number; refunded_minor: number }>(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_minor - refunded_amount_minor ELSE 0 END), 0) AS verified_minor,
        COALESCE(SUM(CASE WHEN status = 'submitted' THEN amount_minor ELSE 0 END), 0) AS submitted_minor,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_minor ELSE 0 END), 0) AS pending_minor,
        COALESCE(SUM(refunded_amount_minor), 0) AS refunded_minor
      FROM payments
      WHERE booking_id = ? AND resident_id = ?
    `, booking.id, actor.residentId);
    const setting = await this.repo.first<{ requirement_type: string; fixed_amount_minor: number | null; percentage_basis_points: number | null }>("SELECT requirement_type, fixed_amount_minor, percentage_basis_points FROM payment_confirmation_settings WHERE id = 1 AND status = 'active'");
    const financial = computeAgreementFinancial(booking, Number(totals?.verified_minor ?? 0));
    const accommodation = financial.agreed_accommodation_amount_minor;
    const verified = financial.verified_paid_minor;
    const required = isPartialPaymentAuthorized(booking)
      ? arrangementMinimumMinor(financial.total_obligation_minor, booking)
      : this.requiredConfirmationAmount(financial.total_obligation_minor, setting ?? { requirement_type: "full", fixed_amount_minor: null, percentage_basis_points: null });
    const partial = isPartialPaymentAuthorized(booking);
    return {
      bookingId: booking.id,
      bookingNumber: booking.booking_number,
      bookingStatus: booking.status,
      newPaymentEligible: paymentEligibility(booking) === null && financial.balance_minor > 0 && Number(totals?.pending_minor ?? 0) + Number(totals?.submitted_minor ?? 0) < financial.balance_minor,
      paymentEligibilityReason: paymentEligibility(booking),
      bookingTotalMinor: accommodation,
      maintenanceFeeMinor: financial.maintenance_fee_minor,
      agreementObligationMinor: financial.total_obligation_minor,
      verifiedTotalMinor: verified,
      outstandingMinor: Math.max(financial.balance_minor, 0),
      balanceMinor: financial.balance_minor,
      submittedTotalMinor: Number(totals?.submitted_minor ?? 0),
      pendingTotalMinor: Number(totals?.pending_minor ?? 0),
      refundedTotalMinor: Number(totals?.refunded_minor ?? 0),
      requiredConfirmationAmountMinor: required,
      remainingToConfirmationMinor: Math.max(required - verified, 0),
      confirmationRequirementMet: verified >= required,
      currency: booking.currency ?? "GHS",
      paymentAttentionRequired: Boolean(booking.payment_attention_required),
      paymentAttentionReason: booking.payment_attention_reason ?? null,
      partialPaymentAuthorized: partial,
      paymentRequirementType: (booking.payment_requirement_type as string | null) ?? (partial ? null : "full"),
      paymentFixedAmountMinor: booking.payment_fixed_amount_minor == null ? null : Number(booking.payment_fixed_amount_minor),
      paymentPercentageBasisPoints: booking.payment_percentage_basis_points == null ? null : Number(booking.payment_percentage_basis_points)
    };
  }

  private requiredConfirmationAmount(total: number, setting: { requirement_type: string; fixed_amount_minor: number | null; percentage_basis_points: number | null }) {
    if (setting.requirement_type === "fixed") return Math.min(Number(setting.fixed_amount_minor ?? total), total);
    if (setting.requirement_type === "percentage") return Math.ceil(total * Number(setting.percentage_basis_points ?? 10000) / 10000);
    return total;
  }

  private async requireResidentPaymentMethod(method:string) {
    const configured=await this.repo.first("SELECT method FROM payment_instructions WHERE method=? AND enabled=1 AND length(trim(title))>0 AND length(trim(instructions))>0",method);
    if(!configured) throw new Error("This payment method is unavailable; contact management");
  }

  async createPayment(actor: AuthUser, data: { bookingId: number; amountMinor: number; currency: string; method: string; paidAt?: string | null; notes?: string | null }) {
    if (!actor.residentId) throw new Error("Resident session required");
    if (!paymentMethods.has(data.method)) throw new Error("Invalid payment method");
    await this.requireResidentPaymentMethod(data.method);
    if (!Number.isInteger(data.amountMinor) || data.amountMinor <= 0) throw new Error("Payment amount must be positive");
    const booking = await this.repo.first<Record<string, unknown>>("SELECT * FROM bookings WHERE id = ? AND resident_id = ? AND status IN ('pending', 'confirmed')", data.bookingId, actor.residentId);
    if (!booking) throw new Error("Booking not found");
    const eligibilityError = paymentEligibility(booking);
    if (eligibilityError) throw new Error(eligibilityError);
    if (!Number.isSafeInteger(data.amountMinor)) throw new Error("Payment amount must be a safe integer");
    if (String(data.currency).toUpperCase() !== String(booking.currency).toUpperCase()) throw new Error("Payment currency must match booking currency");
    const totals = await this.repo.first<{ verified_minor: number }>("SELECT COALESCE(SUM(amount_minor), 0) - COALESCE(SUM(refunded_amount_minor), 0) AS verified_minor FROM payments WHERE booking_id = ? AND resident_id = ? AND status = 'verified'", data.bookingId, actor.residentId);
    const verified = Number(totals?.verified_minor ?? 0);
    const obligation = agreementObligationMinor(booking);
    const outstandingMinor = Math.max(obligation - verified, 0);
    if (data.amountMinor > outstandingMinor) throw new Error("Payment would exceed booking total");

    const partial = isPartialPaymentAuthorized(booking);
    if (!partial) {
      // Full-payment default: resident must submit the full remaining obligation.
      if (data.amountMinor !== outstandingMinor) {
        throw new Error("Full payment is required for this agreement; submit the full outstanding balance");
      }
    } else if (verified === 0) {
      const minimum = arrangementMinimumMinor(obligation, booking);
      if (data.amountMinor < minimum && data.amountMinor !== outstandingMinor) {
        throw new Error("Payment amount is below the approved partial-payment arrangement minimum");
      }
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const paymentReference = await this.repo.allocatePaymentReference();
      try {
        const res = await this.repo.run(
          GUARDED_PAYMENT_INSERT + " AND EXISTS (SELECT 1 FROM payment_instructions i WHERE i.method=? AND i.enabled=1 AND length(trim(i.title))>0 AND length(trim(i.instructions))>0)",
          data.bookingId,
          actor.residentId,
          paymentReference,
          data.amountMinor,
          data.currency,
          data.method,
          data.paidAt ?? null,
          data.notes ?? null,
          data.bookingId, actor.residentId, 0, data.currency.toUpperCase(), data.amountMinor,
          data.amountMinor,data.method,data.paidAt??null,data.notes??null,data.method
        );
        if (Number(res.meta.changes) !== 1) throw new Error("Payment is ineligible, already pending, or would exceed the remaining obligation");
        await this.repo.audit(actor.id, null, "resident.payment.created", "payment", res.meta.last_row_id, { bookingId: data.bookingId, amountMinor: data.amountMinor });
        return this.repo.get("payments", Number(res.meta.last_row_id));
      } catch (error) {
        if (String((error as Error).message).includes("payment_reference") && attempt < 2) continue;
        throw error;
      }
    }
    throw new Error("Unable to create payment with unique payment reference");
  }

  async submitPayment(actor: AuthUser, paymentId: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const payment = await this.repo.first<Record<string, unknown>>("SELECT * FROM payments WHERE id = ? AND resident_id = ?", paymentId, actor.residentId);
    if (!payment) throw new Error("Payment not found");
    if (payment.status !== "pending") throw new Error("Invalid workflow transition");
    await this.requireResidentPaymentMethod(String(payment.method));
    const booking = await this.repo.first<Record<string, unknown>>("SELECT * FROM bookings WHERE id = ? AND resident_id = ?", payment.booking_id, actor.residentId);
    if (!booking) throw new Error("Booking not found");
    const eligibilityError = paymentEligibility(booking);
    if (eligibilityError) throw new Error(eligibilityError);
    const result = await this.repo.run(`UPDATE payments SET status = 'submitted', submitted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND resident_id = ? AND status = 'pending'
      AND EXISTS (SELECT 1 FROM payment_instructions i WHERE i.method=payments.method AND i.enabled=1 AND length(trim(i.title))>0 AND length(trim(i.instructions))>0)
      AND EXISTS (SELECT 1 FROM bookings b WHERE b.id = payments.booking_id AND b.resident_id = payments.resident_id
        AND b.status IN ('pending', 'confirmed') AND (b.application_id IS NOT NULL OR b.prior_booking_id IS NOT NULL)
        AND (b.status <> 'pending' OR b.expires_at IS NULL OR julianday(b.expires_at) > julianday('now'))
        AND (SELECT COALESCE(SUM(CASE WHEN p.status = 'verified' THEN p.amount_minor - p.refunded_amount_minor ELSE p.amount_minor END), 0)
          FROM payments p WHERE p.booking_id = b.id AND p.status IN ('pending', 'submitted', 'verified')) <= b.total_amount_minor + COALESCE(b.maintenance_fee_minor, 0))`, paymentId, actor.residentId);
    // This UPDATE targets one primary key; D1's count includes notification/task triggers.
    if (!(Number(result.meta.changes) > 0)) throw new Error("Payment is no longer eligible for submission");
    await this.repo.audit(actor.id, null, "resident.payment.submitted", "payment", paymentId);
    return this.repo.get("payments", paymentId);
  }

  async uploadPaymentSlip(actor: AuthUser, paymentId: number, file: File) {
    if (!actor.residentId) throw new Error("Resident session required");
    const payment = await this.repo.first<Record<string, unknown>>("SELECT * FROM payments WHERE id = ? AND resident_id = ?", paymentId, actor.residentId);
    if (!payment) throw new Error("Payment not found");
    if (!["pending", "submitted"].includes(String(payment.status))) throw new Error("Invalid workflow transition");
    await this.requireResidentPaymentMethod(String(payment.method));
    if (!this.documents) throw new Error("Document storage is not configured");
    const validated = validateUploadFile(file, "Payment slip");
    await assertUploadMagicBytes(file, "Payment slip");
    const key = opaqueObjectKey();
    await this.documents.put(key, file.stream(), { httpMetadata: { contentType: validated.contentType } });
    const res = await this.repo.run(
      "INSERT INTO documents (owner_user_id, resident_id, booking_id, payment_id, document_type, status, r2_bucket, r2_key, original_filename, content_type, size_bytes, uploaded_by_user_id) VALUES (?, ?, ?, ?, 'payment_slip', 'uploaded', 'DOCUMENTS', ?, ?, ?, ?, ?)",
      actor.id,
      actor.residentId,
      payment.booking_id,
      paymentId,
      key,
      validated.safeFilename,
      validated.contentType,
      validated.size,
      actor.id
    );
    await this.repo.audit(actor.id, null, "resident.payment.slip_uploaded", "document", res.meta.last_row_id, { paymentId });
    return this.ownDocument(actor, Number(res.meta.last_row_id));
  }

  /** Resident read-only refund view (own refunds only; staff reasons/notes are never exposed). */
  refunds(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT r.id, r.refund_number, r.amount_minor, r.currency, r.status, r.requested_at, r.approved_at, r.paid_at,
             r.payout_method, r.payout_reference, p.payment_reference, b.booking_number, cn.credit_note_number
      FROM refunds r
      JOIN payments p ON p.id = r.payment_id
      LEFT JOIN bookings b ON b.id = r.booking_id
      LEFT JOIN credit_notes cn ON cn.refund_id = r.id
      WHERE r.resident_id = ?
      ORDER BY r.id DESC
    `, actor.residentId);
  }

  creditNotes(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT cn.id, cn.credit_note_number, cn.amount_minor, cn.currency, cn.status, cn.issued_at,
             r.refund_number, p.payment_reference, b.booking_number, rec.receipt_number
      FROM credit_notes cn
      JOIN refunds r ON r.id = cn.refund_id
      JOIN payments p ON p.id = cn.payment_id
      LEFT JOIN bookings b ON b.id = cn.booking_id
      LEFT JOIN receipts rec ON rec.id = cn.receipt_id
      WHERE cn.resident_id = ?
      ORDER BY cn.id DESC
    `, actor.residentId);
  }

  receipts(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT rec.id, rec.receipt_number, rec.status, rec.issued_at, rec.voided_at,
             p.payment_reference, p.amount_minor, p.currency, p.method, p.verified_at
      FROM receipts rec
      JOIN payments p ON p.id = rec.payment_id
      WHERE p.resident_id = ?
      ORDER BY rec.id DESC
    `, actor.residentId);
  }

  async receipt(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const receipt = await this.repo.first(`
      SELECT rec.id, rec.receipt_number, rec.status, rec.issued_at, rec.voided_at,
             p.payment_reference, p.amount_minor, p.currency, p.method, p.verified_at,
             b.booking_number, r.first_name, r.middle_name, r.last_name,
             u.display_name AS issuing_staff_name
      FROM receipts rec
      JOIN payments p ON p.id = rec.payment_id
      JOIN bookings b ON b.id=p.booking_id
      JOIN residents r ON r.id=p.resident_id
      LEFT JOIN staff st ON st.id=rec.issued_by_staff_id
      LEFT JOIN users u ON u.id=st.user_id
      WHERE rec.id = ? AND p.resident_id = ?
    `, id, actor.residentId);
    if (!receipt) throw new Error("Receipt not found");
    return receipt;
  }

  allocation(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.first(`
      SELECT a.id, a.status, a.starts_on, a.ends_on, a.assigned_at, a.released_at,
             room.room_code, room.room_name, room.gender_policy AS room_gender_policy, room.status AS room_status,
             b.bed_code, b.label,
             s.code AS academic_session_code, s.name AS academic_session_name,
             bk.booking_number, bk.lease_kind, bk.starts_on AS agreement_starts_on, bk.ends_on AS agreement_ends_on
      FROM allocations a
      JOIN beds b ON b.id = a.bed_id
      JOIN rooms room ON room.id = b.room_id
      LEFT JOIN academic_sessions s ON s.id = a.academic_session_id
      JOIN bookings bk ON bk.id = a.booking_id
      WHERE a.resident_id = ? AND a.status = 'active'
      ORDER BY a.id DESC
      LIMIT 1
    `, actor.residentId);
  }

  allocations(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT a.id, a.status, a.starts_on, a.ends_on, a.assigned_at, a.released_at,
             room.room_code, room.room_name, room.gender_policy AS room_gender_policy, room.status AS room_status,
             b.bed_code, b.label,
             s.code AS academic_session_code, s.name AS academic_session_name,
             bk.booking_number, bk.lease_kind, bk.starts_on AS agreement_starts_on, bk.ends_on AS agreement_ends_on
      FROM allocations a
      JOIN beds b ON b.id = a.bed_id
      JOIN rooms room ON room.id = b.room_id
      LEFT JOIN academic_sessions s ON s.id = a.academic_session_id
      JOIN bookings bk ON bk.id = a.booking_id
      WHERE a.resident_id = ?
      ORDER BY CASE WHEN a.status = 'active' THEN 0 ELSE 1 END, COALESCE(a.starts_on, a.assigned_at) DESC, a.id DESC
    `, actor.residentId);
  }

  private maintenanceSelect(where: string) {
    return `
      SELECT m.id, m.request_number, m.category, m.priority, m.status, m.title, m.description,
             m.opened_at, m.assigned_at, m.started_at, m.resolved_at, m.closed_at,
             room.room_code, room.room_name,
             b.bed_code, b.label AS bed_label
      FROM maintenance_requests m
      LEFT JOIN rooms room ON room.id = m.room_id
      LEFT JOIN beds b ON b.id = m.bed_id
      WHERE ${where}
    `;
  }

  async createMaintenance(actor: AuthUser, data: { category: string; priority?: string; title: string; description?: string | null }) {
    if (!actor.residentId) throw new Error("Resident session required");
    if (!maintenanceCategories.has(data.category)) throw new Error("Invalid maintenance category");
    const priority = data.priority ?? "normal";
    if (!maintenancePriorities.has(priority)) throw new Error("Invalid maintenance priority");
    if (!data.title.trim()) throw new Error("title is required");
    const allocation = await this.repo.first<{ bed_id: number }>(`SELECT bed_id FROM allocations WHERE resident_id = ? AND ${CURRENT_STAY_SQL} ORDER BY id DESC LIMIT 1`, actor.residentId);
    if (!allocation) throw new Error("Invalid workflow transition: an active allocation is required");
    const number = await this.repo.allocateMaintenanceRequestNumber();
    const res = await this.repo.run(
      "INSERT INTO maintenance_requests (request_number, resident_id, room_id, bed_id, category, priority, status, title, description) VALUES (?, ?, (SELECT room_id FROM beds WHERE id = ?), ?, ?, ?, 'open', ?, ?)",
      number,
      actor.residentId,
      allocation?.bed_id ?? null,
      allocation?.bed_id ?? null,
      data.category,
      priority,
      data.title,
      data.description ?? null
    );
    await this.repo.audit(actor.id, null, "resident.maintenance.created", "maintenance_request", res.meta.last_row_id, { requestNumber: number });
    return this.ownMaintenance(actor, Number(res.meta.last_row_id));
  }

  maintenance(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`${this.maintenanceSelect("m.resident_id = ?")} ORDER BY m.id DESC`, actor.residentId);
  }

  async ownMaintenance(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const row = await this.repo.first(`${this.maintenanceSelect("m.id = ? AND m.resident_id = ?")} LIMIT 1`, id, actor.residentId);
    if (!row) throw new Error("Maintenance request not found");
    return row;
  }

  private async announcementAudiences(actor: AuthUser) {
    const access = await this.portalAccess(actor);
    if (access.stage === "resident") return ["all", "residents"];
    if (access.stage === "approved_applicant") return ["all", "approved_applicants"];
    return ["all", "applicants"];
  }

  announcements(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.announcementAudiences(actor).then((audiences) => this.repo.all(
      `SELECT a.id, a.title, a.body, a.audience, a.severity, a.published_at, a.starts_at, a.expires_at
       FROM announcements a
       JOIN announcement_channels c ON c.announcement_id = a.id AND c.channel = 'resident_portal' AND c.status = 'enabled'
       WHERE a.status = 'published' AND a.audience IN (${audiences.map(() => "?").join(", ")})
         AND (a.starts_at IS NULL OR a.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         AND (a.expires_at IS NULL OR a.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ORDER BY COALESCE(a.starts_at, a.published_at, a.created_at) DESC, a.id DESC`,
      ...audiences
    ));
  }

  async announcement(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const audiences = await this.announcementAudiences(actor);
    const row = await this.repo.first(
      `SELECT a.id, a.title, a.body, a.audience, a.severity, a.published_at, a.starts_at, a.expires_at
       FROM announcements a
       JOIN announcement_channels c ON c.announcement_id = a.id AND c.channel = 'resident_portal' AND c.status = 'enabled'
       WHERE a.id = ? AND a.status = 'published' AND a.audience IN (${audiences.map(() => "?").join(", ")})
         AND (a.starts_at IS NULL OR a.starts_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         AND (a.expires_at IS NULL OR a.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      id,
      ...audiences
    );
    if (!row) throw new Error("Announcement not found");
    return row;
  }

  messages(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Resident session required");
    return this.repo.all(`
      SELECT d.id, d.status, d.delivered_at, d.read_at,
             m.subject, m.body, m.sent_at,
             CASE
               WHEN m.status = 'sent' THEN 'sent'
               WHEN m.status = 'partially_failed' THEN 'partially_failed'
               ELSE 'delivered'
             END AS message_status,
             'Kissmet Hostel' AS sender_label
      FROM portal_message_deliveries d
      JOIN message_recipient_snapshots rs ON rs.id = d.recipient_snapshot_id
      JOIN messages m ON m.id = d.message_id
      WHERE d.user_id = ?
        AND rs.user_id = ?
        AND rs.recipient_kind = 'resident'
        AND m.status IN ('sent', 'partially_failed')
      ORDER BY COALESCE(m.sent_at, d.delivered_at) DESC, d.id DESC
    `, actor.id, actor.id);
  }

  async message(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Resident session required");
    const row = await this.repo.first<Record<string, unknown>>(`
      SELECT d.id, d.status, d.delivered_at, d.read_at,
             m.subject, m.body, m.sent_at,
             CASE
               WHEN m.status = 'sent' THEN 'sent'
               WHEN m.status = 'partially_failed' THEN 'partially_failed'
               ELSE 'delivered'
             END AS message_status,
             'Kissmet Hostel' AS sender_label
      FROM portal_message_deliveries d
      JOIN message_recipient_snapshots rs ON rs.id = d.recipient_snapshot_id
      JOIN messages m ON m.id = d.message_id
      WHERE d.id = ?
        AND d.user_id = ?
        AND rs.user_id = ?
        AND rs.recipient_kind = 'resident'
        AND m.status IN ('sent', 'partially_failed')
      LIMIT 1
    `, id, actor.id, actor.id);
    if (!row) throw new Error("Message not found");
    return row;
  }

  async markMessageRead(actor: AuthUser, id: number) {
    await this.message(actor, id);
    await this.repo.run(`
      UPDATE portal_message_deliveries
      SET status = 'read',
          read_at = COALESCE(read_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND user_id = ?
    `, id, actor.id);
    await this.repo.audit(actor.id, null, "resident.message.read", "portal_message_delivery", id);
    return this.message(actor, id);
  }
}
