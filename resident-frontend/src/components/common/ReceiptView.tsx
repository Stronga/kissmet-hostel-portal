import { useRef, useState } from "react";
import {
  formatDateTime,
  formatMoneyMinor,
  statusLabel,
} from "../../utils/format";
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
        : formatMoneyMinor(
            Number(receipt.amount_minor),
            String(receipt.currency ?? "GHS"),
          );
    return [
      ["Receipt", receipt.receipt_number],
      [
        "Resident",
        [receipt.first_name, receipt.middle_name, receipt.last_name]
          .filter(Boolean)
          .join(" "),
      ],
      ["Status", statusLabel(String(receipt.status ?? ""))],
      ["Amount", amount],
      ["Payment reference", receipt.payment_reference],
      ["Booking", receipt.booking_number],
      ["Payment method", statusLabel(String(receipt.method ?? ""))],
      ["Issued", formatDateTime(String(receipt.issued_at ?? ""))],
      ["Verified", formatDateTime(String(receipt.verified_at ?? ""))],
      ["Issued by", receipt.issuing_staff_name],
    ]
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => [String(k), String(v)]);
  }
  function receiptHtml() {
    const escape = (value: string) =>
      value.replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c]!,
      );
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(String(receipt?.receipt_number ?? "Receipt"))} — Kissmet Hostel</title><style>@page{size:A4 portrait;margin:18mm}body{font:15px/1.5 Arial,sans-serif;color:#142526;background:#f5f7f6;margin:0;padding:24px}main{max-width:680px;margin:auto;padding:32px;background:white;border:1px solid #edf0ee;border-radius:12px}header{border-bottom:2px solid #08636a;padding-bottom:20px}h1{font-size:24px;margin:8px 0}dl{display:grid;grid-template-columns:1fr 1fr;gap:20px}dt{font-size:12px;color:#526466}dd{margin:4px 0;font-weight:600;overflow-wrap:anywhere}.void{color:#a11;font-size:28px;font-weight:bold}footer{border-top:1px solid #edf0ee;margin-top:24px;padding-top:16px;color:#526466;font-size:12px}@media(max-width:480px){body{padding:12px}main{padding:18px}dl{grid-template-columns:1fr}}@media print{body{padding:0;background:white}main{border:0;padding:0}.no-print{display:none}}</style><main><header><strong>KISSMET HOSTEL</strong><h1>Payment receipt</h1><p>${escape(String(receipt?.receipt_number ?? ""))}</p>${receipt?.status === "voided" ? '<p class="void">VOID</p>' : ""}</header><dl>${fields()
      .map(
        ([label, value]) =>
          `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`,
      )
      .join(
        "",
      )}</dl><footer>This receipt records a payment verified by Kissmet Hostel. Accommodation confirmation is recorded separately.${receipt?.status === "voided" ? " This receipt has been voided." : ""}</footer><p class="no-print">Use your browser’s Print command to print or save as PDF.</p></main></html>`;
  }
  function download() {
    if (!receipt) return;
    const url = URL.createObjectURL(
      new Blob([receiptHtml()], { type: "text/html;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = String(receipt.receipt_number ?? "receipt") + ".html";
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
          <div>
            <p className="text-xs font-semibold tracking-wide text-primary">
              KISSMET HOSTEL
            </p>
            <h2 className="font-bold">Payment receipt</h2>
          </div>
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
            Download printable receipt
          </button>
        </footer>
      </dialog>
    </>
  );
}
