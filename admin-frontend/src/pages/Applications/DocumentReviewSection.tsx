import { useState } from "react";
import type { IdentityDocument } from "../../types/api";
import {
  decideIdentityDocument,
  downloadIdentityDocument,
  identityDocumentHistory,
} from "../../api/applications";
import { useAuth } from "../../auth/AuthContext";
import { hasPermission } from "../../auth/permissions";
import { PrivateDocumentPreview } from "../../components/common/PrivateDocumentPreview";
import { formatDateTime } from "../../utils/format";

function DocumentCard({
  document,
  onChanged,
}: {
  document: IdentityDocument;
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Awaited<
    ReturnType<typeof identityDocumentHistory>
  > | null>(null);
  const label =
    document.document_type === "ghana_card" ? "Ghana Card" : "Student Card";
  const canDecide =
    hasPermission(user?.role, "document:write") &&
    (document.document_type !== "ghana_card" ||
      hasPermission(user?.role, "document:ghana_card"));
  async function decide(status: "verified" | "rejected") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await decideIdentityDocument(document.id, status, reason);
      setRejecting(false);
      setReason("");
      setHistory(await identityDocumentHistory(document.id));
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to record decision.");
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    try {
      const f = await downloadIdentityDocument(document.id);
      const url = URL.createObjectURL(f.blob);
      const a = window.document.createElement("a");
      a.href = url;
      a.download = f.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(
        e instanceof Error && e.message === "Forbidden"
          ? "You do not have permission to download this document."
          : e instanceof Error
            ? e.message
            : "Download failed.",
      );
    }
  }
  return (
    <article className="rounded-xl bg-[#f5f7f6] p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">{label}</h4>
        <span className="rounded-full bg-white px-2 py-1 text-xs">
          {document.status === "uploaded"
            ? "Awaiting verification"
            : document.status}
        </span>
      </div>
      <div className="my-3 grid min-h-24 place-items-center rounded-lg bg-[#e7eeeb] text-text-secondary">
        <span>
          {document.content_type === "application/pdf"
            ? "PDF document"
            : "Identity image"}
        </span>
      </div>
      <p className="break-words text-sm">
        {document.original_filename ?? "Uploaded document"}
      </p>
      {document.last_accessed_at ? (
        <p className="mt-1 text-xs text-text-secondary">
          Last accessed {formatDateTime(document.last_accessed_at)}
          {document.last_accessed_by ? ` by ${document.last_accessed_by}` : ""}
        </p>
      ) : null}
      {document.reviewer_name ? (
        <p className="mt-1 text-xs text-text-secondary">
          {document.reviewer_name} · {formatDateTime(document.verified_at)}
        </p>
      ) : null}
      {document.rejection_reason ? (
        <p className="mt-2 text-sm text-danger">{document.rejection_reason}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <PrivateDocumentPreview
          label={label}
          load={() => downloadIdentityDocument(document.id)}
        />
        <button
          type="button"
          className="km-btn km-btn--secondary"
          onClick={() => void download()}
        >
          Download
        </button>
      </div>
      {canDecide ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || document.status === "verified"}
            onClick={() => void decide("verified")}
            className="km-btn km-btn--primary"
          >
            Verify {label}
          </button>
          <button
            type="button"
            disabled={busy || document.status === "rejected"}
            onClick={() => setRejecting((v) => !v)}
            className="km-btn km-btn--secondary"
          >
            Reject {label}
          </button>
        </div>
      ) : null}
      {rejecting ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) void decide("rejected");
          }}
        >
          <label className="block text-sm">
            Rejection reason
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              className="mt-1 w-full rounded-lg border border-border p-2"
            />
          </label>
          <button
            type="submit"
            disabled={busy || !reason.trim()}
            className="km-btn km-btn--primary"
          >
            Send replacement request
          </button>
        </form>
      ) : null}
      <button
        type="button"
        className="mt-3 text-sm font-semibold text-primary"
        onClick={() =>
          void identityDocumentHistory(document.id)
            .then(setHistory)
            .catch(() => setError("Unable to load review history."))
        }
      >
        Verification history
      </button>
      {history ? (
        <ul className="mt-2 space-y-2 text-xs">
          {history.map((h) => (
            <li key={h.id}>
              {h.status} · {h.reviewer_name} · {formatDateTime(h.created_at)}
              {h.reason ? ` — ${h.reason}` : ""}
            </li>
          ))}
          {history.length === 0 ? <li>No decisions recorded yet.</li> : null}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </article>
  );
}
export function DocumentReviewSection({
  documents,
  hasRestrictedDocuments,
  onChanged,
}: {
  documents: IdentityDocument[];
  hasRestrictedDocuments?: boolean;
  onChanged?: () => void;
}) {
  return (
    <div>
      {hasRestrictedDocuments ? (
        <p className="mb-3 text-sm">
          An authorized staff member must review the restricted identity
          document.
        </p>
      ) : null}
      {!documents.length && !hasRestrictedDocuments ? (
        <p className="text-sm text-text-secondary">
          No identity documents uploaded yet.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {documents.map((document) => (
          <DocumentCard
            key={document.id}
            document={document}
            onChanged={onChanged}
          />
        ))}
      </div>
      <p className="mt-3 text-xs text-text-secondary">
        {documents.filter((d) => d.status === "verified").length} of{" "}
        {documents.length} verified
      </p>
    </div>
  );
}
