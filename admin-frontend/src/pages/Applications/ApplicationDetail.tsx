import { GuidedWorkflow } from "../../components/workflow/GuidedWorkflow";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ApplicationReviewActions } from "./ApplicationReviewActions";
import { DocumentReviewSection } from "./DocumentReviewSection";
import type { AcademicSession, Application, ApplicationStatus, IdentityDocument, Institution, LeasePeriod, Resident } from "../../types/api";
import { formatDateTime, formatStatus } from "../../utils/format";

function residentName(resident?: Resident) {
  if (!resident) return "Resident record unavailable";
  return [resident.first_name, resident.middle_name, resident.last_name].filter(Boolean).join(" ") || `Resident #${resident.id}`;
}

function initials(resident?: Resident) {
  const letters = [resident?.first_name, resident?.last_name].filter(Boolean).map((part) => part!.slice(0, 1).toUpperCase());
  return letters.join("") || "—";
}

function requestedTermLabel(kind?: string | null) {
  if (kind === "calendar_year") return "Calendar Year";
  if (kind === "short_term") return "Short-Term";
  if (kind === "academic_calendar") return "Academic Calendar";
  return "Academic Calendar";
}

function isOther(resident?: Resident) {
  return !resident ? false : resident.institution_id == null || resident.resident_kind === "non_student";
}

function Field({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || "Not available"}</dd>
    </div>
  );
}

export function ApplicationDetail({
  application,
  resident,
  institution,
  session,
  leasePeriods,
  documents,
  hasRestrictedDocuments,
  canManage,
  canCreateAgreement,
  pending,
  onDocumentsChanged,
  onAction
}: {
  application: Application;
  resident?: Resident;
  institution?: Institution;
  session?: AcademicSession;
  leasePeriods: LeasePeriod[];
  documents: IdentityDocument[];
  hasRestrictedDocuments?: boolean;
  canManage: boolean;
  canCreateAgreement: boolean;
  pending: boolean;
  onDocumentsChanged?: () => void;
  onAction: (status: ApplicationStatus) => void;
  onCreateAgreement: () => void;
}) {
  const other = isOther(resident);
  const requestedPeriod = application.lease_period_id
    ? leasePeriods.find((period) => period.id === application.lease_period_id)
    : undefined;
  const name = residentName(resident);
  return (
    <div className="km-detail">
      <GuidedWorkflow key={`${application.id}:${application.status}:${application.linked_booking_id??0}:${documents.map(d=>`${d.id}-${d.status}`).join(",")}`} subjectType="application" subjectId={application.id} />
      {application.legacy_document_review_status==="needs_review"?<p className="rounded-lg bg-amber-50 p-3 text-sm">Previously approved application. Its approval remains valid; management must complete the legacy document review.</p>:null}
      <div className="km-detail__identity">
        <div className="km-detail__avatar" aria-hidden="true">{initials(resident)}</div>
        <div>
          <h3>{name}</h3>
          <p>{resident?.resident_code ?? "Resident code unavailable"} · {other ? "Other" : (institution?.name ?? "Institution not set")}</p>
        </div>
        <StatusBadge status={application.status} />
      </div>
      <dl className="km-detail__meta">
        <Field label="Applicant status" value={resident?.status ? formatStatus(resident.status) : "Not available"} />
        <Field label="Submitted" value={application.submitted_at ? formatDateTime(application.submitted_at) : "Not submitted"} />
        <Field label="Last updated" value={formatDateTime(application.updated_at)} />
      </dl>
      <div className="km-detail__grid">
        <section className="km-detail__card">
          <h3>Applicant information</h3>
          <dl>
            <Field label="Full name" value={name} />
            <Field label="Institution" value={other ? "Other" : (institution?.name ?? "Not set")} />
            <Field label="Identification type" value={other ? "Ghana Card Number" : "Student ID / School Number"} />
            <Field label="Identification number" value={other ? (resident?.ghana_card_number_masked ?? "••••") : (resident?.student_id ?? "Not set")} />
          </dl>
        </section>
        <section className="km-detail__card">
          <h3>Accommodation request</h3>
          <dl>
            <Field label="Requested term" value={requestedTermLabel(application.lease_kind)} />
            <Field label="Requested lease period" value={requestedPeriod?.name ?? (application.lease_period_id ? "Period unavailable" : "Not linked")} />
            <Field label="Academic session" value={application.academic_session_id == null ? "Not applicable for this request" : (session?.name ?? "Session unavailable")} />
          </dl>
          <p className="km-detail__note">REQUEST (applicant intent — not the final agreement)</p>
          <p className="km-detail__note">Applicant preference only. Final lease terms are determined by management.</p>
        </section>
      </div>
      <section className="km-detail__card">
        <h3>Supporting documents <span className="km-page-head__description">{documents.length ? `${documents.length} on file` : "None on file"}</span></h3>
        <DocumentReviewSection documents={documents} hasRestrictedDocuments={hasRestrictedDocuments} onChanged={onDocumentsChanged} />
      </section>
      <div className="km-detail__grid">
        <section className="km-detail__card">
          <h3>Application review</h3>
          <dl>
            <Field label="Reviewed by" value={application.reviewer_name ?? (application.reviewed_by_staff_id ? "Staff review recorded" : "Not reviewed")} />
            <Field label="Reviewed on" value={application.reviewed_at ? formatDateTime(application.reviewed_at) : "Not reviewed"} />
          </dl>
          <p className="km-detail__note">Decision notes: {application.decision_notes || "None recorded"}</p>
          <div className="mt-3">
            <ApplicationReviewActions application={application} canManage={canManage} pending={pending} canApprove={Number(application.mandatory_documents_verified)===1} omit={["archived"]} onAction={onAction} />
          </div>
        </section>
        <section className="km-detail__card">
          <h3>Lease agreement</h3>
          <p className="km-detail__note">
            {application.linked_booking_id ? "Agreement ready. Review the linked booking for payment and allocation progress." : application.status === "approved" ? "Prepare the accommodation agreement. Room and bed assignment follows booking confirmation." : "Approve the application before creating an agreement."}
          </p>
          {application.status === "approved" && !canCreateAgreement ? (
            <p className="mt-2 text-xs text-text-secondary">Only Super Admin / Manager can create agreements.</p>
          ) : null}
        </section>
      </div>
      <p className="text-xs text-text-secondary">Created <span>{formatDateTime(application.created_at)}</span></p>
    </div>
  );
}
