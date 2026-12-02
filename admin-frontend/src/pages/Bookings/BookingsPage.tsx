import { Plus, Search } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { bookingPaymentSummary, createBooking, extendBooking, getBooking, getBookingAgreement, listAvailability, listBookings, listRoomRates, listRooms, renewBooking, setBookingPaymentPolicy, updateBookingStatus } from "../../api/bookings";
import { listLeasePeriods } from "../../api/setup";
import { getApplication, getResident, listAcademicSessions, listApplications } from "../../api/applications";
import { listInstitutions } from "../../api/residents";
import { useAuth } from "../../auth/AuthContext";
import { hasPermission } from "../../auth/permissions";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { StatCard } from "../../components/common/StatCard";
import { PageHeader } from "../../components/layout/PageHeader";
import type { AcademicSession, Application, AvailabilityBed, Booking, BookingAgreementFinancial, BookingPaymentSummary as Summary, BookingStatus, Institution, LeasePeriod, Resident, Room, RoomRate } from "../../types/api";
import { formatStatus } from "../../utils/format";
import { BookingDetail, BookingDetailFooter } from "./BookingDetail";
import { BookingTable } from "./BookingTable";
import { CreateBookingDialog } from "./CreateBookingDialog";
import { PaymentPolicyDialog } from "./PaymentPolicyDialog";
import { RenewAgreementDialog } from "./RenewAgreementDialog";
import { ExtendAgreementDialog } from "./ExtendAgreementDialog";

const pageSize = 25;
const statuses: Array<BookingStatus | "all"> = ["all", "pending", "confirmed", "cancelled", "expired", "completed", "archived"];

export function BookingsPage() {
  const { user } = useAuth();
  const canWrite = hasPermission(user?.role, "booking:write");
  const canConfirm = hasPermission(user?.role, "booking:confirm");
  const canManagePaymentPolicy = hasPermission(user?.role, "admin:write");
  const canManageLifecycle = hasPermission(user?.role, "admin:write");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [applicationsById, setApplicationsById] = useState<Map<number, Application>>(new Map());
  const [residentsById, setResidentsById] = useState<Map<number, Resident>>(new Map());
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [rates, setRates] = useState<RoomRate[]>([]);
  const [approvedApplications, setApprovedApplications] = useState<Application[]>([]);
  const [availability, setAvailability] = useState<AvailabilityBed[]>([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [submittedSearch, setSubmittedSearch] = useState(searchParams.get("search") ?? "");
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "all">((searchParams.get("status") ?? "all") as BookingStatus | "all");
  const [queue] = useState(searchParams.get("queue") ?? "");
  const [sessionFilter, setSessionFilter] = useState(searchParams.get("academicSessionId") ?? "all");
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [financial, setFinancial] = useState<BookingAgreementFinancial | null>(null);
  const [leasePeriods, setLeasePeriods] = useState<LeasePeriod[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [decisionStatus, setDecisionStatus] = useState<BookingStatus | null>(null);
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendError, setExtendError] = useState<string | null>(null);


  async function load(nextOffset = offset, nextSearch = submittedSearch) {
    setLoading(true);
    setError(null);
    try {
      const [{ bookings: rows, counts: nextCounts }, institutionRows, sessionRows, roomRows, rateRows, appRows, leasePeriodRows] = await Promise.all([
        listBookings({ limit: pageSize, offset: nextOffset, search: nextSearch || undefined, status: statusFilter, queue: queue || undefined, academicSessionId: sessionFilter }),
        listInstitutions(),
        listAcademicSessions(),
        listRooms(),
        listRoomRates(),
        listApplications({ limit: 100, offset: 0 }),
        listLeasePeriods()
      ]);
      const applicationIds = Array.from(new Set(rows.map((booking) => booking.application_id).filter((id): id is number => id != null)));
      const listedApps = new Map(appRows.applications.map((application) => [application.id, application]));
      const applicationEntries = await Promise.all(applicationIds.map(async (id) => [id, listedApps.get(id) ?? await getApplication(id)] as const));
      const allApps = [...appRows.applications, ...applicationEntries.map(([, app]) => app)];
      const residentIds = Array.from(new Set([...rows.map((booking) => booking.resident_id), ...allApps.map((application) => application.resident_id)]));
      const residentEntries = await Promise.all(residentIds.map(async (id) => [id, await getResident(id)] as const));
      setBookings(rows);
      setCounts(nextCounts ?? null);
      setApplicationsById(new Map(applicationEntries));
      setApprovedApplications(appRows.applications.filter((application) => application.status === "approved"));
      setResidentsById(new Map(residentEntries));
      setInstitutions(institutionRows);
      setSessions(sessionRows);
      setRooms(roomRows);
      setRates(rateRows);
      setLeasePeriods(leasePeriodRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load bookings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(0, submittedSearch); }, [statusFilter, sessionFilter]);

  useEffect(() => {
    const recordId = Number(searchParams.get("record") ?? 0);
    if (!Number.isInteger(recordId) || recordId <= 0) return;
    let alive = true;
    getBooking(recordId).then((booking) => { if (alive) void openDetail(booking); }).catch(() => { if (alive) setRecordError("This record is no longer available."); });
    return () => { alive = false; };
  }, [searchParams]);

  async function submitSearch(event: FormEvent) {
    event.preventDefault();
    setOffset(0);
    setSubmittedSearch(search.trim());
    await load(0, search.trim());
  }

  async function openDetail(booking: Booking) {
    setSelected(booking);
    setSummary(null);
    setSummaryError(null);
    setFinancial(null);
    try {
      const [detail, payment, agreement] = await Promise.all([
        getBooking(booking.id),
        bookingPaymentSummary(booking.id).catch((err) => {
          setSummaryError(err instanceof Error ? err.message : "Unable to load payment summary.");
          return null;
        }),
        getBookingAgreement(booking.id).catch(() => null)
      ]);
      setSelected(agreement?.booking ?? detail);
      setSummary(payment);
      setFinancial(agreement?.financial ?? null);
      if (agreement?.booking?.application_id != null && agreement.request) {
        setApplicationsById((current) => {
          const next = new Map(current);
          const existing = next.get(agreement.booking.application_id!);
          if (existing) {
            next.set(existing.id, {
              ...existing,
              lease_kind: agreement.request?.requested_lease_kind ?? existing.lease_kind,
              lease_period_id: agreement.request?.requested_lease_period_id ?? existing.lease_period_id
            });
          }
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load booking.");
    }
  }

  async function loadAvailabilityFor(application: Application | null) {
    setAvailability([]);
    if (!application) return;
    if (application.academic_session_id == null) {
      setCreateError("Legacy availability lookup requires an academic session. Calendar Year / Short-Term applications use the rate-card booking path.");
      return;
    }
    setLoadingAvailability(true);
    try {
      setAvailability(await listAvailability(application.academic_session_id, application.resident_id));
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to load availability.");
    } finally {
      setLoadingAvailability(false);
    }
  }

  async function submitCreate(applicationId: number, roomId: number) {
    setSaving(true);
    setCreateError(null);
    try {
      const booking = await createBooking({ applicationId, roomId });
      setCreateOpen(false);
      await load(0, submittedSearch);
      await openDetail(booking);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to create booking.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmTransition() {
    if (!selected || !decisionStatus) return;
    setSaving(true);
    setTransitionError(null);
    try {
      const updated = await updateBookingStatus(selected.id, decisionStatus);
      setSelected(updated);
      setBookings((current) => current.map((booking) => booking.id === updated.id ? updated : booking));
      const payment = await bookingPaymentSummary(updated.id).catch(() => null);
      setSummary(payment);
      setDecisionStatus(null);
    } catch (err) {
      setTransitionError(err instanceof Error ? err.message : "Unable to update booking.");
    } finally {
      setSaving(false);
    }
  }

  const selectedApplication = selected?.application_id != null ? applicationsById.get(selected.application_id) : undefined;
  const selectedResident = selected ? residentsById.get(selected.resident_id) : undefined;
  const selectedInstitution = selectedResident?.institution_id ? institutions.find((item) => item.id === selectedResident.institution_id) : undefined;
  const selectedSession = selected ? sessions.find((item) => item.id === selected.academic_session_id) : undefined;
  const selectedRoom = selected ? rooms.find((item) => item.id === selected.priced_room_id) : undefined;
  const selectedRate = selected ? rates.find((item) => item.id === selected.priced_room_rate_id) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Bookings" eyebrow="Admin" description="Manage booking, payment-confirmation and placement readiness." />
        {canWrite ? <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90"><Plus className="h-4 w-4" /> Create Booking</button> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-4"><StatCard label="Pending" value={counts?.pending ?? "—"} /><StatCard label="Confirmed" value={counts?.confirmed ?? "—"} tone="success" /><StatCard label="Completed" value={counts?.completed ?? "—"} /><StatCard label="Awaiting allocation" value={counts?.awaitingAllocation ?? "—"} tone="warning" /></div>
      <section className="rounded-token border border-border bg-surface p-4">
        <form onSubmit={(event) => void submitSearch(event)} className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <div className="flex-1"><label htmlFor="booking-search" className="block text-sm font-medium">Search bookings</label><div className="mt-1 flex rounded-md border border-border bg-white"><Search className="ml-3 mt-2.5 h-4 w-4 text-text-secondary" /><input id="booking-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Booking number or status" className="min-w-0 flex-1 rounded-md px-3 py-2 text-sm outline-none" /></div></div>
          <div><label htmlFor="booking-status" className="block text-sm font-medium">Status</label><select id="booking-status" value={statusFilter} onChange={(event) => { const next = event.target.value as BookingStatus | "all"; setStatusFilter(next); const copy = new URLSearchParams(searchParams); if (next === "all") copy.delete("status"); else copy.set("status", next); setSearchParams(copy); }} className="mt-1 rounded-md border border-border bg-white px-3 py-2 text-sm">{statuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : formatStatus(status)}</option>)}</select></div>
          <div><label htmlFor="booking-session" className="block text-sm font-medium">Academic session</label><select id="booking-session" value={sessionFilter} onChange={(event) => { setSessionFilter(event.target.value); const copy = new URLSearchParams(searchParams); if (event.target.value === "all") copy.delete("academicSessionId"); else copy.set("academicSessionId", event.target.value); setSearchParams(copy); }} className="mt-1 rounded-md border border-border bg-white px-3 py-2 text-sm"><option value="all">All sessions</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}</select></div>
          <button type="submit" className="rounded-md border border-border bg-muted px-4 py-2 text-sm font-semibold">Search</button>
        </form>
        <p className="mt-2 text-xs text-text-secondary">Status, queue, and session filters run on the server across the full authorized set.{queue ? ` Queue: ${queue.replaceAll("_", " ")}.` : ""}</p>
      </section>
      {error ? <ErrorState message={error} /> : null}
      {recordError ? <ErrorState title="Record unavailable" message={recordError} /> : null}
      {loading ? <LoadingState label="Loading bookings..." /> : bookings.length ? <BookingTable bookings={bookings} residentsById={residentsById} applicationsById={applicationsById} institutions={institutions} sessions={sessions} rooms={rooms} onView={(booking) => void openDetail(booking)} /> : <EmptyState title={submittedSearch || statusFilter !== "all" || sessionFilter !== "all" || queue ? "No matching bookings" : "No bookings"} message="Bookings will appear after approved applications are converted into bookings." />}
      <div className="flex items-center justify-between"><button type="button" disabled={offset === 0 || loading} onClick={() => { const next = Math.max(0, offset - pageSize); setOffset(next); void load(next, submittedSearch); }} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Previous</button><p className="text-sm text-text-secondary">Showing {offset + 1}-{offset + bookings.length}</p><button type="button" disabled={bookings.length < pageSize || loading} onClick={() => { const next = offset + pageSize; setOffset(next); void load(next, submittedSearch); }} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Next</button></div>
      <ConfirmDialog size="wide" showCloseButton open={Boolean(selected)&&!policyOpen&&!renewOpen&&!extendOpen&&!decisionStatus} title="Booking Details" footer={selected?<BookingDetailFooter booking={selected} summary={summary} canWrite={canWrite} canConfirm={canConfirm} canManageLifecycle={canManageLifecycle} pending={saving} onAction={setDecisionStatus} onRenew={()=>{setRenewError(null);setRenewOpen(true);}} onExtend={()=>{setExtendError(null);setExtendOpen(true);}}/>:undefined} onClose={() => { setSelected(null); setDecisionStatus(null); setTransitionError(null); }}>{selected ? <BookingDetail booking={selected} application={selectedApplication} resident={selectedResident} institution={selectedInstitution} session={selectedSession} room={selectedRoom} rate={selectedRate} leasePeriods={leasePeriods} financial={financial} summary={summary} summaryError={summaryError} canWrite={canWrite} canConfirm={canConfirm} canManagePaymentPolicy={canManagePaymentPolicy} canManageLifecycle={canManageLifecycle} pending={saving} onAction={setDecisionStatus} onEditPaymentPolicy={() => { setPolicyError(null); setPolicyOpen(true); }} onRenew={() => { setRenewError(null); setRenewOpen(true); }} onExtend={() => { setExtendError(null); setExtendOpen(true); }} /> : null}</ConfirmDialog>
      <ConfirmDialog open={Boolean(decisionStatus)} title={decisionStatus === "confirmed" ? "Confirm this booking?" : `${formatStatus(decisionStatus)} booking`} description={decisionStatus === "confirmed" ? "Payment requirements must be satisfied. Confirming the booking does not allocate a bed automatically." : undefined} onClose={() => { if (!saving) setDecisionStatus(null); }}>
        {transitionError ? <p role="alert" className="mb-3 text-sm font-medium text-danger">{transitionError}</p> : null}
        <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setDecisionStatus(null)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">Cancel</button><button type="button" disabled={saving} onClick={() => void confirmTransition()} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm</button></div>
      </ConfirmDialog>
      <CreateBookingDialog open={createOpen} applications={approvedApplications} residentsById={residentsById} institutions={institutions} sessions={sessions} availability={availability} loadingAvailability={loadingAvailability} error={createError} saving={saving} onApplicationChange={(application) => void loadAvailabilityFor(application)} onCreate={(applicationId, roomId) => void submitCreate(applicationId, roomId)} onClose={() => { if (!saving) { setCreateOpen(false); setCreateError(null); setAvailability([]); } }} />
      <PaymentPolicyDialog
        open={policyOpen && Boolean(selected)}
        currency={selected?.currency ?? "GHS"}
        obligationMinor={financial?.total_obligation_minor ?? ((selected?.total_amount_minor ?? 0) + (selected?.maintenance_fee_minor ?? 0))}
        initialAuthorized={Number(selected?.partial_payment_authorized) === 1}
        initialType={selected?.payment_requirement_type ?? null}
        initialFixedMinor={selected?.payment_fixed_amount_minor ?? null}
        initialPercentageBps={selected?.payment_percentage_basis_points ?? null}
        saving={saving}
        error={policyError}
        onClose={() => { if (!saving) { setPolicyOpen(false); setPolicyError(null); } }}
        onSave={(input) => void (async () => {
          if (!selected) return;
          setSaving(true);
          setPolicyError(null);
          try {
            const result = await setBookingPaymentPolicy(selected.id, input);
            setSelected(result.booking);
            setFinancial(result.financial);
            setBookings((current) => current.map((booking) => booking.id === result.booking.id ? result.booking : booking));
            const payment = await bookingPaymentSummary(result.booking.id).catch(() => null);
            setSummary(payment);
            setPolicyOpen(false);
          } catch (err) {
            setPolicyError(err instanceof Error ? err.message : "Unable to save payment policy.");
          } finally {
            setSaving(false);
          }
        })()}
      />
      {selected && canManageLifecycle ? (
        <RenewAgreementDialog
          open={renewOpen}
          prior={selected}
          rooms={rooms}
          residentGender={selectedResident ? selectedResident.gender ?? null : undefined}
          leasePeriods={leasePeriods}
          balanceMinor={summary?.balanceMinor ?? financial?.balance_minor}
          verifiedPaidMinor={summary?.verifiedPaidMinor ?? financial?.verified_paid_minor}
          saving={saving}
          error={renewError}
          onClose={() => { if (!saving) { setRenewOpen(false); setRenewError(null); } }}
          onRenew={(input) => void (async () => {
            setSaving(true);
            setRenewError(null);
            try {
              const result = await renewBooking(selected.id, input);
              setRenewOpen(false);
              setSelected(null);
              await load(offset, submittedSearch);
              await openDetail(result.booking);
            } catch (err) {
              setRenewError(err instanceof Error ? err.message : "Unable to renew agreement.");
            } finally {
              setSaving(false);
            }
          })()}
        />
      ) : null}
      {selected && canManageLifecycle ? (
        <ExtendAgreementDialog
          open={extendOpen}
          booking={selected}
          saving={saving}
          error={extendError}
          onClose={() => { if (!saving) { setExtendOpen(false); setExtendError(null); } }}
          onExtend={(input) => void (async () => {
            setSaving(true);
            setExtendError(null);
            try {
              const result = await extendBooking(selected.id, input);
              setSelected(result.booking);
              setFinancial(result.financial);
              setBookings((current) => current.map((booking) => booking.id === result.booking.id ? result.booking : booking));
              const payment = await bookingPaymentSummary(result.booking.id).catch(() => null);
              setSummary(payment);
              setExtendOpen(false);
            } catch (err) {
              setExtendError(err instanceof Error ? err.message : "Unable to extend agreement.");
            } finally {
              setSaving(false);
            }
          })()}
        />
      ) : null}

    </div>
  );
}