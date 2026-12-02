import { useEffect, useId, useState } from "react";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { listRoomTypes } from "../../api/setup";
import type {
  AcademicSession,
  Application,
  LeasePeriod,
  RateCard,
  Room,
  RoomType,
} from "../../types/api";
import { formatCurrencyMinor } from "../../utils/format";
import { parseMoneyToMinorUnits } from "../../utils/money";

type AgreementInput = {
  leasePeriodId: number;
  roomId?: number | null;
  roomTypeId?: number | null;
  occupancyCapacity: number;
  maintenanceFeeMinor: number;
  agreedAmountMinor: number;
  overrideReason?: string | null;
  startsOn: string;
  endsOn: string;
};
type Props = {
  open: boolean;
  application: Application;
  sessionName?: string;
  sessions?: AcademicSession[];
  leasePeriods: LeasePeriod[];
  rooms: Room[];
  residentGender?: string | null;
  resolvingRate: boolean;
  resolvedRate: RateCard | null;
  rateError: string | null;
  error: string | null;
  saving: boolean;
  onLeasePeriodChange: (id: number | null) => void;
  onRoomChange: (id: number | null) => void;
  onResolveRate: (id: number, occupancy: number) => void;
  onCreate: (input: AgreementInput) => void;
  onClose: () => void;
};
function parse(value: string) {
  try {
    return parseMoneyToMinorUnits(value);
  } catch {
    return null;
  }
}
export function CreateAgreementDialog(props: Props) {
  const {
    open,
    application,
    leasePeriods,
    resolvedRate,
    resolvingRate,
    saving,
  } = props;
  const formId = useId();
  const [periodId, setPeriodId] = useState("");
  const [occupancy, setOccupancy] = useState("");
  const [roomTypeId, setRoomTypeId] = useState("");
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [amount, setAmount] = useState("");
  const [maintenance, setMaintenance] = useState("0.00");
  const [reason, setReason] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const periods = leasePeriods.filter((p) => p.status === "active");
  const period = periods.find((p) => p.id === Number(periodId));
  const matchingRate =
    resolvedRate &&
    Number(resolvedRate.lease_period_id) === Number(periodId) &&
    Number(resolvedRate.occupancy_capacity) === Number(occupancy)
      ? resolvedRate
      : null;
  const agreed = parse(amount);
  const fee = parse(maintenance);
  const total = agreed != null && fee != null ? agreed + fee : null;
  const override =
    matchingRate &&
    agreed != null &&
    agreed !== Number(matchingRate.amount_minor);
  useEffect(() => {
    if (!open) return;
    const selected =
      periods.find((p) => p.id === application.lease_period_id) ?? periods[0];
    setPeriodId(selected ? String(selected.id) : "");
    setOccupancy("");
    setRoomTypeId("");
    setAmount("");
    setMaintenance("0.00");
    setReason("");
    setStartsOn(selected?.starts_on ?? "");
    setEndsOn(selected?.ends_on ?? "");
    props.onRoomChange(null);
    void listRoomTypes()
      .then((rows) =>
        setRoomTypes(
          Array.isArray(rows) ? rows.filter((t) => t.status === "active") : [],
        ),
      )
      .catch(() => setRoomTypes([]));
  }, [open, application.id]);
  useEffect(() => {
    if (!period) return;
    setStartsOn(period.starts_on);
    setEndsOn(period.ends_on);
    props.onLeasePeriodChange(period.id);
  }, [period?.id]);
  useEffect(() => {
    if (period && occupancy) props.onResolveRate(period.id, Number(occupancy));
  }, [period?.id, occupancy]);
  useEffect(() => {
    if (matchingRate)
      setAmount((Number(matchingRate.amount_minor) / 100).toFixed(2));
  }, [matchingRate?.id]);
  const valid = Boolean(
    period &&
      matchingRate &&
      !resolvingRate &&
      agreed != null &&
      agreed > 0 &&
      fee != null &&
      fee >= 0 &&
      total != null &&
      Number.isSafeInteger(total) &&
      startsOn &&
      endsOn &&
      startsOn <= endsOn &&
      (!override || reason.trim()),
  );
  const session =
    props.sessions?.find((s) => s.id === period?.academic_session_id)?.name ??
    (period?.academic_session_id === application.academic_session_id
      ? props.sessionName
      : null);
  return (
    <ConfirmDialog
      open={open}
      title="Create Agreement"
      onClose={props.onClose}
      footer={
        <>
          <button
            type="button"
            disabled={saving}
            className="km-btn km-btn--secondary"
            onClick={props.onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={!valid || saving}
            className="km-btn km-btn--primary"
          >
            {saving ? "Creating…" : "Save Agreement"}
          </button>
        </>
      }
    >
      <form
        id={formId}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && period && agreed != null && fee != null)
            props.onCreate({
              leasePeriodId: period.id,
              roomId: null,
              roomTypeId: roomTypeId ? Number(roomTypeId) : null,
              occupancyCapacity: Number(occupancy),
              agreedAmountMinor: agreed,
              maintenanceFeeMinor: fee,
              overrideReason: override ? reason.trim() : null,
              startsOn,
              endsOn,
            });
        }}
      >
        <div className="rounded-xl bg-muted p-3 text-sm">
          <strong>Accommodation request</strong>
          <p className="mt-1">{props.sessionName ?? "Management agreement"}</p>
        </div>
        <label className="block text-sm font-medium">
          Lease Period
          <select
            value={periodId}
            onChange={(e) => {
              setPeriodId(e.target.value);
              setAmount("");
            }}
            className="mt-1 block w-full rounded-lg border border-border p-2"
            required
          >
            <option value="">Choose a lease period</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-text-secondary">
          {period?.kind !== "academic_calendar"
            ? "Academic Session not required"
            : (session ?? "Academic session not linked")}
        </p>
        {roomTypes.length ? (
          <label className="block text-sm font-medium">
            Approved room type
            <select
              className="mt-1 block w-full rounded-lg border border-border p-2"
              value={roomTypeId}
              onChange={(e) => setRoomTypeId(e.target.value)}
            >
              <option value="">Not selected</option>
              {roomTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-text-secondary">
            Room types have not been configured.
          </p>
        )}
        <label className="block text-sm font-medium">
          Occupancy category
          <select
            value={occupancy}
            onChange={(e) => {
              setOccupancy(e.target.value);
              setAmount("");
            }}
            required
            className="mt-1 block w-full rounded-lg border border-border p-2"
          >
            <option value="">Select occupancy</option>
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n} person{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Starts on
            <input
              type="date"
              required
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-border p-2"
            />
          </label>
          <label className="text-sm font-medium">
            Ends on
            <input
              type="date"
              required
              min={startsOn}
              value={endsOn}
              onChange={(e) => setEndsOn(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-border p-2"
            />
          </label>
        </div>
        <div className="rounded-xl bg-muted p-3 text-sm">
          {resolvingRate
            ? "Loading rate…"
            : matchingRate
              ? `${matchingRate.rate_code}: ${formatCurrencyMinor(matchingRate.amount_minor, matchingRate.currency)}`
              : (props.rateError ??
                "Choose a lease period and occupancy to view the rate.")}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Agreed accommodation (GHS)
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              inputMode="decimal"
              className="mt-1 block w-full rounded-lg border border-border p-2"
            />
          </label>
          <label className="text-sm font-medium">
            Maintenance fee (GHS)
            <input
              value={maintenance}
              onChange={(e) => setMaintenance(e.target.value)}
              required
              inputMode="decimal"
              className="mt-1 block w-full rounded-lg border border-border p-2"
            />
          </label>
        </div>
        {(amount && agreed == null) || (maintenance && fee == null) ? (
          <p role="alert" className="text-sm text-danger">
            Enter GHS amounts with no more than two decimal places.
          </p>
        ) : null}
        {override ? (
          <label className="block text-sm font-medium">
            Override reason
            <textarea
              required
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-border p-2"
            />
          </label>
        ) : null}
        <div className="flex justify-between rounded-xl bg-muted p-4">
          <strong>Total payable</strong>
          <strong>
            {total == null ? "—" : formatCurrencyMinor(total, "GHS")}
          </strong>
        </div>
        <p className="text-sm text-text-secondary">
          Physical room and bed assignment happens later.
        </p>
        {props.error ? (
          <p role="alert" className="text-sm text-danger">
            {props.error}
          </p>
        ) : null}
      </form>
    </ConfirmDialog>
  );
}
