import { Search } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getEnquiry, listEnquiries, updateEnquiryStatus, type Enquiry } from "../../api/enquiries";
import { useAuth } from "../../auth/AuthContext";
import { hasPermission } from "../../auth/permissions";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { DataTable } from "../../components/common/DataTable";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { StatCard } from "../../components/common/StatCard";
import { StatusBadge } from "../../components/common/StatusBadge";
import { PageHeader } from "../../components/layout/PageHeader";
import { GuidedWorkflow } from "../../components/workflow/GuidedWorkflow";
import { formatDateTime, formatStatus } from "../../utils/format";

const pageSize = 25;
const statuses = ["all", "new", "in_review", "responded", "resolved", "spam"];

function termLabel(term: string | null) {
  if (term === "calendar_year") return "Calendar Year";
  if (term === "short_term") return "Short-Term";
  if (term === "academic_calendar") return "Academic Calendar";
  return "Not specified";
}

export function EnquiriesPage() {
  const { user } = useAuth();
  const canWrite = hasPermission(user?.role, "application:write");
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") ?? "all";
  const submittedSearch = searchParams.get("search") ?? "";
  const offset = Number(searchParams.get("offset") ?? 0) || 0;
  const recordId = Number(searchParams.get("record") ?? 0);
  const [search, setSearch] = useState(submittedSearch);
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [selected, setSelected] = useState<Enquiry | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function writeQuery(next: Record<string, string | null>) {
    const copy = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) {
      if (!value || value === "all") copy.delete(key);
      else copy.set(key, value);
    }
    setSearchParams(copy);
  }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    listEnquiries({ limit: pageSize, offset, search: submittedSearch || undefined, status: statusFilter }).then((result) => {
      if (!alive) return;
      setRows(result.enquiries);
      setCounts(result.counts ?? null);
      setTotal(typeof result.pagination.total === "number" ? result.pagination.total : null);
    }).catch((err: unknown) => {
      if (alive) setError(err instanceof Error ? err.message : "Unable to load enquiries.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [offset, statusFilter, submittedSearch]);

  useEffect(() => {
    if (!Number.isInteger(recordId) || recordId <= 0) return;
    let alive = true;
    getEnquiry(recordId).then((enquiry) => { if (alive) setSelected(enquiry); }).catch(() => { if (alive) setActionError("This record is no longer available."); });
    return () => { alive = false; };
  }, [recordId]);

  async function act(status: string) {
    if (!selected) return;
    setSaving(true);
    setActionError(null);
    try {
      const updated = await updateEnquiryStatus(selected.id, status, note.trim() || undefined);
      setSelected(updated);
      setNote("");
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update enquiry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Enquiries" eyebrow="Admissions" description="Public accommodation questions. Review, record the response, and resolve them. Nothing is sent by SMS or email." />
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Open" value={counts?.open ?? "—"} helper="New, in review, or responded" />
        <StatCard label="New" value={counts?.new ?? "—"} />
        <StatCard label="Responded" value={counts?.responded ?? "—"} />
        <StatCard label="Resolved" value={counts?.resolved ?? "—"} tone="success" />
      </div>
      <section className="rounded-token border border-border bg-surface p-4">
        <form onSubmit={(event) => { event.preventDefault(); writeQuery({ search: search.trim() || null, offset: null }); }} className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="enquiry-search" className="block text-sm font-medium">Search enquiries</label>
            <div className="mt-1 flex rounded-md border border-border bg-white">
              <Search className="ml-3 mt-2.5 h-4 w-4 text-text-secondary" aria-hidden />
              <input id="enquiry-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Enquiry number or name" className="min-w-0 flex-1 rounded-md px-3 py-2 text-sm outline-none" />
            </div>
          </div>
          <label className="text-sm font-medium">Status
            <select aria-label="Enquiry status filter" value={statusFilter} onChange={(event) => writeQuery({ status: event.target.value, offset: null })} className="mt-1 block rounded-md border border-border bg-white px-3 py-2">
              {statuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : formatStatus(status)}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded-md border border-border bg-muted px-4 py-2 text-sm font-semibold">Search</button>
        </form>
        <p className="mt-2 text-xs text-text-secondary">Status and search run on the server. Counts cover the full authorized set. Contact details stay on the enquiry record, not in the activity title.</p>
      </section>
      {error ? <ErrorState message={error} /> : null}
      {loading ? <LoadingState label="Loading enquiries..." /> : rows.length ? (
        <DataTable
          rows={rows}
          emptyMessage="No enquiries match the current criteria."
          getRowId={(row) => String(row.id)}
          renderExpanded={(row) => (
            <div className="km-nest">
              <h4>Question</h4>
              <p className="text-sm text-text-primary">{row.message}</p>
            </div>
          )}
          columns={[
            { key: "number", header: "Enquiry", render: (row) => row.enquiry_number },
            { key: "name", header: "Name", render: (row) => row.contact_name },
            { key: "term", header: "Preferred term", render: (row) => termLabel(row.preferred_term) },
            { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
            { key: "created", header: "Received", render: (row) => formatDateTime(row.created_at) },
            { key: "actions", header: "Actions", render: (row) => <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => { setSelected(row); setActionError(null); writeQuery({ record: String(row.id) }); }}>View</button> }
          ]}
        />
      ) : <EmptyState title="No enquiries" message="Public accommodation questions will appear here." />}
      <div className="flex items-center justify-between">
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50" disabled={offset === 0 || loading} onClick={() => writeQuery({ offset: String(Math.max(0, offset - pageSize)) })}>Previous</button>
        <p className="text-sm text-text-secondary">Showing {rows.length ? offset + 1 : 0}-{offset + rows.length}{total != null ? ` of ${total}` : ""}</p>
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50" disabled={loading || (total != null ? offset + rows.length >= total : rows.length < pageSize)} onClick={() => writeQuery({ offset: String(offset + pageSize) })}>Next</button>
      </div>
      <ConfirmDialog
        open={Boolean(selected) || Boolean(actionError)}
        title="Enquiry"
        description={selected ? `${selected.enquiry_number} · ${termLabel(selected.preferred_term)}` : undefined}
        size="wide"
        showCloseButton
        onClose={() => { setSelected(null); setActionError(null); setNote(""); writeQuery({ record: null }); }}
      >
        {selected ? (
          <div className="km-detail">
            <GuidedWorkflow subjectType="enquiry" subjectId={selected.id} />
            <div className="km-detail__grid">
              <section className="km-detail__card">
                <h3>Contact</h3>
                <dl>
                  <div><dt>Name</dt><dd>{selected.contact_name}</dd></div>
                  <div><dt>Email</dt><dd>{selected.email || "Not provided"}</dd></div>
                  <div><dt>Phone</dt><dd>{selected.phone || "Not provided"}</dd></div>
                </dl>
              </section>
              <section className="km-detail__card">
                <h3>Question</h3>
                <p className="text-sm text-text-primary">{selected.message}</p>
                <p className="km-detail__note">Record the reply here. This does not send SMS or email.</p>
              </section>
            </div>
            {selected.response_note ? <p className="text-sm"><strong>Recorded response:</strong> {selected.response_note}</p> : null}
            {selected.resolution_note ? <p className="text-sm"><strong>Resolution:</strong> {selected.resolution_note}</p> : null}
            {canWrite && selected.status !== "resolved" && selected.status !== "spam" ? (
              <form onSubmit={(event: FormEvent) => event.preventDefault()} className="space-y-3">
                <label className="block text-sm font-medium" htmlFor="enquiry-note">Note
                  <textarea id="enquiry-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-border px-3 py-2 text-sm" />
                </label>
                <div className="flex flex-wrap gap-2">
                  {selected.status === "new" ? <button type="button" className="km-btn km-btn--primary" disabled={saving} onClick={() => void act("in_review")}>Start review</button> : null}
                  {selected.status === "in_review" ? <button type="button" className="km-btn km-btn--primary" disabled={saving} onClick={() => void act("responded")}>Record response</button> : null}
                  {selected.status === "responded" ? <button type="button" className="km-btn km-btn--primary" disabled={saving} onClick={() => void act("resolved")}>Resolve</button> : null}
                  <button type="button" className="km-btn km-btn--secondary" disabled={saving} onClick={() => void act("spam")}>Mark spam</button>
                </div>
              </form>
            ) : null}
            {actionError ? <ErrorState message={actionError} /> : null}
          </div>
        ) : actionError ? <ErrorState message={actionError} /> : null}
      </ConfirmDialog>
    </div>
  );
}
