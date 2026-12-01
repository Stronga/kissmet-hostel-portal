import { Plus, Search, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { createResident, getResident, listInstitutions, listResidents } from "../../api/residents";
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
import type { CreateResidentInput, Institution, Resident } from "../../types/api";
import { formatStatus } from "../../utils/format";
import { GenderConflictsPanel, GenderCorrectionForm } from "./GenderCorrection";

const pageSize = 25;
const statuses = ["all", "prospect", "applicant", "resident", "past_resident", "suspended", "archived"];

function residentName(resident: Resident) {
  return [resident.first_name, resident.middle_name, resident.last_name].filter(Boolean).join(" ");
}

function institutionName(institutions: Institution[], id: number | null) {
  if (!id) return "Not set";
  const institution = institutions.find((item) => item.id === id);
  return institution ? institution.name : `Institution #${id}`;
}

const OTHER_INSTITUTION = "__other__";

function blankForm(): CreateResidentInput {
  return {
    displayName: "",
    institutionId: 0,
    studentId: "",
    ghanaCardNumber: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    gender: "",
    status: "applicant"
  };
}

function isOtherResident(resident: Pick<Resident, "institution_id" | "resident_kind">) {
  return resident.institution_id == null || resident.resident_kind === "non_student";
}

function institutionLabel(institutions: Institution[], resident: Resident) {
  if (isOtherResident(resident)) return "Other";
  return institutionName(institutions, resident.institution_id);
}

function identifierLabel(resident: Resident) {
  if (isOtherResident(resident)) {
    return resident.ghana_card_number_masked ?? (resident.has_ghana_card_number ? "••••" : "Not set");
  }
  return resident.student_id ?? "Not set";
}


export function ResidentsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  const canCreate = hasPermission(user?.role, "resident:write");
  const canCorrectGender = hasPermission(user?.role, "resident:gender_correct");
  const canSeeConflicts = hasPermission(user?.role, "allocation:read");
  const [conflictsKey, setConflictsKey] = useState(0);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [submittedSearch, setSubmittedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Resident | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(searchParams.get("create") === "1" && canCreate);
  const [form, setForm] = useState<CreateResidentInput>(() => blankForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load(nextOffset = offset, nextSearch = submittedSearch, nextStatus = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const [residentResult, institutionResult] = await Promise.all([
        listResidents({ limit: pageSize, offset: nextOffset, search: nextSearch || undefined, status: nextStatus }),
        listInstitutions()
      ]);
      setResidents(residentResult.residents);
      setCounts(residentResult.counts ?? null);
      setTotal(typeof residentResult.pagination.total === "number" ? residentResult.pagination.total : null);
      setInstitutions(institutionResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load residents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(offset, submittedSearch, statusFilter);
  }, [statusFilter, submittedSearch, offset]);

  async function submitSearch(event: FormEvent) {
    event.preventDefault();
    setOffset(0);
    setSubmittedSearch(search.trim());
    await load(0, search.trim());
  }

  async function openDetail(id: number) {
    setDetailLoading(true);
    try {
      setSelected(await getResident(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load resident.");
    } finally {
      setDetailLoading(false);
    }
  }

  function updateForm<K extends keyof CreateResidentInput>(key: K, value: CreateResidentInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError("First name and last name are required.");
      return;
    }
    const isOther = form.institutionId == null;
    if (!isOther && (!form.studentId?.trim() || !form.institutionId)) {
      setFormError("Listed institutions require Student ID / School Number.");
      return;
    }
    if (isOther && !form.ghanaCardNumber?.trim()) {
      setFormError("Other requires a Ghana Card Number.");
      return;
    }
    setSaving(true);
    try {
      const displayName = form.displayName.trim() || `${form.firstName.trim()} ${form.lastName.trim()}`;
      const payload: CreateResidentInput = {
        displayName,
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email || null,
        phone: form.phone || null,
        gender: form.gender || null,
        status: form.status,
        institutionId: isOther ? null : form.institutionId,
        studentId: isOther ? null : (form.studentId?.trim() || null),
        ghanaCardNumber: isOther ? (form.ghanaCardNumber?.trim() || null) : null
      };
      await createResident(payload);
      setCreateOpen(false);
      setForm(blankForm());
      await load(0, submittedSearch);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to create resident.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Residents" eyebrow="Admin" description="Manage resident identities, institution links, and Kissmet reference records." />
        {canCreate ? (
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Plus className="h-4 w-4" /> Add Resident
          </button>
        ) : null}
      </div>

      {canSeeConflicts ? <GenderConflictsPanel refreshKey={conflictsKey} /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Residents" value={counts?.total ?? total ?? residents.length} helper="Full authorized set" />
        <StatCard label="Active Residents" value={counts?.resident ?? "—"} tone="success" helper="Status resident, all pages" />
        <StatCard label="Applicants" value={counts?.applicant ?? "—"} helper="Not limited to this page" />
      </div>

      <section className="rounded-token border border-border bg-surface p-4">
        <form onSubmit={(event) => void submitSearch(event)} className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="resident-search" className="block text-sm font-medium text-text-primary">Search residents</label>
            <div className="mt-1 flex rounded-md border border-border bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <Search className="ml-3 mt-2.5 h-4 w-4 text-text-secondary" aria-hidden />
              <input id="resident-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, student ID, or resident code" className="min-w-0 flex-1 rounded-md px-3 py-2 text-sm outline-none" />
            </div>
          </div>
          <div>
            <label htmlFor="resident-status" className="block text-sm font-medium text-text-primary">Status</label>
            <select id="resident-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
              {statuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : formatStatus(status)}</option>)}
            </select>
          </div>
          <button type="submit" className="rounded-md border border-border bg-muted px-4 py-2 text-sm font-semibold text-text-primary hover:bg-border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">Search</button>
        </form>
        <p className="mt-2 text-xs text-text-secondary">Search and status run on the server for the full authorized set. Counts are not limited to this page.</p>
      </section>

      {error ? <ErrorState message={error} /> : null}
      {loading ? <LoadingState label="Loading residents..." /> : residents.length ? (
        <DataTable<Resident>
          rows={residents}
          getRowId={(resident) => String(resident.id)}
          renderExpanded={(resident) => (
            <div className="km-nest">
              <h4>Stay and payments</h4>
              <div className="km-nest__row"><strong>Placement</strong><span>{resident.nest?.placement ?? "No active allocation"}</span></div>
              <div className="km-nest__row"><strong>Verified payments</strong><span>{resident.nest?.verifiedPayments ?? 0}</span></div>
              <div className="km-nest__row"><strong>Awaiting verification</strong><span>{resident.nest ? resident.nest.awaitingMinor : "—"}</span></div>
            </div>
          )}
          emptyMessage="No residents match the current criteria."
          columns={[
            { key: "code", header: "Resident Code", render: (resident) => resident.resident_code },
            { key: "name", header: "Name", render: (resident) => residentName(resident) },
            { key: "institution", header: "Institution", render: (resident) => institutionLabel(institutions, resident) },
            { key: "identifier", header: "Identifier", render: (resident) => identifierLabel(resident) },
            { key: "phone", header: "Phone", render: () => "Not exposed" },
            { key: "status", header: "Status", render: (resident) => <StatusBadge status={resident.status} /> },
            { key: "actions", header: "Actions", render: (resident) => <button type="button" onClick={() => void openDetail(resident.id)} className="text-sm font-semibold text-primary hover:underline">View</button> }
          ]}
        />
      ) : (
        <EmptyState title={submittedSearch || statusFilter !== "all" ? "No matching residents" : "No residents"} message={submittedSearch || statusFilter !== "all" ? "No residents match the current search or filter." : "Residents will appear here after they are created."} />
      )}

      <div className="flex items-center justify-between">
        <button type="button" disabled={offset === 0 || loading} onClick={() => { const next = Math.max(0, offset - pageSize); setOffset(next); void load(next, submittedSearch); }} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Previous</button>
        <p className="text-sm text-text-secondary">Showing {offset + 1}-{offset + residents.length}</p>
        <button type="button" disabled={residents.length < pageSize || loading} onClick={() => { const next = offset + pageSize; setOffset(next); void load(next, submittedSearch); }} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Next</button>
      </div>

      <ConfirmDialog open={Boolean(selected) || detailLoading} title="Resident Details" onClose={() => setSelected(null)}>
        {detailLoading || !selected ? <LoadingState label="Loading resident..." /> : <ResidentDetail resident={selected} institution={institutionName(institutions, selected.institution_id)} canCorrectGender={canCorrectGender} onGenderCorrected={(updated) => { setSelected(updated); setResidents((rows) => rows.map((row) => row.id === updated.id ? { ...row, gender: updated.gender } : row)); setConflictsKey((k) => k + 1); }} />}
      </ConfirmDialog>

      <ConfirmDialog open={createOpen} title="Add Resident" description="Resident code is generated by the backend after creation." onClose={() => setCreateOpen(false)}>
        <ResidentCreateForm form={form} institutions={institutions} saving={saving} error={formError} onChange={updateForm} onSubmit={submitCreate} onCancel={() => setCreateOpen(false)} />
      </ConfirmDialog>
    </div>
  );
}

function DetailSection({ title, rows }: { title: string; rows: [string, string | number | null | undefined][] }) {
  return (
    <section className="rounded border border-border p-3">
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-secondary">{label}</dt>
            <dd className="font-medium text-text-primary">{value || "Not available"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ResidentDetail({ resident, institution, canCorrectGender = false, onGenderCorrected }: { resident: Resident; institution: string; canCorrectGender?: boolean; onGenderCorrected?: (resident: Resident) => void }) {
  return (
    <div className="space-y-3">
      <DetailSection title="Personal information" rows={[["Name", residentName(resident)], ["Gender", formatStatus(resident.gender)], ["Date of birth", resident.date_of_birth]]} />
      <DetailSection title="Kissmet resident information" rows={[["Resident code", resident.resident_code], ["Status", formatStatus(resident.status)], ["Created", resident.created_at]]} />
      <DetailSection title="Institution / identity" rows={isOtherResident(resident) ? [["Institution", "Other"], ["Identifier type", "Ghana Card Number"], ["Ghana Card Number", resident.ghana_card_number_masked ?? "••••"]] : [["Institution", institution], ["Identifier type", "Student ID / School Number"], ["Student ID / School Number", resident.student_id]]} />
      <DetailSection title="Contact information" rows={[["Phone", "Not exposed by current admin resident API"], ["Email", "Not exposed by current admin resident API"], ["Guardian", resident.guardian_name], ["Guardian phone", resident.guardian_phone], ["Emergency contact", resident.emergency_contact_name], ["Emergency phone", resident.emergency_contact_phone], ["Address", resident.address]]} />
      <DetailSection title="Application information" rows={[["Status", "Use Applications page in a later phase"]]} />
      <DetailSection title="Booking information" rows={[["Status", "Use Bookings page in a later phase"]]} />
      <DetailSection title="Current allocation" rows={[["Status", "Use Allocations page in a later phase"]]} />
      <DetailSection title="Documents" rows={[["Identity documents", "Private files are not exposed in this listing"]]} />
      {canCorrectGender ? <GenderCorrectionForm key={resident.id} resident={resident} onCorrected={(updated) => onGenderCorrected?.(updated)} /> : null}
    </div>
  );
}

function ResidentCreateForm({
  form,
  institutions,
  saving,
  error,
  onChange,
  onSubmit,
  onCancel
}: {
  form: CreateResidentInput;
  institutions: Institution[];
  saving: boolean;
  error: string | null;
  onChange: <K extends keyof CreateResidentInput>(key: K, value: CreateResidentInput[K]) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const isOther = form.institutionId == null;
  const institutionSelectValue = isOther ? OTHER_INSTITUTION : String(form.institutionId || "");
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="resident-institution" className="block text-sm font-medium text-text-primary">Institution</label>
          <select
            id="resident-institution"
            value={institutionSelectValue}
            onChange={(event) => {
              const value = event.target.value;
              if (value === OTHER_INSTITUTION) {
                onChange("institutionId", null);
                onChange("studentId", "");
              } else {
                onChange("institutionId", Number(value));
                onChange("ghanaCardNumber", "");
              }
            }}
            required
            className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Select institution</option>
            {institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
            <option value={OTHER_INSTITUTION}>Other</option>
          </select>
          <p className="mt-1 text-xs text-text-secondary">
            Listed institutions use Student ID / School Number. Other uses Ghana Card Number. Self-service portal login for Other remains deferred until the auth stage.
          </p>
        </div>
        <Field label="First name" value={form.firstName} onChange={(value) => onChange("firstName", value)} required />
        <Field label="Last name" value={form.lastName} onChange={(value) => onChange("lastName", value)} required />
        <Field label="Display name" value={form.displayName} onChange={(value) => onChange("displayName", value)} />
        {isOther ? (
          <Field label="Ghana Card Number" value={form.ghanaCardNumber ?? ""} onChange={(value) => onChange("ghanaCardNumber", value)} required />
        ) : (
          <Field label="Student ID / School Number" value={form.studentId ?? ""} onChange={(value) => onChange("studentId", value)} required />
        )}
        <Field label="Email" value={form.email ?? ""} onChange={(value) => onChange("email", value)} />
        <Field label="Phone" value={form.phone ?? ""} onChange={(value) => onChange("phone", value)} />
        <div>
          <label htmlFor="resident-gender" className="block text-sm font-medium text-text-primary">Gender</label>
          <select id="resident-gender" value={form.gender ?? ""} onChange={(event) => onChange("gender", event.target.value)} className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
            <option value="">Not specified</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="not_specified">Not specified</option>
          </select>
        </div>
      </div>
      {error ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <button type="button" onClick={onCancel} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
        <button type="submit" disabled={saving} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Creating..." : "Create Resident"}</button>
      </div>
    </form>
  );
}

function Field({ label, value, onChange, required }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  const id = `resident-${label.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-text-primary">{label}</label>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} required={required} className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
    </div>
  );
}
