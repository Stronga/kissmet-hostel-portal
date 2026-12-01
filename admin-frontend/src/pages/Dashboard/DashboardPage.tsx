import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listActivity, markActivityRead, type ActivityView, type StaffTaskItem } from "../../api/activity";
import { getCommandCentre, getOccupancyRooms, type CommandCentre, type OccupancyRoomRow } from "../../api/dashboard";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { ConnectorStatusCard } from "../../components/internet/ConnectorStatusCard";
import { formatCurrencyMinor, formatDateTime, formatStatus } from "../../utils/format";

function scopeQuery(sessionId: string, periodId: string) {
  const params = new URLSearchParams();
  if (sessionId) params.set("academicSessionId", sessionId);
  if (periodId) params.set("leasePeriodId", periodId);
  const text = params.toString();
  return text ? `&${text}` : "";
}

const historyTabs: Array<{ id: ActivityView | "system"; label: string }> = [
  { id: "all", label: "All" },
  { id: "system", label: "System" },
  { id: "action_required", label: "Action" },
  { id: "completed", label: "Done" }
];

export function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionId = searchParams.get("academicSessionId") ?? "";
  const periodId = searchParams.get("leasePeriodId") ?? "";
  const [data, setData] = useState<CommandCentre | null>(null);
  const [rooms, setRooms] = useState<OccupancyRoomRow[] | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [block, setBlock] = useState("all");
  const [openRoom, setOpenRoom] = useState<number | null>(null);
  const [historyView, setHistoryView] = useState<ActivityView | "system">("all");
  const [history, setHistory] = useState<StaffTaskItem[]>([]);
  const [maintenance, setMaintenance] = useState<StaffTaskItem[]>([]);
  const [priorityTasks, setPriorityTasks] = useState<StaffTaskItem[]>([]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    const scope = { academicSessionId: sessionId || undefined, leasePeriodId: periodId || undefined };
    Promise.all([
      getCommandCentre(scope),
      getOccupancyRooms(scope).catch(() => null)
    ]).then(([centre, occupancy]) => {
      if (!alive) return;
      setData(centre);
      setRooms(occupancy?.rooms ?? null);
      setLoadedAt(Date.now());
    }).catch((err: unknown) => {
      if (alive) setError(err instanceof Error ? err.message : "Unable to load dashboard.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [periodId, sessionId]);

  useEffect(() => {
    let alive = true;
    const view: ActivityView = historyView === "system" ? "all" : historyView;
    listActivity({ view, limit: 20, offset: 0 }).then((page) => {
      if (!alive) return;
      const rows = historyView === "system" ? page.items.filter((item) => item.category === "internet") : page.items.filter((item) => item.category !== "maintenance");
      setHistory(rows);
    }).catch(() => { if (alive) setHistory([]); });
    return () => { alive = false; };
  }, [historyView]);

  useEffect(() => {
    let alive = true;
    listActivity({ view: "action_required", limit: 20, offset: 0 }).then((page) => {
      if (!alive) return;
      setMaintenance(page.items.filter((item) => item.category === "maintenance"));
      setPriorityTasks(page.items);
    }).catch(() => { if (alive) { setMaintenance([]); setPriorityTasks([]); } });
    return () => { alive = false; };
  }, []);

  function setScope(next: { academicSessionId?: string; leasePeriodId?: string }) {
    const params = new URLSearchParams(searchParams);
    params.delete("academicSessionId");
    params.delete("leasePeriodId");
    if (next.academicSessionId) params.set("academicSessionId", next.academicSessionId);
    if (next.leasePeriodId) params.set("leasePeriodId", next.leasePeriodId);
    setSearchParams(params);
  }

  function openTask(item: StaffTaskItem) {
    void markActivityRead(item.id).catch(() => undefined);
    navigate(item.href);
  }

  const blocks = useMemo(() => {
    const prefixes = new Set<string>();
    for (const room of rooms ?? []) {
      const parts = room.roomCode.split("-");
      if (parts.length > 1 && parts[0]) prefixes.add(parts[0]);
    }
    return [...prefixes];
  }, [rooms]);
  const visibleRooms = (rooms ?? []).filter((room) => block === "all" || room.roomCode.startsWith(`${block}-`) || room.roomCode === block);

  if (loading) return <LoadingState label="Loading dashboard..." />;
  if (error || !data?.scope || !data.actionable) return <ErrorState message={error ?? "Dashboard data is unavailable."} />;

  const scope = scopeQuery(sessionId, periodId);
  const summary = data.summary;
  const actionable = data.actionable;
  const finance = data.finance;
  const expected = finance?.expectedBookingRevenue ?? 0;
  const verified = finance?.verifiedPayments ?? 0;
  const awaiting = finance?.paymentsAwaitingVerificationTotal ?? 0;
  const outstanding = finance?.outstandingBookingBalances ?? 0;
  const rate = expected > 0 ? Math.round((verified / expected) * 100) : 0;
  const verifiedPct = expected > 0 ? (verified / expected) * 100 : 0;
  const pendingPct = expected > 0 ? (awaiting / expected) * 100 : 0;
  const openPct = expected > 0 ? Math.max(0, ((outstanding - awaiting) / expected) * 100) : 0;
  const payments = actionable.paymentsAwaitingVerification ?? 0;
  const agreements = actionable.agreementsAwaitingPreparation ?? 0;
  const allocations = actionable.bookingsAwaitingAllocation ?? 0;
  const priorityTotal = payments + agreements + allocations;
  const paymentTask = priorityTasks.find((item) => item.kind === "payment_verification");
  const agreementTask = priorityTasks.find((item) => item.kind === "agreement_preparation");
  const allocationTask = priorityTasks.find((item) => item.kind === "booking_allocation");
  const urgentCount = maintenance.filter((item) => item.priority === "urgent").length;
  const minutes = loadedAt == null ? 0 : Math.max(0, Math.round((Date.now() - loadedAt) / 60000));

  return (
    <div className="space-y-6">
      <div className="space-y-3 pb-1">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Overview</div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Dashboard</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ConnectorStatusCard variant="inline" />
            <Link to="/residents?create=1" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-900">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 4v16m8-8H4" strokeLinecap="round" /></svg>
              Admit Resident
            </Link>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-3 border-t border-slate-200/60 pt-1 sm:flex-row sm:items-center">
          <label className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm" data-testid="scope-label">
            <span className="mr-2 text-xs font-medium text-slate-500">Session:</span>
            <select
              aria-label="Reporting scope"
              className="cursor-pointer bg-transparent pr-2 text-xs font-semibold text-slate-800 outline-none"
              value={sessionId ? `session:${sessionId}` : periodId ? `period:${periodId}` : "all"}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "all") setScope({});
                else if (value.startsWith("session:")) setScope({ academicSessionId: value.slice("session:".length) });
                else setScope({ leasePeriodId: value.slice("period:".length) });
              }}
            >
              <option value="all">All periods</option>
              <optgroup label="Academic sessions">
                {(data.periods?.academicSessions ?? []).map((session) => <option key={session.id} value={`session:${session.id}`}>{session.name}</option>)}
              </optgroup>
              <optgroup label="Accommodation periods">
                {(data.periods?.leasePeriods ?? []).map((period) => <option key={period.id} value={`period:${period.id}`}>{period.name}</option>)}
              </optgroup>
            </select>
          </label>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            {actionable.draftApplications != null ? <Link className="flex items-center gap-1.5" to={`/applications?queue=drafts${scope}`} title="Drafts are not included in awaiting review."><span>Draft applications</span> <span className="font-bold text-slate-900">{actionable.draftApplications}</span></Link> : null}
            <span className="text-slate-300">|</span>
            <Link className="flex items-center gap-1.5" to={`/payments?queue=awaiting_verification${scope}`}><span>Payment review</span> <span className="font-bold text-slate-900">{payments}</span></Link>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Hostel Capacity & Resident Status</h2>
          <span className="text-xs font-medium text-slate-500">{minutes < 1 ? "Synced just now" : `Synced ${minutes}m ago`}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi icon="residents" tint="emerald" label="Total Residents" value={summary.totalResidents ?? "—"} />
          <Kpi icon="active" label="Active Residents" value={summary.activeResidents ?? "—"} note={summary.activeResidents != null ? "Checked in" : undefined} />
          <Kpi icon="applicants" label="Applicants" value={summary.applicants ?? "—"} note={actionable.applicationsAwaitingReview != null ? `${actionable.applicationsAwaitingReview} awaiting review` : undefined} noteStrong />
          <Kpi icon="beds" tint="emerald" label="Bed Occupancy" value={summary.occupancyPercentage != null ? `${summary.occupancyPercentage}%` : "—"} note={summary.availableBeds != null ? `${summary.availableBeds} beds open` : undefined} />
        </div>
      </div>

      <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <h3 className="text-sm font-bold text-slate-900">Administrative Priority Tasks</h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Requires Staff Action</span>
          </div>
          <span className="text-xs font-medium text-slate-500">{priorityTotal} actions pending</span>
        </div>
        <div className="grid grid-cols-1 gap-3.5 pt-3.5 md:grid-cols-3">
          <article className="flex flex-col justify-between rounded-lg bg-amber-500 p-3.5 text-white shadow-sm">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold">Payments to Verify</span><span className="text-sm font-extrabold tracking-tight">{finance ? formatCurrencyMinor(awaiting) : payments}</span></div>
              <p className="text-xs font-normal leading-relaxed text-amber-50">{payments} payment{payments === 1 ? "" : "s"} awaiting verification.</p>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-amber-400 pt-3">
              <span className="text-xs font-semibold text-amber-100">{paymentTask?.detail ?? "Queue"}</span>
              <Link className="text-xs font-bold text-white hover:underline" to={paymentTask?.href ?? `/payments?queue=awaiting_verification${scope}`}>Verify Payments →</Link>
            </div>
          </article>
          <PriorityTile title="Agreements Ready" badge={`${agreements} File${agreements === 1 ? "" : "s"}`} body={`${agreements} approved application${agreements === 1 ? "" : "s"} ready for an agreement.`} meta={agreementTask?.detail ?? "Agreements"} href={agreementTask?.href ?? `/applications?queue=agreements${scope}`} action="Draft Agreement →" />
          <PriorityTile title="Bed Allocation Needed" badge={`${allocations} Resident${allocations === 1 ? "" : "s"}`} body={`${allocations} booking${allocations === 1 ? "" : "s"} need a bed before check-in.`} meta={allocationTask?.detail ?? "Allocations"} href={allocationTask?.href ?? `/bookings?queue=awaiting_allocation${scope}`} action="Assign Bed →" />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {finance ? (
            <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Financial Snapshot</h3>
                  <p className="text-xs text-slate-500">Total rent collections, outstanding dues, and awaiting verifications</p>
                </div>
                <Link className="text-xs font-semibold text-emerald-800 hover:text-emerald-950" to="/payments">View Payments Ledger →</Link>
              </div>
              <div className="my-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div><span className="block text-xs font-bold uppercase tracking-wider text-slate-500">Expected Revenue</span><span className="mt-1 block text-2xl font-extrabold tracking-tight text-slate-900">{formatCurrencyMinor(expected)}</span><span className="text-xs text-slate-500">{data.scope.label}</span></div>
                <div><span className="block text-xs font-bold uppercase tracking-wider text-emerald-800">Verified Received</span><span className="mt-1 block text-2xl font-extrabold tracking-tight text-emerald-900">{formatCurrencyMinor(verified)}</span><div className="mt-1 text-xs font-semibold text-emerald-800">{rate}% collection rate</div></div>
                <div><span className="block text-xs font-bold uppercase tracking-wider text-slate-500">Outstanding Balance</span><span className="mt-1 block text-2xl font-extrabold tracking-tight text-slate-900">{formatCurrencyMinor(outstanding)}</span><span className="text-xs text-slate-500">Includes {formatCurrencyMinor(awaiting)} in review</span></div>
              </div>
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs font-semibold text-slate-700"><span>Collections vs Target</span><span>{rate}% Completed</span></div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  {expected > 0 ? (
                    <>
                      <div className="h-full bg-emerald-800" style={{ width: `${verifiedPct}%` }} title={`Verified: ${Math.round(verifiedPct)}%`} />
                      <div className="h-full bg-amber-400" style={{ width: `${pendingPct}%` }} title={`Pending review: ${Math.round(pendingPct)}%`} />
                      <div className="h-full bg-slate-200" style={{ width: `${openPct}%` }} title={`Open: ${Math.round(openPct)}%`} />
                    </>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-800" /> Verified ({Math.round(verifiedPct)}%)</span>
                  <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" /> Pending Review ({Math.round(pendingPct)}%)</span>
                  <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-300" /> Open ({Math.round(openPct)}%)</span>
                </div>
              </div>
            </section>
          ) : null}

          <section className="overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 pb-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Room Allocation & Bed Availability</h3>
                <p className="text-xs text-slate-500">Detailed breakdown by room, capacity, and gender policy</p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
                Filter block:
                <select aria-label="Filter block" className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none" value={block} onChange={(event) => setBlock(event.target.value)}>
                  <option value="all">All rooms</option>
                  {blocks.map((prefix) => <option key={prefix} value={prefix}>{prefix}</option>)}
                </select>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="border-b border-slate-200/70 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Room ID</th><th className="px-4 py-3">Gender Policy</th><th className="px-4 py-3">Capacity</th><th className="px-4 py-3">Occupied</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRooms.length ? visibleRooms.map((room) => {
                    const available = Math.max(room.beds.length - room.occupiedBeds, 0);
                    const expanded = openRoom === room.id;
                    return (
                      <RoomRows key={room.id} room={room} available={available} expanded={expanded} onToggle={() => setOpenRoom(expanded ? null : room.id)} />
                    );
                  }) : (
                    <tr><td className="px-5 py-6 text-slate-500" colSpan={7}>No rooms in this block.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200/70 bg-slate-50 px-5 py-3.5 text-xs text-slate-600">
              <span>Showing {visibleRooms.length} of {rooms?.length ?? 0} rooms</span>
              <Link className="font-semibold text-emerald-800 hover:text-emerald-950" to="/rooms">Open Complete Room Directory →</Link>
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm" aria-label="Maintenance queue">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-rose-600" /><h3 className="text-sm font-bold text-slate-900">Maintenance Queue</h3></div>
              {urgentCount > 0 ? <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">{urgentCount} Urgent</span> : null}
            </div>
            <div className="space-y-3">
              {maintenance.length ? maintenance.map((item) => {
                const urgent = item.priority === "urgent";
                return (
                  <article key={item.id} className={`rounded-lg border p-4 ${urgent ? "border-rose-200/80 bg-rose-50/50" : "border-slate-200/70 bg-slate-50"}`}>
                    <div className="flex items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${urgent ? "bg-rose-600 text-white" : "bg-slate-200 font-medium text-slate-700"}`}>{urgent ? "Urgent" : "Routine"}</span>
                      <span className="text-xs font-bold text-slate-900">{item.title}</span>
                    </div>
                    {item.detail ? <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.detail}</p> : null}
                    <div className={`mt-3 flex items-center justify-between border-t pt-2.5 text-xs ${urgent ? "border-rose-200/60" : "border-slate-200"}`}>
                      <span className="text-slate-500">{item.updatedAt ? formatDateTime(item.updatedAt) : "Open"}</span>
                      <button type="button" className={`font-bold ${urgent ? "text-rose-700" : "text-slate-700"}`} onClick={() => openTask(item)}>{urgent ? "Dispatch Staff →" : "Assign →"}</button>
                    </div>
                  </article>
                );
              }) : <p className="text-xs text-slate-500">No open maintenance requests.</p>}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm" data-testid="activity-centre" aria-label="Activity history">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Activity History</h3>
                <p className="text-xs text-slate-500">Recent system actions and status changes</p>
              </div>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs" role="tablist" aria-label="Activity views">
                {historyTabs.map((tab, index) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`activity-tab-${tab.id}`}
                    aria-selected={historyView === tab.id}
                    className={`rounded-md px-2.5 py-1 font-semibold ${historyView === tab.id ? "bg-white text-slate-800 shadow-sm" : "font-medium text-slate-500"}`}
                    onClick={() => setHistoryView(tab.id)}
                    onKeyDown={(event) => {
                      const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                      if (!delta) return;
                      event.preventDefault();
                      const next = historyTabs[(index + delta + historyTabs.length) % historyTabs.length];
                      setHistoryView(next.id);
                    }}
                  >{tab.label}</button>
                ))}
              </div>
            </div>
            <div className="space-y-4" role="tabpanel">
              {history.length ? history.map((item) => (
                <div key={item.id} className="flex items-start gap-3">
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${item.status === "completed" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{item.status === "completed" ? "✓" : item.category.slice(0, 3).toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2"><span className="truncate text-xs font-bold text-slate-900">{item.title}</span><span className="shrink-0 text-xs text-slate-500">{item.updatedAt ? formatDateTime(item.updatedAt) : ""}</span></div>
                    {item.detail ? <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p> : null}
                    <button type="button" className="mt-1 text-xs font-semibold text-emerald-800 hover:underline" onClick={() => openTask(item)}>View details</button>
                  </div>
                </div>
              )) : <p className="text-xs text-slate-500">Nothing in this view.</p>}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, note, noteStrong, tint, icon }: { label: string; value: string | number; note?: string; noteStrong?: boolean; tint?: "emerald"; icon: "residents" | "active" | "applicants" | "beds" }) {
  return (
    <article className="flex items-center gap-4 rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${tint === "emerald" ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-700"}`} aria-hidden>
        <KpiIcon name={icon} />
      </div>
      <div className="min-w-0">
        <span className="block text-xs font-medium text-slate-500">{label}</span>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</span>
          {note ? <span className={`text-xs font-medium ${noteStrong ? "font-semibold text-slate-700" : "text-slate-500"}`}>{note}</span> : null}
        </div>
      </div>
    </article>
  );
}

function KpiIcon({ name }: { name: "residents" | "active" | "applicants" | "beds" }) {
  const common = { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", strokeWidth: 1.8 };
  if (name === "residents") return <svg {...common}><path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;
  if (name === "active") return <svg {...common}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>;
  if (name === "applicants") return <svg {...common}><path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>;
  return <svg {...common}><path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>;
}

function PriorityTile({ title, badge, body, meta, href, action }: { title: string; badge: string; body: string; meta: string; href: string; action: string }) {
  return (
    <article className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-900">{title}</span><span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold text-slate-700">{badge}</span></div>
        <p className="text-xs text-slate-600">{body}</p>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-3">
        <span className="text-xs text-slate-500">{meta}</span>
        <Link className="text-xs font-bold text-emerald-800 hover:text-emerald-950" to={href}>{action}</Link>
      </div>
    </article>
  );
}

function RoomRows({ room, available, expanded, onToggle }: { room: OccupancyRoomRow; available: number; expanded: boolean; onToggle: () => void }) {
  const status = available === 0 && room.occupiedBeds > 0 ? "Fully Booked" : room.occupiedBeds === 0 ? "Available" : "Half Occupied";
  return (
    <>
      <tr className={expanded ? "bg-slate-50/30" : "hover:bg-slate-50"}>
        <td className="px-5 py-3.5 font-bold text-slate-900"><span className="mr-2 inline-block h-2 w-2 rounded-full bg-slate-400" />{room.roomCode}</td>
        <td className="px-4 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{formatStatus(room.genderPolicy)}</span></td>
        <td className="px-4 py-3.5 font-semibold text-slate-800">{room.capacity} Beds</td>
        <td className="px-4 py-3.5 font-semibold text-slate-700">{room.occupiedBeds} Bed{room.occupiedBeds === 1 ? "" : "s"}</td>
        <td className={`px-4 py-3.5 font-semibold ${available === 0 ? "text-slate-400" : "text-slate-800"}`}>{available} Open</td>
        <td className="px-4 py-3.5"><span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">{status}</span></td>
        <td className="px-4 py-3.5 text-right"><button type="button" className="text-xs font-semibold text-emerald-800" aria-expanded={expanded} onClick={onToggle}>{expanded ? "Bed breakdown ↑" : "Bed breakdown"}</button></td>
      </tr>
      {expanded ? (
        <tr className="bg-slate-50/80">
          <td className="p-0" colSpan={7}>
            <div className="border-y border-slate-200/60 bg-slate-50/90 px-6 py-4">
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">Beds inside {room.roomCode}</div>
              {room.beds.length ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {room.beds.map((bed) => (
                    <div key={bed.id} className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-white p-3.5 shadow-sm">
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">{bed.label}</span>
                        <div>
                          <span className="block text-xs font-bold text-slate-800">Bed {bed.bedCode}</span>
                          <span className="text-xs text-slate-500">{bed.occupant ? <>Resident: <strong className="font-semibold text-slate-700">{bed.occupant.name}</strong> ({bed.occupant.residentCode})</> : "Unassigned"}</span>
                        </div>
                      </div>
                      {bed.occupant ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Occupied</span> : <Link className="rounded-md bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white" to="/allocations">Assign Bed</Link>}
                    </div>
                  ))}
                </div>
              ) : <p className="text-xs text-slate-500">No beds recorded for this room.</p>}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
