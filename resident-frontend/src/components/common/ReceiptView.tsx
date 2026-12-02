import { useRef, useState } from "react";
import { apiRequest } from "../../api/client";
export function ReceiptView({ id }: { id: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [receipt, setReceipt] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function open() {
    try {
      const r = await apiRequest<{ data: Record<string, unknown> }>(
        `/resident/me/receipts/${id}`,
      );
      if (!r?.data) throw new Error();
      setReceipt(r.data);
      dialog.current?.showModal();
    } catch {
      setError("Receipt unavailable.");
    }
  }
  function fields(): Array<[string, string]> {
    if (!receipt) return [];
    const amount =
      receipt.amount_minor == null
        ? null
        : `${String(receipt.currency ?? "GHS")} ${(Number(receipt.amount_minor) / 100).toFixed(2)}`;
    return [
      ["Receipt", receipt.receipt_number],
      ["Status", receipt.status],
      ["Amount", amount],
      ["Payment reference", receipt.payment_reference],
      ["Booking", receipt.booking_number],
      ["Payment method", receipt.method],
      ["Issued", receipt.issued_at],
      ["Verified", receipt.verified_at],
      ["Issued by", receipt.issuing_staff_name],
    ]
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => [String(k), String(v)]);
  }
  function download() {
    if (!receipt) return;
    const url = URL.createObjectURL(
      new Blob(
        [
          "Kissmet Hostel — Receipt\n\n" +
            fields()
              .map(([label, value]) => `${label}: ${value}`)
              .join("\n"),
        ],
        { type: "text/plain;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = String(receipt.receipt_number ?? "receipt") + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <button
        type="button"
        className="mt-3 font-semibold text-primary"
        onClick={() => void open()}
      >
        View receipt
      </button>
      {error ? <p role="alert">{error}</p> : null}
      <dialog
        ref={dialog}
        aria-label="Receipt"
        className="m-auto max-h-[85dvh] w-[min(560px,94vw)] rounded-2xl border-0 bg-white p-0 backdrop:bg-black/40"
      >
        <header className="sticky top-0 flex justify-between border-b border-border bg-white p-5">
          <h2 className="font-bold">Kissmet Hostel receipt</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close receipt
          </button>
        </header>
        <dl className="max-h-[60dvh] space-y-3 overflow-y-auto p-5">
          {fields().map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-text-secondary">{label}</dt>
              <dd className="break-words font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <footer className="border-t border-border p-5">
          <button
            type="button"
            onClick={download}
            className="rounded-full bg-primary px-4 py-2 font-semibold text-white"
          >
            Download receipt (text)
          </button>
        </footer>
      </dialog>
    </>
  );
}
