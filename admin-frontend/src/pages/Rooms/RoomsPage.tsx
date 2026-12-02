import { Plus, Search } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { getOccupancyRooms, type OccupancyRoomRow } from "../../api/dashboard";
import { createBed, createRoom, createRoomRate, getRoom, listAcademicSessions, listAllocations, listRoomBeds, listRoomRates, listRoomsPage, occupancyReport, updateBedStatus, updateRoomCapacity, updateRoomRateStatus, updateRoomStatus } from "../../api/rooms";
import { getResident } from "../../api/applications";
import { useAuth } from "../../auth/AuthContext";
import { hasPermission } from "../../auth/permissions";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { StatCard } from "../../components/common/StatCard";
import { PageHeader } from "../../components/layout/PageHeader";
import type { AcademicSession, Allocation, Bed, OccupancyRoom, Resident, Room, RoomRate } from "../../types/api";
import { formatStatus } from "../../utils/format";
import { BedFormDialog } from "./BedFormDialog";
import { RoomDetail } from "./RoomDetail";
import { RoomFormDialog } from "./RoomFormDialog";
import { RoomRateDialog } from "./RoomRateDialog";
import { CapacityChangeDialog } from "./CapacityChangeDialog";
import { RoomsTable } from "./RoomsTable";

const statuses = ["all", "available", "maintenance", "inactive", "archived"];
const genders = ["all", "any", "female", "male"];

export function RoomsPage() {
  const { user } = useAuth();
  const canWrite = hasPermission(user?.role, "admin:write");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [rates, setRates] = useState<RoomRate[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [occupancy, setOccupancy] = useState<OccupancyRoom[]>([]);
  const [nests, setNests] = useState<OccupancyRoomRow[]>([]);
  const [roomCounts, setRoomCounts] = useState<Record<string, number> | null>(null);
  const [selected, setSelected] = useState<Room | null>(null);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [residentsById, setResidentsById] = useState<Map<number, Resident>>(new Map());
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [bedFormOpen, setBedFormOpen] = useState(false);
  const [rateFormOpen, setRateFormOpen] = useState(false);
  const [capacityFormOpen, setCapacityFormOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ title: string; description?: string; action: () => Promise<void> } | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [roomPage, rateRows, sessionRows, occupancyRows] = await Promise.all([
        listRoomsPage({ search: submittedSearch || undefined, status: statusFilter, genderPolicy: genderFilter, limit: 100, offset: 0 }),
        listRoomRates(),
        listAcademicSessions(),
        occupancyReport()
      ]);
      setRooms(roomPage.rooms);
      setRoomCounts(roomPage.counts ?? null);
      setRates(rateRows);
      setSessions(sessionRows);
      setOccupancy(occupancyRows.rooms ?? []);
      try {
        const nest = await getOccupancyRooms();
        setNests((nest.rooms ?? []).filter((room) => Array.isArray(room.beds)));
      } catch {
        setNests([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load rooms.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [submittedSearch, statusFilter, genderFilter]);

  const occupancyByCode = useMemo(() => new Map(occupancy.map((item) => [item.room_code, item])), [occupancy]);
  const nestsById = useMemo(() => new Map(nests.map((room) => [room.id, room])), [nests]);
  const totals = useMemo(() => ({
    rooms: roomCounts?.total ?? rooms.length,
    usable: roomCounts?.usableBeds ?? occupancy.reduce((sum, item) => sum + Number(item.active_bed_count ?? 0), 0),
    occupied: roomCounts?.occupiedBeds ?? occupancy.reduce((sum, item) => sum + Number(item.occupied_bed_count ?? 0), 0)
  }), [occupancy, roomCounts, rooms.length]);

  async function openRoom(room: Room) {
    setSelected(room);
    const [detail, bedRows, allocationRows] = await Promise.all([getRoom(room.id), listRoomBeds(room.id), listAllocations()]);
    const roomAllocations = allocationRows.filter((allocation) => bedRows.some((bed) => bed.id === allocation.bed_id));
    const residentEntries = await Promise.all(Array.from(new Set(roomAllocations.map((allocation) => allocation.resident_id))).map(async (id) => [id, await getResident(id)] as const));
    setSelected(detail);
    setBeds(bedRows);
    setAllocations(roomAllocations);
    setResidentsById(new Map(residentEntries));
  }

  async function refreshSelected() {
    if (selected) await openRoom(selected);
    await load();
  }

  async function withSave(action: () => Promise<void>) {
    setSaving(true); setFormError(null);
    try { await action(); }
    catch (err) { setFormError(err instanceof Error ? err.message : "Request failed."); }
    finally { setSaving(false); }
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setSubmittedSearch(search.trim());
  }

  const selectedRates = selected ? rates.filter((rate) => rate.room_id === selected.id) : [];
  const selectedOccupancy = selected ? occupancyByCode.get(selected.room_code) : undefined;
  const activeBedCount = beds.filter((bed) => bed.status !== "archived").length;
  const bedCapacityReason = selected && activeBedCount >= selected.capacity ? "The configured capacity has already been reached. The backend also enforces this rule." : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Rooms & Beds" eyebrow="Admin" description="Manage hostel rooms, bed inventory, gender policies and rates." />
        {canWrite ? <button type="button" onClick={() => setRoomFormOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90"><Plus className="h-4 w-4" /> Create Room</button> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-4"><StatCard label="Rooms" value={totals.rooms} /><StatCard label="Usable Beds" value={totals.usable} /><StatCard label="Occupied Beds" value={totals.occupied} /><StatCard label="Available Beds" value={Math.max(totals.usable - totals.occupied, 0)} tone="success" /></div>
      <section className="rounded-token border border-border bg-surface p-4">
        <form onSubmit={submitSearch} className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <div className="flex-1"><label htmlFor="room-search" className="block text-sm font-medium">Search rooms</label><div className="mt-1 flex rounded-md border border-border bg-white"><Search className="ml-3 mt-2.5 h-4 w-4 text-text-secondary" /><input id="room-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Room code or name" className="min-w-0 flex-1 rounded-md px-3 py-2 text-sm outline-none" /></div></div>
          <label className="text-sm font-medium">Status<select aria-label="Room status filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 rounded-md border border-border bg-white px-3 py-2">{statuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : formatStatus(status)}</option>)}</select></label>
          <label className="text-sm font-medium">Gender<select aria-label="Gender policy filter" value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)} className="mt-1 rounded-md border border-border bg-white px-3 py-2">{genders.map((gender) => <option key={gender} value={gender}>{gender === "all" ? "All policies" : formatStatus(gender)}</option>)}</select></label>
          <button type="submit" className="rounded-md border border-border bg-muted px-4 py-2 text-sm font-semibold">Search</button>
        </form>
        <p className="mt-2 text-xs text-text-secondary">Search, status, and gender policy run on the server. Bed totals come from the full inventory, not this page.</p>
      </section>
      {error ? <ErrorState message={error} /> : null}
      {loading ? <LoadingState label="Loading rooms..." /> : rooms.length ? <RoomsTable rooms={rooms} occupancyByCode={occupancyByCode} nestsById={nestsById} rates={rates} onView={(room) => void openRoom(room)} /> : <EmptyState title="No matching rooms" message="No rooms match the current filters." />}
      <ConfirmDialog open={Boolean(selected)} title="Room Management" onClose={() => setSelected(null)}>{selected ? <RoomDetail room={selected} occupancy={selectedOccupancy} beds={beds} allocations={allocations} residentsById={residentsById} rates={selectedRates} sessions={sessions} canWrite={canWrite} onAddBed={() => setBedFormOpen(true)} onBedStatus={(bed, status) => setConfirm({ title: status === "maintenance" ? `Take ${bed.bed_code} out of service?` : `Return ${bed.bed_code} to service?`, description: status === "maintenance" ? "This bed will no longer be available for new allocations." : undefined, action: () => withSave(async () => { await updateBedStatus(bed.id, status); await refreshSelected(); setConfirm(null); }) })} onAddRate={() => setRateFormOpen(true)} onRateStatus={(rate, status) => setConfirm({ title: `Mark ${rate.rate_code} ${formatStatus(status)}?`, action: () => withSave(async () => { await updateRoomRateStatus(rate.id, status); await refreshSelected(); setConfirm(null); }) })} onRoomStatus={(status) => setConfirm({ title: status === "maintenance" ? "Take room out of service?" : "Return room to service?", description: status === "maintenance" ? "This room will no longer be available for new allocations." : undefined, action: () => withSave(async () => { await updateRoomStatus(selected.id, status); await refreshSelected(); setConfirm(null); }) })} onChangeCapacity={() => { setFormError(null); setCapacityFormOpen(true); }} /> : null}</ConfirmDialog>
      <RoomFormDialog open={roomFormOpen} saving={saving} error={formError} onClose={() => setRoomFormOpen(false)} onCreate={(input) => void withSave(async () => { await createRoom(input); setRoomFormOpen(false); await load(); })} />
      <BedFormDialog open={bedFormOpen} saving={saving} error={formError} disabledReason={bedCapacityReason} onClose={() => setBedFormOpen(false)} onCreate={(input) => selected ? void withSave(async () => { await createBed({ roomId: selected.id, ...input }); setBedFormOpen(false); await refreshSelected(); }) : undefined} />
      <RoomRateDialog open={rateFormOpen} sessions={sessions} saving={saving} error={formError} onClose={() => setRateFormOpen(false)} onCreate={(input) => selected ? void withSave(async () => { await createRoomRate({ roomId: selected.id, ...input }); setRateFormOpen(false); await refreshSelected(); }) : undefined} />
      {selected ? <CapacityChangeDialog open={capacityFormOpen} currentCapacity={selected.capacity} occupied={Number(selectedOccupancy?.occupied_bed_count ?? allocations.filter((allocation) => allocation.status === "active").length)} usableBeds={Number(selectedOccupancy?.active_bed_count ?? beds.filter((bed) => bed.status === "available").length)} nonArchivedBeds={beds.filter((bed) => bed.status !== "archived").length} saving={saving} error={formError} onClose={() => setCapacityFormOpen(false)} onSubmit={(input) => void withSave(async () => { await updateRoomCapacity(selected.id, input); setCapacityFormOpen(false); await refreshSelected(); })} /> : null}
      <ConfirmDialog open={Boolean(confirm)} title={confirm?.title ?? "Confirm change"} description={confirm?.description} onClose={() => setConfirm(null)}>{formError ? <p role="alert" className="mb-3 text-sm font-medium text-danger">{formError}</p> : null}<div className="flex justify-end gap-2"><button type="button" onClick={() => setConfirm(null)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button><button type="button" disabled={saving} onClick={() => void confirm?.action()} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm</button></div></ConfirmDialog>
    </div>
  );
}
