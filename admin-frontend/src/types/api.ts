export type RoleCode = "super_admin" | "manager" | "reception" | "accounts" | "maintenance" | "resident";

export interface AuthUser {
  id: number;
  userType: "staff" | "resident" | "system";
  displayName: string;
  email: string | null;
  role: RoleCode;
  staffId: number | null;
  residentId: number | null;
  sessionId: number;
  /** Staff must set a new password before using the portal (bootstrap / admin reset / new account). */
  mustChangePassword?: boolean;
}

export interface DashboardOverview {
  total_residents?: number;
  applicants?: number;
  active_residents?: number;
  total_rooms?: number;
  total_active_beds?: number;
  occupied_beds?: number;
  available_beds?: number;
  occupancy_percentage?: number;
  pending_applications?: number;
  under_review_applications?: number;
  approved_applications?: number;
  pending_bookings?: number;
  confirmed_bookings?: number;
  open_maintenance_requests?: number;
  urgent_maintenance_requests?: number;
  published_announcements?: number;
  active_academic_session?: string | null;
  active_staff_count?: number;
}

export interface OccupancyRoom {
  room_code: string;
  configured_capacity: number;
  active_bed_count: number;
  occupied_bed_count: number;
  gender_policy: string;
  room_status: string;
  active_rate_minor: number | null;
}

export interface OccupancyReport {
  total_usable_beds?: number;
  occupied_beds?: number;
  available_beds?: number;
  occupancy_percentage?: number;
  rooms?: OccupancyRoom[];
}

export interface FinancialReport {
  expected_booking_revenue?: number;
  verified_payments?: number;
  outstanding_booking_balances?: number;
  pending_submitted_payment_totals?: number;
  refunded_totals?: number;
  fully_paid_bookings?: number;
  partially_paid_bookings?: number;
  unpaid_bookings?: number;
  bookings_requiring_payment_attention?: number;
}

export interface ApplicationBookingReport {
  draft_applications?: number;
  submitted_applications?: number;
  under_review_applications?: number;
  approved_applications?: number;
  rejected_applications?: number;
  cancelled_applications?: number;
  pending_bookings?: number;
  confirmed_bookings?: number;
  cancelled_bookings?: number;
  expired_bookings?: number;
  completed_bookings?: number;
}

export type ApplicationStatus = "draft" | "submitted" | "under_review" | "corrections_required" | "approved" | "rejected" | "cancelled" | "withdrawn" | "archived";

export interface AcademicSession {
  id: number;
  code: string;
  name: string;
  starts_on?: string | null;
  ends_on?: string | null;
  status: string;
}

export interface Application {
  mandatory_documents_verified?: number | boolean;
  reviewer_name?: string | null;
  linked_booking_id?: number | null;
  legacy_document_review_status?: string | null;
  id: number;
  resident_id: number;
  academic_session_id: number | null;
  lease_period_id?: number | null;
  lease_kind?: "academic_calendar" | "calendar_year" | "short_term" | string | null;
  application_number: string;
  status: ApplicationStatus;
  submitted_at?: string | null;
  reviewed_by_staff_id?: number | null;
  reviewed_at?: string | null;
  decision_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface IdentityDocument {
  reviewer_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  id: number;
  resident_id: number;
  document_type: "student_card" | "ghana_card" | "profile_photo" | "application_support" | "payment_slip" | "receipt_pdf" | "other";
  status: string;
  original_filename?: string | null;
  content_type?: string | null;
  size_bytes?: number | null;
  created_at?: string;
  last_accessed_at?: string | null;
  last_accessed_by?: string | null;
}

export interface IdentityDocumentList {
  documents: IdentityDocument[];
  restrictedResidentIds: number[];
}

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "expired" | "completed" | "archived";

export interface Booking {
  id: number;
  resident_id: number;
  academic_session_id: number | null;
  application_id: number | null;
  booking_number: string;
  status: BookingStatus;
  total_amount_minor: number;
  currency: string;
  expires_at?: string | null;
  priced_room_id?: number | null;
  priced_room_rate_id?: number | null;
  lease_period_id?: number | null;
  lease_kind?: "academic_calendar" | "calendar_year" | "short_term" | string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  maintenance_fee_minor?: number | null;
  partial_payment_authorized?: number | boolean | null;
  payment_requirement_type?: "full" | "fixed" | "percentage" | string | null;
  payment_fixed_amount_minor?: number | null;
  payment_percentage_basis_points?: number | null;
  override_reason?: string | null;
  prior_booking_id?: number | null;
  payment_attention_required?: number | boolean | null;
  payment_attention_reason?: string | null;
  created_at?: string;
  updated_at?: string;
  nest?: {
    payments: Array<{ id: number; reference: string; status: string; amountMinor: number; currency: string }>;
  };
}

export interface BookingAgreementView {
  booking_id: number;
  booking_number: string | null;
  status: string;
  pricing_path: "legacy_room_rate" | "lease_rate_card" | "unknown" | string;
  agreed_accommodation_amount_minor: number;
  maintenance_fee_minor: number | null;
  currency: string;
  lease_period_id: number | null;
  lease_kind: "academic_calendar" | "calendar_year" | "short_term" | string | null;
  starts_on: string | null;
  ends_on: string | null;
  payment_requirement_type?: "full" | "fixed" | "percentage" | string | null;
  payment_fixed_amount_minor?: number | null;
  payment_percentage_basis_points?: number | null;
  partial_payment_authorized?: number | boolean | null;
  priced_room_id: number | null;
  priced_room_rate_id: number | null;
  academic_session_id: number | null;
  override_reason?: string | null;
  prior_booking_id?: number | null;
}

export interface BookingAgreementFinancial {
  agreed_accommodation_amount_minor: number;
  maintenance_fee_minor: number | null;
  total_obligation_minor: number;
  verified_paid_minor: number;
  balance_minor: number;
  currency: string;
}

export interface BookingAgreementRequestSnapshot {
  application_id: number;
  application_number: string | null;
  requested_lease_kind: "academic_calendar" | "calendar_year" | "short_term" | string | null;
  requested_lease_period_id: number | null;
  requested_academic_session_id: number | null;
}

export interface BookingAgreementResponse {
  booking: Booking;
  agreement: BookingAgreementView;
  financial: BookingAgreementFinancial;
  request: BookingAgreementRequestSnapshot | null;
}

export interface Room {
  id: number;
  room_code: string;
  room_name?: string | null;
  floor?: string | null;
  capacity: number;
  gender_policy: string;
  status: string;
  bed_count?: number;
  active_occupancy?: number;
  availability?: number;
  created_at?: string;
  updated_at?: string;
}

export interface RoomRate {
  id: number;
  room_id: number;
  academic_session_id: number;
  rate_code: string;
  amount_minor: number;
  currency: string;
  status: string;
  effective_from?: string | null;
  effective_to?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Bed {
  id: number;
  room_id: number;
  bed_code: string;
  label: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface Allocation {
  id: number;
  booking_id: number;
  resident_id: number;
  academic_session_id: number | null;
  bed_id: number;
  status: string;
  starts_on?: string | null;
  ends_on?: string | null;
  expired_at?: string | null;
  departure_confirmed_at?: string | null;
  released_at?: string | null;
  assigned_by_staff_id?: number | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AvailabilityBed {
  room_id: number;
  room_code: string;
  room_name?: string | null;
  capacity: number;
  gender_policy: string;
  bed_id: number;
  bed_code: string;
  label: string;
  amount_minor: number;
  currency: string;
}

export interface BookingPaymentSummary {
  pendingMinor?: number;
  submittedMinor?: number;
  bookingId: number;
  bookingTotalMinor: number;
  maintenanceFeeMinor?: number | null;
  agreementObligationMinor?: number;
  verifiedPaidMinor: number;
  balanceMinor: number;
  requiredConfirmationAmountMinor: number;
  remainingToConfirmationMinor: number;
  confirmationRequirementMet: boolean;
  bookingStatus: BookingStatus;
  paymentAttentionRequired: boolean;
  partialPaymentAuthorized?: boolean;
  paymentRequirementType?: string | null;
  paymentFixedAmountMinor?: number | null;
  paymentPercentageBasisPoints?: number | null;
}

export type PaymentStatus = "pending" | "submitted" | "verified" | "rejected" | "refunded" | "cancelled" | "archived";
export type PaymentMethod = "cash" | "bank_transfer" | "mobile_money" | "card" | "other";

export interface Payment {
  id: number;
  booking_id: number | null;
  resident_id: number;
  payment_reference: string;
  status: PaymentStatus;
  amount_minor: number;
  currency: string;
  method: PaymentMethod;
  paid_at?: string | null;
  submitted_at?: string | null;
  verified_by_staff_id?: number | null;
  verified_at?: string | null;
  notes?: string | null;
  refunded_amount_minor?: number;
  refund_status?: PaymentRefundStatus;
  created_at?: string;
  updated_at?: string;
  nest?: {
    receipts: Array<{ id: number; number: string; status: string }>;
    refunds: Array<{ id: number; number: string; status: string; amountMinor: number; currency: string }>;
  };
}

export type PaymentRefundStatus = "none" | "partially_refunded" | "fully_refunded";
export type RefundStatus = "requested" | "approved" | "rejected" | "cancelled" | "paid";
export type RefundPayoutMethod = "cash" | "bank_transfer" | "mobile_money" | "card" | "other";

export interface Refund {
  id: number;
  refund_number: string;
  payment_id: number;
  booking_id: number | null;
  amount_minor: number;
  currency: string;
  status: RefundStatus;
  reason?: string;
  decision_note?: string | null;
  requested_by_staff_id: number;
  requested_at: string;
  approved_by_staff_id?: number | null;
  approved_at?: string | null;
  paid_at?: string | null;
  payout_method?: RefundPayoutMethod | null;
  payout_reference?: string | null;
  payment_reference?: string;
  booking_number?: string | null;
  resident_code?: string;
  credit_note_number?: string | null;
  payment_status?: PaymentStatus;
  payment_refund_status?: PaymentRefundStatus;
}

export interface CreditNote {
  id: number;
  credit_note_number: string;
  refund_id: number;
  payment_id: number;
  amount_minor: number;
  currency: string;
  status: "issued" | "voided";
  issued_at: string;
  refund_number?: string;
  payment_reference?: string;
  booking_number?: string | null;
  resident_code?: string;
  receipt_number?: string | null;
}

export interface RefundReport {
  byStatus: Array<{ status: RefundStatus; count: number; amount_minor: number }>;
  paid: { paid_count: number; paid_amount_minor: number; partial_paid_amount_minor: number };
  byPayoutMethod: Array<{ payout_method: RefundPayoutMethod; count: number; amount_minor: number }>;
  net: { gross_verified_minor?: number; refunded_minor?: number; net_verified_minor?: number; credit_notes_issued?: number };
  refunds: Refund[];
}

export type ReceiptStatus = "issued" | "voided" | "archived";

export interface Receipt {
  id: number;
  payment_id: number;
  receipt_number: string;
  status: ReceiptStatus;
  issued_at: string;
  issued_by_staff_id?: number | null;
  voided_at?: string | null;
  void_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ReceiptDetailData extends Receipt {
  payment_reference: string;
  amount_minor: number;
  method: PaymentMethod;
  paid_at?: string | null;
  verified_at?: string | null;
  booking_number?: string | null;
  total_amount_minor?: number | null;
  resident_code: string;
  resident_name: string;
  student_id?: string | null;
  institution_name?: string | null;
  issuing_staff_name?: string | null;
}

export interface MaintenanceReport {
  open?: number;
  assigned?: number;
  in_progress?: number;
  resolved?: number;
  closed?: number;
  cancelled?: number;
  urgent?: number;
}

export interface ResidentReportRow {
  id: number;
  resident_code: string;
  first_name: string;
  last_name: string;
  student_id?: string | null;
  institution_name?: string | null;
  status: Resident["status"];
  room_code?: string | null;
  bed_label?: string | null;
  assigned_date?: string | null;
}

export interface ReportsResidents {
  statusCounts: Array<{ status: string; count: number }>;
  residents: ResidentReportRow[];
}

export interface ReportBookingRow {
  id: number;
  booking_number: string;
  status: BookingStatus;
  total_amount_minor: number;
  currency: string;
  payment_attention_required?: number | boolean | null;
  academic_session_name?: string | null;
  resident_code: string;
  first_name: string;
  last_name: string;
  priced_room_code?: string | null;
  verified_amount_minor: number;
  outstanding_amount_minor: number;
}

export interface ReportsApplicationsBookings {
  summary: ApplicationBookingReport;
  bookings: ReportBookingRow[];
}

export interface OutstandingReport {
  totalOutstandingMinor: number;
  balances: ReportBookingRow[];
}

export interface ReportsFinance {
  summary: FinancialReport;
  paymentMethods: Array<{ method: PaymentMethod; count: number; verified_amount_minor: number }>;
  outstanding: OutstandingReport;
}

export interface ReportsMaintenance {
  summary: MaintenanceReport;
  byCategory: Array<{ category: MaintenanceCategory; count: number }>;
  byPriority: Array<{ priority: MaintenancePriority; count: number }>;
}

export interface ReportsOverview {
  scope: { academicSession: "selected_session" | "all_sessions" };
  overview: DashboardOverview;
  occupancy: OccupancyReport;
  applicationsBookings: ApplicationBookingReport;
  maintenance: MaintenanceReport;
}

export type MaintenanceStatus = "open" | "assigned" | "in_progress" | "resolved" | "closed" | "cancelled" | "archived";
export type MaintenancePriority = "low" | "normal" | "high" | "urgent";
export type MaintenanceCategory = "plumbing" | "electrical" | "furniture" | "cleaning" | "security" | "other";

export interface MaintenanceRequest {
  id: number;
  request_number: string;
  resident_id?: number | null;
  room_id?: number | null;
  bed_id?: number | null;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  title: string;
  description?: string | null;
  assigned_to_staff_id?: number | null;
  opened_at?: string | null;
  assigned_at?: string | null;
  started_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type AnnouncementStatus = "draft" | "published" | "expired" | "archived";
export type AnnouncementSeverity = "normal" | "important" | "high_alert";
export type AnnouncementAudience = "all" | "applicants" | "approved_applicants" | "residents" | "staff";
export type AnnouncementChannel = "resident_portal" | "staff_portal" | "public_website" | "sms" | "email";

export interface Announcement {
  id: number;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  severity: AnnouncementSeverity;
  status: AnnouncementStatus;
  channels: AnnouncementChannel[];
  starts_at?: string | null;
  published_at?: string | null;
  expires_at?: string | null;
  created_by_staff_id?: number | null;
  published_by_staff_id?: number | null;
  recipient_counts?: { sms: number; email: number };
  delivery_summary?: Array<{ channel: string; status: string; count: number }>;
  created_at?: string;
  updated_at?: string;
}

export interface AnnouncementReport {
  published?: number;
  drafts?: number;
  high_alerts?: number;
  expiring_soon?: number;
}

export type MessageStatus = "draft" | "queued" | "sent" | "partially_failed" | "failed" | "archived";
export type MessageTargetType = "individual_resident" | "selected_residents" | "room" | "selected_rooms" | "group" | "all_residents" | "staff";
export type MessageChannel = "portal" | "sms" | "email";

export interface MessagePreview {
  targetType: MessageTargetType;
  targetLabel: string;
  totalRecipients: number;
  smsEligible: number;
  emailEligible: number;
  portalEligible: number;
}

export interface MessageRecipientSnapshot {
  id: number;
  recipient_kind: "resident" | "staff";
  display_name: string;
  resident_code?: string | null;
  student_id?: string | null;
  institution_name?: string | null;
  staff_code?: string | null;
  room_code?: string | null;
  sms_eligible: number;
  email_eligible: number;
  portal_eligible: number;
}

export interface Message {
  id: number;
  subject: string;
  body: string;
  target_type: MessageTargetType;
  target_label?: string | null;
  status: MessageStatus;
  channels: MessageChannel[];
  recipient_count?: number;
  sent_by_name?: string | null;
  sent_at?: string | null;
  created_at?: string;
  delivery_summary?: Array<{ channel: string; status: string; count: number }>;
  recipients?: MessageRecipientSnapshot[];
}

export interface Staff {
  id: number;
  user_id: number;
  role_id: number;
  staff_code: string;
  job_title?: string | null;
  status: string;
  staff_status?: string;
  display_name?: string;
  username?: string | null;
  email?: string | null;
  phone?: string | null;
  user_status?: string;
  user_created_at?: string;
  role_code?: Exclude<RoleCode, "resident">;
  role_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateStaffInput {
  email: string;
  username: string;
  phone?: string | null;
  displayName: string;
  roleId: number;
  staffCode: string;
  jobTitle?: string | null;
  password?: string;
}

export interface CreateStaffResult {
  staff: Staff;
  initialPassword: string;
}

export interface ResetStaffPasswordResult {
  staff: Staff;
  temporaryPassword: string;
}

export interface Pagination {
  limit: number;
  offset: number;
  total?: number;
}

export interface ListEnvelope<T> {
  ok: true;
  data: T[];
  pagination: Pagination;
  counts?: Record<string, number>;
}

export interface DataEnvelope<T> {
  ok: true;
  data: T;
}

export interface AuditLog {
  id: number;
  actor_user_id?: number | null;
  actor_staff_id?: number | null;
  actor_display_name?: string | null;
  actor_staff_code?: string | null;
  actor_role_code?: Exclude<RoleCode, "resident"> | null;
  actor_role_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  metadata_json?: string | null;
  metadata?: unknown;
  ip_hash?: string | null;
  user_agent?: string | null;
  created_at: string;
}

export interface SystemSettingsGeneral {
  id: number;
  organization_name: string;
  admin_portal_title: string;
  resident_portal_title: string;
  support_email?: string | null;
  support_phone?: string | null;
  address_text?: string | null;
  default_currency: string;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentConfirmationSetting {
  id: number;
  requirement_type: "full" | "fixed" | "percentage";
  fixed_amount_minor?: number | null;
  percentage_basis_points?: number | null;
  currency: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface SettingsOverview {
  general: SystemSettingsGeneral;
  academic: { activeSession?: AcademicSession | null };
  paymentConfirmation: PaymentConfirmationSetting | null;
  applicationAvailability?: { status: "open" | "closed" | "upcoming" | string; note?: string | null; opensOn?: string | null; canStart?: boolean };
  allocationNoticeDays?: number;
  communications: { smsProvider: string; emailProvider: string; secretsManagedIn: string };
  system: { runtime: string; framework: string; database: string; documentStorage: string; authentication: string; auditLogging: string };
}

export interface Institution {
  id: number;
  code: string;
  name: string;
  status: string;
}

export type LeaseKind = "academic_calendar" | "calendar_year" | "short_term";
export type LeasePeriodStatus = "draft" | "active" | "closed" | "archived";
export type RateCardStatus = "draft" | "active" | "inactive" | "archived";
export type RateCardOccupancyCapacity = 1 | 2 | 4;

/** Kissmet accommodation contract period (distinct from Academic Session). */
export interface LeasePeriod {
  id: number;
  kind: LeaseKind;
  code: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: LeasePeriodStatus | string;
  academic_session_id: number | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  archived_at?: string | null;
}

/** Default/list accommodation price for a lease period + occupancy band. */
export interface RoomType {
  id: number;
  code: string;
  name: string;
  description: string | null;
  status: "active" | "inactive" | "archived" | string;
  created_at?: string;
  updated_at?: string;
}

export interface RateCard {
  id: number;
  lease_period_id: number;
  occupancy_capacity: RateCardOccupancyCapacity | number;
  rate_code: string;
  amount_minor: number;
  currency: string;
  package_months: number | null;
  status: RateCardStatus | string;
  effective_from: string | null;
  effective_to: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  archived_at?: string | null;
}

export type ResidentKind = "student" | "non_student";
export type ResidentIdentifierType = "student_id" | "ghana_card_number";

export interface Resident {
  id: number;
  user_id: number;
  institution_id: number | null;
  resident_code: string;
  student_id: string | null;
  /** Internal derived classification; UI uses Institution/Other, not Student/Non-Student. */
  resident_kind?: ResidentKind | string | null;
  /** Never the raw number — API returns masked form only. */
  ghana_card_number_masked?: string | null;
  has_ghana_card_number?: boolean;
  identifier_type?: ResidentIdentifierType | string | null;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  address?: string | null;
  status: "prospect" | "applicant" | "resident" | "past_resident" | "suspended" | "archived";
  phone_verified_at?: string | null;
  created_at?: string;
  updated_at?: string;
  nest?: { placement: string | null; verifiedPayments: number; awaitingMinor: number };
}

export type ResidentGenderValue = "female" | "male" | "other" | "not_specified";
export type GenderCorrectionReason = "data_entry_error" | "resident_request" | "identity_document_verified" | "other";

/** A placement that breaks the single-gender rule (ids and room codes only; no resident PII). */
export interface GenderPlacementConflict {
  kind: "allocation" | "booking";
  allocationId: number | null;
  bookingId: number;
  bookingNumber: string | null;
  bookingStatus: string | null;
  residentId: number;
  roomId: number;
  roomCode: string;
  roomGenderPolicy: string;
  code: string;
}

export interface GenderCorrectionInput {
  gender: ResidentGenderValue;
  reasonCode: GenderCorrectionReason;
  acknowledgeConflicts?: boolean;
}

export type GenderCorrectionResult =
  | { applied: true; requiresAcknowledgement: false; resident: Resident; conflicts: GenderPlacementConflict[] }
  | { applied: false; requiresAcknowledgement: true; conflicts: GenderPlacementConflict[] };

export interface CreateResidentInput {
  email?: string | null;
  phone?: string | null;
  displayName: string;
  /** Derived by backend from institutionId; optional for callers. */
  residentKind?: ResidentKind;
  institutionId?: number | null;
  studentId?: string | null;
  ghanaCardNumber?: string | null;
  firstName: string;
  lastName: string;
  gender?: string | null;
  status?: string;
}


export type InternetStatus = "active" | "suspended" | "disabled";
export type InternetSyncStatus = "pending" | "synced" | "failed";

export interface InternetAccount {
  id: number;
  resident_id: number;
  router_username: string;
  router_profile: string;
  status: InternetStatus;
  sync_status: InternetSyncStatus;
  last_synced_at?: string | null;
  last_sync_error?: string | null;
  created_at: string;
  updated_at: string;
  created_by_staff_id?: number | null;
  updated_by_staff_id?: number | null;
  resident_code?: string;
  first_name?: string;
  last_name?: string;
  room_code?: string | null;
  bed_code?: string | null;
  has_active_allocation?: number | boolean;
  password?: string;
  provision_error?: string;
}

export interface InternetSummary {
  total: number;
  active: number;
  suspended: number;
  sync_failed: number;
  pending: number;
}

export interface EligibleResident {
  id: number;
  resident_code: string;
  first_name: string;
  last_name: string;
  room_code: string | null;
  bed_code: string | null;
  internet_account_id: number | null;
  internet_status: InternetStatus | null;
  internet_sync_status: InternetSyncStatus | null;
  already_provisioned: number | boolean;
}

export interface InternetSession {
  id: string;
  user: string;
  address?: string;
  macAddress?: string;
  uptime?: string;
}

export interface ConnectorHealth {
  ok: boolean;
  configured: boolean;
  message?: string;
  board?: string;
  version?: string;
}

export type ConnectorPresence = "online" | "stale" | "offline";

export interface ConnectorStatusEntry {
  connectorId: string;
  lastSeenAt: string;
  ageSeconds: number;
  stale: boolean;
  version: string | null;
  hostname: string | null;
  connectorStatus: string;
  routerosStatus: string;
  uptimeSeconds: number | null;
  heartbeatCount: number;
  firstSeenAt: string;
}

export interface ConnectorStatus {
  configured: boolean;
  staleAfterSeconds: number;
  connectors: ConnectorStatusEntry[];
}
