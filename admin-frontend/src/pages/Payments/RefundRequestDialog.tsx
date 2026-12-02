import { FormEvent, useEffect, useState } from "react";
import { paymentRefunds } from "../../api/refunds";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import type { Payment } from "../../types/api";
import { formatCurrencyMinor } from "../../utils/format";

/**
 * Refund request (milestone 2): a request only. A different authorized staff member approves it on
 * the Refunds page, and the payout (method + reference) is recorded there; that is when net verified
 * payments drop, a credit note is issued, and (on a full refund) the receipt is voided.
 */
export function RefundRequestDialog({ open, payment, saving, error, canRequestException = false, onSubmit, onClose }: { open: boolean; payment: Payment | null; saving: boolean; error: string | null; canRequestException?: boolean; onSubmit: (input: { amountMinor?: number; reason: string; exceptional?: boolean }) => void; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [exceptional, setExceptional] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cap, setCap] = useState<number | null>(null);
  const [protectedFee, setProtectedFee] = useState(0);
  useEffect(() => {
    if (!open || !payment) return;
    let alive = true;
    paymentRefunds(payment.id).then((data) => {
      if (!alive) return;
      setCap(data.refundable.refundableMinor);
      setProtectedFee(Number(data.refundable.maintenanceFeeMinor ?? 0));
    }).catch(() => { if (alive) { setCap(null); setProtectedFee(0); } });
    return () => { alive = false; };
  }, [open, payment?.id]);
  const remaining = cap ?? (payment ? payment.amount_minor - Number(payment.refunded_amount_minor ?? 0) : 0);
  function submit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (!reason.trim()) return;
    let amountMinor: number | undefined;
    if (amount.trim()) {
      const parsed = Math.round(Number(amount) * 100);
      if (!Number.isFinite(parsed) || parsed <= 0) { setLocalError("Enter a positive amount, or leave it empty for a full refund."); return; }
      amountMinor = parsed;
    }
    onSubmit({ amountMinor, reason: reason.trim(), exceptional: exceptional || undefined });
  }
  return (
    <ConfirmDialog open={open} title="Request refund" description={`A different staff member must approve this request before the payout is recorded. Refundable now: up to ${formatCurrencyMinor(remaining, payment?.currency)} (less any open requests).${protectedFee > 0 ? ` The booking maintenance fee of ${formatCurrencyMinor(protectedFee, payment?.currency)} stays protected once.` : ""}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">Refund amount (leave empty for the full remaining amount)<input aria-label="Refund amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-md border border-border px-3 py-2" placeholder="e.g. 250.00" /></label>
        <label className="block text-sm font-medium">Refund reason<textarea aria-label="Refund reason" required value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-md border border-border px-3 py-2" /></label>
        {canRequestException ? <label className="flex items-start gap-2 text-sm"><input aria-label="Exceptional maintenance fee refund" type="checkbox" checked={exceptional} onChange={(event) => setExceptional(event.target.checked)} /> This request includes the protected maintenance fee and needs a separate approval.</label> : null}
        {localError || error ? <p role="alert" className="text-sm font-medium text-danger">{localError ?? error}</p> : null}
        <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={onClose} className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">Cancel</button><button type="submit" disabled={saving || !reason.trim()} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Submit request</button></div>
      </form>
    </ConfirmDialog>
  );
}
