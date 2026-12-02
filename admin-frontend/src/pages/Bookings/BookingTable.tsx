import { DataTable } from "../../components/common/DataTable";
import { StatusBadge } from "../../components/common/StatusBadge";
import type { AcademicSession, Application, Booking, Institution, Resident, Room } from "../../types/api";
import { formatCurrencyMinor, formatDateTime, formatStatus } from "../../utils/format";

function residentName(resident?: Resident) {
  return resident ? [resident.first_name, resident.middle_name, resident.last_name].filter(Boolean).join(" ") : "Resident loading";
}

function leaseLabel(kind?: string | null) {
  if (kind === "calendar_year") return "Calendar Year";
  if (kind === "short_term") return "Short-Term";
  if (kind === "academic_calendar") return "Academic Calendar";
  return null;
}

export function BookingTable({ bookings, residentsById, applicationsById, institutions, sessions, rooms, onView }: { bookings: Booking[]; residentsById: Map<number, Resident>; applicationsById: Map<number, Application>; institutions: Institution[]; sessions: AcademicSession[]; rooms: Room[]; onView: (booking: Booking) => void }) {
  return (
    <DataTable<Booking>
      rows={bookings}
      emptyMessage="No bookings match the current criteria."
      getRowId={(booking) => String(booking.id)}
      renderExpanded={(booking) => (
        <div className="km-nest">
          <h4>Agreement and payments</h4>
          <div className="km-nest__row"><strong>Maintenance fee</strong><span>{booking.maintenance_fee_minor != null ? formatCurrencyMinor(booking.maintenance_fee_minor, booking.currency) : "Not set"}</span></div>
          {(booking.nest?.payments ?? []).length ? booking.nest!.payments.map((payment) => (
            <div key={payment.id} className="km-nest__row"><strong>{payment.reference}</strong><span>{formatStatus(payment.status)} · {formatCurrencyMinor(payment.amountMinor, payment.currency)}</span></div>
          )) : <p className="text-sm text-text-secondary">No payments are linked on this list response.</p>}
        </div>
      )}
      columns={[
        { key: "number", header: "Booking Number", render: (booking) => booking.booking_number },
        { key: "resident", header: "Resident", render: (booking) => residentName(residentsById.get(booking.resident_id)) },
        { key: "application", header: "Application", render: (booking) => booking.application_id == null ? "—" : (applicationsById.get(booking.application_id)?.application_number ?? `Application #${booking.application_id}`) },
        {
          key: "term",
          header: "Approved Term",
          render: (booking) => leaseLabel(booking.lease_kind) ?? (booking.priced_room_rate_id != null ? "Legacy" : "—")
        },
        {
          key: "session",
          header: "Academic Session",
          render: (booking) => booking.academic_session_id == null
            ? (booking.lease_kind && booking.lease_kind !== "academic_calendar" ? "Not applicable" : "—")
            : (sessions.find((session) => session.id === booking.academic_session_id)?.name ?? `Session #${booking.academic_session_id}`)
        },
        { key: "room", header: "Priced Room", render: (booking) => rooms.find((room) => room.id === booking.priced_room_id)?.room_code ?? `Room #${booking.priced_room_id ?? "unknown"}` },
        { key: "amount", header: "Agreed Accommodation", render: (booking) => formatCurrencyMinor(booking.total_amount_minor, booking.currency) },
        { key: "payment", header: "Payment Status / Progress", render: (booking) => booking.payment_attention_required ? "Attention required" : "View summary" },
        { key: "status", header: "Status", render: (booking) => <StatusBadge status={booking.status} /> },
        { key: "created", header: "Created", render: (booking) => formatDateTime(booking.created_at) },
        { key: "actions", header: "Actions", render: (booking) => <button type="button" onClick={() => onView(booking)} className="text-sm font-semibold text-primary hover:underline">View</button> }
      ]}
    />
  );
}
