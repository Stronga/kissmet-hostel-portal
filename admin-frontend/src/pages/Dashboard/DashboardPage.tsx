import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BedDouble, ClipboardList, CreditCard, FileText, Users, Wifi, Wrench } from "lucide-react";
import { getCommandCentre, getOccupancyRooms, type CommandCentre, type OccupancyRoomRow } from "../../api/dashboard";
import { ActivityCentre } from "../../components/dashboard/ActivityCentre";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { ConnectorStatusCard } from "../../components/internet/ConnectorStatusCard";
import { Drawer } from "../../design-system/react/Drawer";
import { DataTable } from "../../design-system/react/DataTable";
import { formatCurrencyMinor, formatStatus } from "../../utils/format";

function scopeQuery(sessionId: string, periodId: string) {
  const params = new URLSearchParams();
  if (sessionId) params.set("academicSessionId", sessionId);
  if (periodId) params.set("leasePeriodId", periodId);
  const text = params.toString();
  return text ? `&${text}` : "";
}

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionId = searchParams.get("academicSessionId") ?? "";
  const periodId = searchParams.get("leasePeriodId") ?? "";
  const activityOpen = searchParams.get("activity") !== "closed";
  const [data, setData] = useState<CommandCentre | null>(null);
  const [rooms, setRooms] = useState<OccupancyRoomRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileActivity, setMobileActivity] = useState(false);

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
    }).catch((err: unknown) => {
      if (alive) setError(err instanceof Error ? err.message : "Unable to load dashboard.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [periodId, sessionId]);

  function setScope(next: { academicSessionId?: string; leasePeriodId?: string }) {
    const params = new URLSearchParams(searchParams);
    params.delete("academicSessionId");
    params.delete("leasePeriodId");
    if (next.academicSessionId) params.set("academicSessionId", next.academicSessionId);
    if (next.leasePeriodId) params.set("leasePeriodId", next.leasePeriodId);
    setSearchParams(params);
  }

  function setActivity(open: boolean) {
    const params = new URLSearchParams(searchParams);
    if (open) params.delete("activity");
    else params.set("activity", "closed");
    setSearchParams(params, { replace: true });
  }

  if (loading) return <LoadingState label="Loading dashboard..." />;
  if (error || !data?.scope || !data.actionable) return <ErrorState message={error ?? "Dashboard data is unavailable."} />;

  const scope = scopeQuery(sessionId, periodId);
  const actionable = data.actionable;
  const summary = data.summary;
  const info: Metric[] = [];
  if (summary.totalResidents != null) info.push({ key: "residents", label: "Total residents", value: summary.totalResidents, hint: "Roster count. Not limited by the selected period.", icon: <Users />, tint: "green" });
  if (summary.activeResidents != null) info.push({ key: "active", label: "Active residents", value: summary.activeResidents, hint: "Residents whose status is Resident. Occupancy is counted from active allocations.", icon: <Users />, tint: "gold" });
  if (summary.applicants != null) info.push({ key: "applicants", label: "Applicants", value: summary.applicants, note: actionable.applicationsAwaitingReview != null ? `${actionable.applicationsAwaitingReview} awaiting review` : undefined, hint: "Residents whose status is Applicant.", icon: <ClipboardList />, tint: "green" });
  if (summary.occupancyPercentage != null) info.push({ key: "occupancy", label: "Occupancy", value: `${summary.occupancyPercentage}%`, note: summary.availableBeds != null ? `${summary.availableBeds} beds open` : undefined, hint: "Occupied beds divided by usable beds in this scope.", icon: <BedDouble />, tint: "blue" });

  const work: Metric[] = [];
  if (actionable.applicationsAwaitingReview != null) work.push({ key: "review", label: "Awaiting review", value: actionable.applicationsAwaitingReview, href: `/applications?queue=awaiting_review${scope}`, hint: "Submitted and under review. Drafts are excluded.", icon: <ClipboardList />, tint: "green" });
  if (actionable.applicationsRequiringAttention != null) work.push({ key: "attention", label: "Requiring attention", value: actionable.applicationsRequiringAttention, href: `/applications?queue=attention${scope}`, hint: "Under review and still awaiting a decision.", icon: <ClipboardList />, tint: "gold" });
  if (actionable.agreementsAwaitingPreparation != null) work.push({ key: "agreements", label: "Agreements to prepare", value: actionable.agreementsAwaitingPreparation, href: `/applications?queue=agreements${scope}`, hint: "Approved applications with no booking yet.", icon: <FileText />, tint: "blue" });
  if (actionable.bookingsAwaitingAllocation != null) work.push({ key: "allocation", label: "Awaiting allocation", value: actionable.bookingsAwaitingAllocation, href: `/bookings?queue=awaiting_allocation${scope}`, hint: "Confirmed bookings with no active bed.", icon: <BedDouble />, tint: "gold" });
  if (actionable.paymentsAwaitingVerification != null) work.push({ key: "payments", label: "Payments to verify", value: actionable.paymentsAwaitingVerification, href: `/payments?queue=awaiting_verification${scope}`, hint: "Pending and submitted payments.", icon: <CreditCard />, tint: "gold" });
  if (actionable.refundsAwaitingApproval != null) work.push({ key: "refunds", label: "Refunds to approve", value: actionable.refundsAwaitingApproval, href: `/refunds?status=requested${scope}`, hint: "Requested refunds. The requester cannot approve their own refund.", icon: <CreditCard />, tint: "red" });
  if (actionable.internetProvisioningFailures != null) work.push({ key: "internet", label: "Internet failures", value: actionable.internetProvisioningFailures, href: "/internet-access?sync_status=failed", hint: "Accounts whose sync status is failed.", icon: <Wifi />, tint: "red" });
  if (actionable.operationalIssues != null) work.push({ key: "issues", label: "Payment attention", value: actionable.operationalIssues, href: `/bookings?queue=payment_attention${scope}`, hint: "Bookings flagged for payment attention.", icon: <CreditCard />, tint: "gold" });
  if (actionable.urgentMaintenance != null) work.push({ key: "maintenance", label: "Urgent maintenance", value: actionable.urgentMaintenance, href: "/maintenance?priority=urgent&status=open", hint: "Open, assigned, or in progress.", icon: <Wrench />, tint: "red", urgent: actionable.urgentMaintenance > 0 });
  const urgentWork = work.filter((item) => item.urgent);
  const workCards = work.filter((item) => !item.urgent);

  return (
    <div className={activityOpen ? "km-command km-command--open" : "km-command"}>
      <div className="km-command__head">
        <div className="km-command__intro">
          <div>
            <p className="km-command__eyebrow">Overview</p>
            <h1>Dashboard</h1>
          </div>
          <ConnectorStatusCard variant="inline" />
          <div className="km-command__tools">
            <label className="km-command__scope" data-testid="scope-label">
              <span className="km-sr-only">Reporting scope</span>
              <select
                aria-label="Reporting scope"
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
            {actionable.draftApplications != null ? (
              <Link className="km-command__drafts" to={`/applications?queue=drafts${scope}`} title="Drafts are not included in awaiting review.">
                Draft applications <strong>{actionable.draftApplications}</strong>
              </Link>
            ) : null}
            <button type="button" className="km-command__activity-btn km-command__activity-btn--drawer" onClick={() => setMobileActivity(true)}>Activity</button>
            {!activityOpen ? <button type="button" className="km-command__activity-btn" onClick={() => setActivity(true)} aria-expanded="false">Show activity</button> : null}
          </div>
        </div>
      </div>
      <div className="km-command__main">
        {info.length ? <div className="km-metrics" aria-label="Informational summary">{info.map((item) => <MetricCard key={item.key} item={item} />)}</div> : null}
        {work.length ? (
          <div className="km-metrics" aria-label="Actionable work">
            {workCards.map((item) => <MetricCard key={item.key} item={item} />)}
            {urgentWork.map((item) => <MetricCard key={item.key} item={item} />)}
          </div>
        ) : <p className="text-sm text-text-secondary">No actionable queues are visible for this role.</p>}

        {data.finance ? (
          <section className="km-panel" aria-label="Financial performance">
            <div className="km-panel__head">
              <h2>Finance</h2>
              <MoreLink to="/reports">More on finance</MoreLink>
            </div>
            <div className="km-finance">
              <FinanceCard size="lg" solid="green" label="Expected revenue" value={formatCurrencyMinor(data.finance.expectedBookingRevenue)} scope={data.scope.label} hint="Pending, confirmed, and completed agreements in this scope." icon={<CreditCard />} />
              <FinanceCard size="lg" solid="ink" label="Verified payments" value={formatCurrencyMinor(data.finance.verifiedPayments)} scope={data.scope.label} hint="Net of paid refunds." icon={<CreditCard />} />
              <FinanceCard size="sm" label="Outstanding" value={formatCurrencyMinor(data.finance.outstandingBookingBalances)} hint="Expected revenue minus net verified payments." icon={<CreditCard />} tint="gold" />
              <FinanceCard size="sm" label="Awaiting verification" value={formatCurrencyMinor(data.finance.paymentsAwaitingVerificationTotal)} hint={`${data.finance.paymentsAwaitingVerificationCount} payments still pending or submitted.`} icon={<FileText />} tint="gold" href={`/payments?queue=awaiting_verification${scope}`} />
            </div>
          </section>
        ) : null}

        {rooms ? (
          <section className="km-panel" aria-label="Room and bed occupancy">
            <div className="km-panel__head">
              <h2>Rooms</h2>
              <MoreLink to="/rooms">More on rooms</MoreLink>
            </div>
            <div className="km-occupancy">
              <DataTable
                caption="Rooms with beds and current occupants"
                rows={rooms}
                getRowId={(room) => String(room.id)}
                emptyTitle="No rooms"
                emptyMessage="Rooms will appear after they are added in setup."
                columns={[
                  { key: "room", header: "Room", render: (room) => <span className="km-room-code">{room.roomCode}</span> },
                  { key: "capacity", header: "Capacity", render: (room) => room.capacity },
                  { key: "occupied", header: "Occupied", render: (room) => room.occupiedBeds },
                  { key: "available", header: "Available", render: (room) => Math.max(room.beds.length - room.occupiedBeds, 0) },
                  { key: "policy", header: "Gender policy", render: (room) => <span className="km-pill">{formatStatus(room.genderPolicy)}</span> },
                  { key: "status", header: "Status", render: (room) => <span className={`km-pill km-pill--${room.status === "available" ? "ok" : room.status === "occupied" ? "warn" : "muted"}`}>{formatStatus(room.status)}</span> }
                ]}
                renderExpanded={(room) => room.beds.length ? (
                  <div className="km-beds">
                    {room.beds.map((bed) => (
                      <article key={bed.id} className="km-bed">
                        <span className="km-bed__badge">{bed.label}</span>
                        <span className="km-bed__copy">
                          <span className="km-bed__code">{bed.bedCode}</span>
                          <span className="km-bed__who">{bed.occupant ? `${bed.occupant.name} · ${bed.occupant.residentCode}` : "Unassigned"}</span>
                        </span>
                      </article>
                    ))}
                  </div>
                ) : <p className="text-sm text-text-secondary">No beds recorded for this room.</p>}
              />
              <p className="km-occupancy__foot">Showing {rooms.length} of {rooms.length} rooms</p>
            </div>
          </section>
        ) : null}
      </div>
      {activityOpen ? (
        <aside className="km-command__aside">
          <ActivityCentre onCollapse={() => setActivity(false)} />
        </aside>
      ) : null}
      <Drawer open={mobileActivity} side="right" title="Activity" onClose={() => setMobileActivity(false)}>
        <ActivityCentre />
      </Drawer>
    </div>
  );
}

type Metric = {
  key: string;
  label: string;
  value: ReactNode;
  hint: string;
  note?: string;
  icon: ReactNode;
  tint: "green" | "gold" | "blue" | "red";
  href?: string;
  urgent?: boolean;
};

function MoreLink({ to, children }: { to: string; children: string }) {
  return (
    <Link className="km-more" to={to}>
      {children}
      <span className="km-more__arrow" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 5l5 5-5 5" /></svg>
      </span>
    </Link>
  );
}

function FinanceCard({
  size, label, value, scope, hint, icon, tint = "green", solid, href
}: {
  size: "lg" | "sm";
  label: string;
  value: ReactNode;
  scope?: string;
  hint: string;
  icon: ReactNode;
  tint?: Metric["tint"];
  solid?: "green" | "ink";
  href?: string;
}) {
  const body = (
    <>
      <span className={`km-metric__icon ${solid ? `km-finance__icon km-finance__icon--${solid}` : `km-metric__icon--${tint} km-finance__icon`}`} aria-hidden="true">{icon}</span>
      <span className="km-metric__copy">
        <span className="km-metric__label">{label}</span>
        <span className="km-metric__value">{value}</span>
        {scope ? <span className="km-finance__scope">{scope}</span> : null}
      </span>
    </>
  );
  const className = `km-finance__card km-finance__card--${size}`;
  if (href) return <a className={className} href={href} title={hint}>{body}</a>;
  return <section className={className} title={hint}>{body}</section>;
}

function MetricCard({ item }: { item: Metric }) {
  const className = `km-metric${item.urgent ? " km-metric--urgent" : ""}`;
  const body = (
    <>
      <span className={`km-metric__icon km-metric__icon--${item.tint}`} aria-hidden="true">{item.icon}</span>
      <span className="km-metric__copy">
        <span className="km-metric__label">{item.label}</span>
        <span className="km-metric__figure">
          <span className="km-metric__value">{item.value}</span>
          {item.note ? <span className="km-metric__note">{item.note}</span> : null}
        </span>
      </span>
    </>
  );
  if (item.href) return <a className={className} href={item.href} title={item.hint}>{body}</a>;
  return <section className={className} title={item.hint}>{body}</section>;
}
