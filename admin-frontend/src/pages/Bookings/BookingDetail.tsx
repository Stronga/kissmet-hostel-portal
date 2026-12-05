import { useState } from "react";
import { Link } from "react-router-dom";
import { formatCurrencyMinor } from "../../utils/format";
import { GuidedWorkflow } from "../../components/workflow/GuidedWorkflow";
import { BookingActions } from "./BookingActions";
import { BookingFinancialSummary } from "./BookingFinancialSummary";
import { BookingPaymentSummary } from "./BookingPaymentSummary";
import type {
  AcademicSession,
  Application,
  Booking,
  BookingAgreementFinancial,
  BookingPaymentSummary as Summary,
  BookingStatus,
  Institution,
  LeasePeriod,
  Resident,
  Room,
  RoomRate,
} from "../../types/api";
import { formatDateTime, formatStatus } from "../../utils/format";

function residentName(resident?: Resident) {
  return resident
    ? [resident.first_name, resident.middle_name, resident.last_name]
        .filter(Boolean)
        .join(" ")
    : "Resident unavailable";
}

function Section({
  title,
  rows,
  children,
}: {
  title: string;
  rows?: [string, string | number | null | undefined][];
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded border border-border p-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows ? (
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-text-secondary">{label}</dt>
              <dd className="font-medium">{value || "Not available"}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children ? <div className="mt-3">{children}</div> : null}
    </section>
  );
}

export function BookingDetail({
  booking,
  application,
  resident,
  institution,
  session,
  room,
  rate,
  leasePeriods,
  financial,
  summary,
  summaryError,
  canWrite,
  canConfirm,
  canManagePaymentPolicy,
  canManageLifecycle,
  pending,
  onAction,
  onEditPaymentPolicy,
  onRenew,
  onExtend,
}: {
  booking: Booking;
  application?: Application;
  resident?: Resident;
  institution?: Institution;
  session?: AcademicSession;
  room?: Room;
  rate?: RoomRate;
  leasePeriods?: LeasePeriod[];
  financial?: BookingAgreementFinancial | null;
  summary: Summary | null;
  summaryError: string | null;
  canWrite: boolean;
  canConfirm: boolean;
  canManagePaymentPolicy?: boolean;
  canManageLifecycle?: boolean;
  pending: boolean;
  onAction: (status: BookingStatus) => void;
  onEditPaymentPolicy?: () => void;
  onRenew?: () => void;
  onExtend?: () => void;
}) {
  const [tab, setTab] = useState("Agreement");
  const leasePeriod = booking.lease_period_id
    ? leasePeriods?.find((period) => period.id === booking.lease_period_id)
    : undefined;
  const sessionLabel =
    booking.academic_session_id == null
      ? booking.lease_kind && booking.lease_kind !== "academic_calendar"
        ? "Not applicable"
        : "Not linked"
      : (session?.name ?? "Academic session unavailable");

  const total =
    financial?.total_obligation_minor ??
    booking.total_amount_minor + Number(booking.maintenance_fee_minor ?? 0);
  const verified =
    summary?.verifiedPaidMinor ?? financial?.verified_paid_minor ?? 0;
  const pendingAmount =
    Number(summary?.pendingMinor ?? 0) + Number(summary?.submittedMinor ?? 0);
  const metrics = [
    ["Total payable", total],
    ["Verified", verified],
    ["Outstanding", Math.max(total - verified, 0)],
    ["Pending verification", pendingAmount],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{booking.booking_number}</h3>
          <p className="text-sm text-text-secondary">
            {residentName(resident)} · {sessionLabel}
          </p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
          {formatStatus(booking.status)}
        </span>
      </div>
      {summary?.paymentAttentionRequired ||
      booking.payment_attention_required ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
          Payment attention required
          {booking.payment_attention_reason
            ? `: ${booking.payment_attention_reason}`
            : ""}
        </p>
      ) : null}
      <GuidedWorkflow
        key={`${booking.id}:${booking.status}:${verified}`}
        subjectType="booking"
        subjectId={booking.id}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-[#f5f7f6] p-4">
            <p className="text-xs text-text-secondary">{label}</p>
            <p className="mt-1 break-words text-xl font-bold">
              {formatCurrencyMinor(value, booking.currency)}
            </p>
          </div>
        ))}
      </div>
      <div>
        <label
          htmlFor={`booking-progress-${booking.id}`}
          className="text-xs text-text-secondary"
        >
          Payment progress ·{" "}
          {total > 0 ? Math.min(100, Math.floor((verified / total) * 100)) : 0}%
        </label>
        <progress
          id={`booking-progress-${booking.id}`}
          max={Math.max(total, 1)}
          value={Math.min(Math.max(verified, 0), Math.max(total, 1))}
          className="mt-2 h-2 w-full accent-primary"
        />
      </div>
      <div
        role="tablist"
        aria-label="Booking details"
        className="km-review-tabs"
      >
        {["Agreement", "Payments", "Allocation", "History"].map((name) => (
          <button
            key={name}
            id={`booking-tab-${name}`}
            role="tab"
            type="button"
            aria-selected={tab === name}
            aria-controls="booking-tab-panel"
            onClick={() => setTab(name)}
            onKeyDown={(event) => {
              const names = ["Agreement", "Payments", "Allocation", "History"];
              let index = names.indexOf(tab);
              if (event.key === "ArrowRight") index = (index + 1) % 4;
              else if (event.key === "ArrowLeft") index = (index + 3) % 4;
              else if (event.key === "Home") index = 0;
              else if (event.key === "End") index = 3;
              else return;
              event.preventDefault();
              setTab(names[index]);
              document.getElementById(`booking-tab-${names[index]}`)?.focus();
            }}
            tabIndex={tab === name ? 0 : -1}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        id="booking-tab-panel"
        role="tabpanel"
        aria-labelledby={`booking-tab-${tab}`}
      >
        {tab === "Agreement" ? (
          <>
            <Section
              title="Accommodation agreement"
              rows={[
                ["Application", application?.application_number],
                ["Institution", institution?.name],
              ]}
            />
            <BookingFinancialSummary
              booking={booking}
              room={room}
              rate={rate}
              financial={financial}
              leasePeriodName={leasePeriod?.name}
              requestedLeaseKind={application?.lease_kind}
              canManagePaymentPolicy={canManagePaymentPolicy}
              onEditPaymentPolicy={onEditPaymentPolicy}
            />
          </>
        ) : null}
        {tab === "Payments" ? (
          <>
            <BookingPaymentSummary
              booking={booking}
              summary={summary}
              error={summaryError}
            />
            <Link
              to={`/payments?bookingId=${booking.id}`}
              className="mt-3 inline-block font-semibold text-primary"
            >
              View payments for this booking
            </Link>
          </>
        ) : null}
        {tab === "Allocation" ? (
          <Section
            title="Room allocation"
            rows={[
              [
                "Readiness",
                booking.status === "confirmed"
                  ? "Ready for allocation"
                  : "Booking confirmation required",
              ],
            ]}
          >
            <Link
              to={`/allocations?bookingId=${booking.id}`}
              className="font-semibold text-primary"
            >
              View allocations
            </Link>
          </Section>
        ) : null}
        {tab === "History" ? (
          <Section
            title="Agreement history"
            rows={[
              ["Created", formatDateTime(booking.created_at)],
              [
                "Previous agreement",
                booking.prior_booking_id
                  ? "Renewed from an earlier agreement"
                  : "Original agreement",
              ],
              ["Current status", formatStatus(booking.status)],
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}

export function BookingDetailFooter({
  booking,
  summary,
  canWrite,
  canConfirm,
  canManageLifecycle,
  pending,
  onAction,
  onRenew,
  onExtend,
}: {
  booking: Booking;
  summary: Summary | null;
  canWrite: boolean;
  canConfirm: boolean;
  canManageLifecycle: boolean;
  pending: boolean;
  onAction: (s: BookingStatus) => void;
  onRenew: () => void;
  onExtend: () => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <details className="relative">
        <summary className="cursor-pointer text-sm font-semibold">
          More actions
        </summary>
        <div className="absolute bottom-full left-0 z-10 mb-3 w-72 rounded-xl border border-border bg-white p-4 shadow-lg">
          <BookingActions
            booking={booking}
            summary={summary}
            canWrite={canWrite}
            canConfirm={false}
            pending={pending}
            onAction={onAction}
          />
          {canManageLifecycle &&
          ["pending", "confirmed", "completed"].includes(booking.status) ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={onRenew}
                className="km-btn km-btn--secondary"
              >
                Renew Agreement
              </button>
              {booking.ends_on ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={onExtend}
                  className="km-btn km-btn--secondary"
                >
                  Extend Agreement
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </details>
      {booking.status === "pending" &&
      canConfirm &&
      summary?.confirmationRequirementMet ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onAction("confirmed")}
          className="km-btn km-btn--primary"
        >
          Confirm booking
        </button>
      ) : (
        <Link
          to={`/payments?bookingId=${booking.id}`}
          className="km-btn km-btn--primary"
        >
          View payments
        </Link>
      )}
    </div>
  );
}
