import { bytesToHex } from "../auth/crypto";
import { checkRateLimit, rateLimitKey } from "../auth/rate-limit";
import type { AuthUser } from "../auth/context";
import { AuthRepository } from "../repositories/auth.repository";
import type { AdminRepository } from "../repositories/admin.repository";
import { StaffTaskService } from "./staff-tasks.service";

const TERMS = new Set(["academic_calendar", "calendar_year", "short_term"]);
const STATUSES = ["new", "in_review", "responded", "resolved", "spam"] as const;
type EnquiryStatus = (typeof STATUSES)[number];

const HOUR_MS = 60 * 60 * 1000;
const PUBLIC_LIMIT = 5;

export class EnquiryService {
  constructor(
    private readonly repo: AdminRepository,
    private readonly auth: AuthRepository,
    private readonly tasks: StaffTaskService
  ) {}

  /**
   * Public, unauthenticated enquiry. Does not send SMS or email.
   * A filled honeypot is accepted silently and stored nowhere.
   */
  async createPublic(input: {
    name?: unknown;
    email?: unknown;
    phone?: unknown;
    preferredTerm?: unknown;
    message?: unknown;
    website?: unknown;
  }, ip: string) {
    await this.enforceRateLimit(ip);
    if (typeof input.website === "string" && input.website.trim()) {
      return { received: true as const, reference: null };
    }
    const contactName = requiredText(input.name, "Name", 2, 80);
    if (!/^[\p{L}][\p{L} .'-]{1,79}$/u.test(contactName)) throw new Error("Invalid name");
    const email = optionalText(input.email, "Email", 120);
    const phone = optionalText(input.phone, "Phone", 20);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
    if (phone && !/^[+0-9 ()-]{8,20}$/.test(phone)) throw new Error("Invalid phone");
    if (phone && phone.replace(/\D/g, "").length < 8) throw new Error("Invalid phone");
    if (!email && !phone) throw new Error("Invalid contact: email or phone is required");
    const preferred = optionalText(input.preferredTerm, "Preferred term", 40);
    if (preferred && !TERMS.has(preferred)) throw new Error("Invalid preferred term");
    const message = requiredText(input.message, "Message", 10, 2000);
    const pending = `pending-${crypto.randomUUID()}`;
    const inserted = await this.repo.run(
      `INSERT INTO accommodation_enquiries (
         enquiry_number, contact_name, email, phone, preferred_term, message, status
       ) VALUES (?, ?, ?, ?, ?, ?, 'new')`,
      pending,
      contactName,
      email,
      phone,
      preferred,
      message
    );
    const id = Number(inserted.meta.last_row_id);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid enquiry");
    const reference = `KSM-ENQ-${String(id).padStart(4, "0")}`;
    await this.repo.run(
      "UPDATE accommodation_enquiries SET enquiry_number = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      reference,
      id
    );
    await this.repo.audit(null, null, "public.enquiry.created", "enquiry", id, { status: "new" });
    await this.tasks.syncSubject("enquiry", id);
    return { received: true as const, reference };
  }

  async list(limit: number, offset: number, search?: string | null, status?: string | null) {
    if (status && status !== "all" && !STATUSES.includes(status as EnquiryStatus)) throw new Error("Invalid enquiry status");
    const where: string[] = [];
    const binds: unknown[] = [];
    const term = search?.trim();
    if (term) {
      where.push("(enquiry_number LIKE ? OR contact_name LIKE ?)");
      binds.push(`%${term}%`, `%${term}%`);
    }
    if (status && status !== "all") {
      where.push("status = ?");
      binds.push(status);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = await this.repo.first<{ total: number }>(`SELECT COUNT(*) AS total FROM accommodation_enquiries ${clause}`, ...binds);
    const rows = await this.repo.all(
      `SELECT id, enquiry_number, contact_name, email, phone, preferred_term, message, status, created_at, updated_at
       FROM accommodation_enquiries ${clause}
       ORDER BY id DESC LIMIT ? OFFSET ?`,
      ...binds,
      limit,
      offset
    );
    const grouped = await this.repo.all<{ status: string; count: number }>("SELECT status, COUNT(*) AS count FROM accommodation_enquiries GROUP BY status");
    const counts: Record<string, number> = { total: 0, open: 0 };
    for (const row of grouped.results ?? []) {
      const count = Number(row.count ?? 0);
      if (!row.status || !Number.isFinite(count)) continue;
      counts[String(row.status)] = count;
      counts.total += count;
      if (row.status === "new" || row.status === "in_review" || row.status === "responded") counts.open += count;
    }
    return { results: rows.results ?? [], total: Number(totalRow?.total ?? 0), counts };
  }

  async get(id: number) {
    const row = await this.repo.first("SELECT * FROM accommodation_enquiries WHERE id = ?", id);
    if (!row) throw new Error("Enquiry not found");
    return row;
  }

  async updateStatus(actor: AuthUser, id: number, status: string, note?: string | null) {
    if (!STATUSES.includes(status as EnquiryStatus) || status === "new") throw new Error("Invalid enquiry status");
    const current = await this.repo.first<{ status: string }>("SELECT status FROM accommodation_enquiries WHERE id = ?", id);
    if (!current) throw new Error("Enquiry not found");
    const allowed: Record<string, EnquiryStatus[]> = {
      new: ["in_review", "spam"],
      in_review: ["responded", "spam"],
      responded: ["resolved", "spam"],
      resolved: [],
      spam: []
    };
    if (!allowed[current.status]?.includes(status as EnquiryStatus)) throw new Error("Invalid workflow transition");
    const text = note?.trim() || null;
    if ((status === "responded" || status === "spam") && (!text || text.length > 2000)) throw new Error("Invalid note");
    if (text && text.length > 2000) throw new Error("Invalid note");
    if (status === "in_review") {
      await this.repo.run(
        `UPDATE accommodation_enquiries
         SET status = 'in_review', reviewed_by_staff_id = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND status = 'new'`,
        actor.staffId,
        id
      );
    } else if (status === "responded") {
      await this.repo.run(
        `UPDATE accommodation_enquiries
         SET status = 'responded', response_note = ?, responded_by_staff_id = ?, responded_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND status = 'in_review'`,
        text,
        actor.staffId,
        id
      );
    } else if (status === "resolved") {
      await this.repo.run(
        `UPDATE accommodation_enquiries
         SET status = 'resolved', resolution_note = ?, resolved_by_staff_id = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND status = 'responded'`,
        text,
        actor.staffId,
        id
      );
    } else {
      await this.repo.run(
        `UPDATE accommodation_enquiries
         SET status = 'spam', resolution_note = ?, resolved_by_staff_id = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND status IN ('new', 'in_review', 'responded')`,
        text,
        actor.staffId,
        id
      );
    }
    await this.repo.audit(actor.id, actor.staffId, `admin.enquiry.${status}`, "enquiry", id, { status });
    await this.tasks.syncSubject("enquiry", id);
    return this.get(id);
  }

  private async enforceRateLimit(ip: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`enquiry:${ip}`));
    const hash = bytesToHex(digest).slice(0, 32);
    if (!checkRateLimit(rateLimitKey({ surface: "public-enquiry", identity: hash }), PUBLIC_LIMIT, HOUR_MS)) {
      throw new Error("Too many accommodation enquiries. Try again later.");
    }
    const now = new Date();
    const cutoff = new Date(now.getTime() - HOUR_MS).toISOString();
    const attempt = await this.auth.hitRateLimit(`enquiry:ip:${hash}`, now.toISOString(), cutoff);
    if (attempt > PUBLIC_LIMIT) throw new Error("Too many accommodation enquiries. Try again later.");
  }
}

function requiredText(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "string") throw new Error(`Invalid ${label.toLowerCase()}`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw new Error(`Invalid ${label.toLowerCase()}`);
  return trimmed;
}

function optionalText(value: unknown, label: string, max: number) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new Error(`Invalid ${label.toLowerCase()}`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) throw new Error(`Invalid ${label.toLowerCase()}`);
  return trimmed;
}
