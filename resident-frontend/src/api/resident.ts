import { apiDownload, apiRequest } from "./client";
import type { AcademicSession, MaintenanceCategory, MaintenancePriority, ResidentAllocation, ResidentAnnouncement, ResidentApplication, ResidentBooking, ResidentDocument, ResidentLeasePeriod, ResidentMaintenanceRequest, ResidentMessage, ResidentPayment, ResidentPaymentSummary, ResidentProfile, ResidentReceipt, ResidentRefund, ResidentCreditNote } from "../types/resident";

export function fetchApplicationAvailability() {
  return apiRequest<{ ok: true; data: { status: string; note: string | null; opensOn: string | null; canStart: boolean } }>("/public/application-availability");
}

export function fetchPortalAccess() {
  return apiRequest<{ ok: true; data: { stage: string; modules: Record<string, boolean> } }>("/resident/me/portal-access");
}

export function fetchResidentProfile() {
  return apiRequest<{ ok: true; data: ResidentProfile }>("/resident/me");
}

export function updateResidentProfile(input: { firstName?: string; middleName?: string | null; lastName?: string; email?: string | null; gender?: string | null }) {
  return apiRequest<{ ok: true; data: ResidentProfile }>("/resident/me", {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export function fetchResidentDocuments() {
  return apiRequest<{ ok: true; data: ResidentDocument[] }>("/resident/me/documents");
}

export function uploadResidentIdentityDocument(type: "student_card" | "ghana_card", file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const path = type === "student_card" ? "/resident/me/documents/student-card" : "/resident/me/documents/ghana-card";
  return apiRequest<{ ok: true; data: ResidentDocument }>(path, { method: "POST", body: formData });
}

export function downloadResidentDocument(id: number) {
  return apiDownload(`/resident/me/documents/${id}/content`);
}

export function fetchResidentApplications() {
  return apiRequest<{ ok: true; data: ResidentApplication[] }>("/resident/me/applications");
}

export function fetchActiveAcademicSession() {
  return apiRequest<{ ok: true; data: AcademicSession | null }>("/resident/me/academic-session");
}

export function fetchActiveLeasePeriods() {
  return apiRequest<{ ok: true; data: ResidentLeasePeriod[] }>("/resident/me/lease-periods");
}

export function createResidentApplication(input: number | { academicSessionId?: number | null; leasePeriodId?: number | null }) {
  const body = typeof input === "number" ? { academicSessionId: input } : input;
  return apiRequest<{ ok: true; data: ResidentApplication }>("/resident/me/applications", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

export function fetchResidentApplication(id: number) {
  return apiRequest<{ ok: true; data: ResidentApplication }>(`/resident/me/applications/${id}`);
}

export function updateResidentApplication(id: number, notes?: string | null) {
  return apiRequest<{ ok: true; data: ResidentApplication }>(`/resident/me/applications/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ notes })
  });
}

export function fetchResidentRoomTypes() {
  return apiRequest<{ ok: true; data: Array<{ id: number; code: string; name: string; description?: string | null }> }>("/resident/me/room-types");
}

export function setResidentPreferredRoomType(id: number, roomTypeId: number) {
  return apiRequest<{ ok: true; data: ResidentApplication }>(`/resident/me/applications/${id}/room-type`, {
    method: "POST",
    body: JSON.stringify({ roomTypeId })
  });
}

export function withdrawResidentApplication(id: number, reason: string) {
  return apiRequest<{ ok: true; data: ResidentApplication }>(`/resident/me/applications/${id}/withdraw`, {
    method: "POST",
    body: JSON.stringify({ reason })
  });
}

export function submitResidentApplication(id: number) {
  return apiRequest<{ ok: true; data: ResidentApplication }>(`/resident/me/applications/${id}/submit`, { method: "POST" });
}

export function fetchResidentBookings() {
  return apiRequest<{ ok: true; data: ResidentBooking[] }>("/resident/me/bookings");
}

export function fetchResidentPayments() {
  return apiRequest<{ ok: true; data: ResidentPayment[] }>("/resident/me/payments");
}

export function fetchResidentPaymentSummary() {
  return apiRequest<{ ok: true; data: ResidentPaymentSummary | null }>("/resident/me/payments/summary");
}

export function createResidentPayment(input: { bookingId: number; amountMinor: number; currency: string; method: string; paidAt?: string | null; notes?: string | null }) {
  return apiRequest<{ ok: true; data: ResidentPayment }>("/resident/me/payments", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function submitResidentPayment(id: number) {
  return apiRequest<{ ok: true; data: ResidentPayment }>(`/resident/me/payments/${id}/submit`, { method: "POST" });
}

export function uploadResidentPaymentSlip(id: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<{ ok: true; data: ResidentDocument }>(`/resident/me/payments/${id}/slip`, { method: "POST", body: formData });
}

export function fetchResidentReceipts() {
  return apiRequest<{ ok: true; data: ResidentReceipt[] }>("/resident/me/receipts");
}

export function fetchResidentAllocation() {
  return apiRequest<{ ok: true; data: ResidentAllocation | null }>("/resident/me/allocation");
}

export function fetchResidentAllocations() {
  return apiRequest<{ ok: true; data: ResidentAllocation[] }>("/resident/me/allocations");
}

export function fetchResidentMaintenance() {
  return apiRequest<{ ok: true; data: ResidentMaintenanceRequest[] }>("/resident/me/maintenance");
}

export function createResidentMaintenance(input: { category: MaintenanceCategory; priority: MaintenancePriority; title: string; description?: string | null }) {
  return apiRequest<{ ok: true; data: ResidentMaintenanceRequest }>("/resident/me/maintenance", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function fetchResidentMaintenanceRequest(id: number) {
  return apiRequest<{ ok: true; data: ResidentMaintenanceRequest }>(`/resident/me/maintenance/${id}`);
}

export function fetchResidentAnnouncements() {
  return apiRequest<{ ok: true; data: ResidentAnnouncement[] }>("/resident/me/announcements");
}

export function fetchResidentAnnouncement(id: number) {
  return apiRequest<{ ok: true; data: ResidentAnnouncement }>(`/resident/me/announcements/${id}`);
}

export function fetchResidentMessages() {
  return apiRequest<{ ok: true; data: ResidentMessage[] }>("/resident/me/messages");
}

export function fetchResidentMessage(id: number) {
  return apiRequest<{ ok: true; data: ResidentMessage }>(`/resident/me/messages/${id}`);
}

export function markResidentMessageRead(id: number) {
  return apiRequest<{ ok: true; data: ResidentMessage }>(`/resident/me/messages/${id}/read`, { method: "POST" });
}

export function fetchResidentRefunds() {
  return apiRequest<{ ok: true; data: ResidentRefund[] }>("/resident/me/refunds");
}

export function fetchResidentCreditNotes() {
  return apiRequest<{ ok: true; data: ResidentCreditNote[] }>("/resident/me/credit-notes");
}
