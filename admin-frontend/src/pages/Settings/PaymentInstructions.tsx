import { useEffect, useState } from "react";
import { apiRequest } from "../../api/client";
type Instruction = {
  method: string;
  title: string;
  instructions: string;
  enabled: number;
};
export function PaymentInstructions({ canWrite }: { canWrite: boolean }) {
  const [items, setItems] = useState<Instruction[]>([]);
  const [method, setMethod] = useState("bank_transfer");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void apiRequest<{ data: Instruction[] }>("/admin/payment-instructions")
      .then((r) => {
        if (Array.isArray(r?.data)) setItems(r.data);
      })
      .catch(() => setMessage("Payment instructions are unavailable."));
  }, []);
  function choose(value: string) {
    setMethod(value);
    const row = items.find((i) => i.method === value);
    setTitle(row?.title ?? "");
    setText(row?.instructions ?? "");
    setEnabled(Boolean(row?.enabled));
    setMessage(null);
  }
  async function save() {
    setBusy(true);
    try {
      await apiRequest(`/admin/payment-instructions/${method}`, {
        method: "PUT",
        body: JSON.stringify({ title, instructions: text, enabled }),
      });
      setItems((old) => [
        ...old.filter((i) => i.method !== method),
        { method, title, instructions: text, enabled: enabled ? 1 : 0 },
      ]);
      setMessage("Payment instructions saved.");
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Unable to save instructions.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl bg-white p-4">
      <h2 className="text-lg font-semibold">External payment instructions</h2>
      <p className="mt-1 text-sm text-text-secondary">
        Enter the approved payment destination and instructions. Residents make
        their transfer externally before submitting evidence.
      </p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="block text-sm font-medium">
          Payment method
          <select
            className="mt-1 block w-full rounded-lg border border-border p-2"
            value={method}
            onChange={(e) => choose(e.target.value)}
          >
            {["bank_transfer", "mobile_money", "cash", "card", "other"].map(
              (m) => (
                <option key={m} value={m}>
                  {m.replace(/_/g, " ")}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Instruction title
          <input
            required
            maxLength={120}
            disabled={!canWrite}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-border p-2"
          />
        </label>
        <label className="block text-sm font-medium">
          Approved instructions
          <textarea
            required
            maxLength={4000}
            rows={4}
            disabled={!canWrite}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-border p-2"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={!canWrite}
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Show these instructions to residents
        </label>
        {canWrite ? (
          <button
            type="submit"
            disabled={busy}
            className="km-btn km-btn--primary"
          >
            Save instructions
          </button>
        ) : null}
        {message ? (
          <p role="status" className="text-sm">
            {message}
          </p>
        ) : null}
      </form>
    </section>
  );
}
