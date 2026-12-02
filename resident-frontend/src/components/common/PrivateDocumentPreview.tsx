import { useEffect, useRef, useState } from "react";

type Download = { blob: Blob; filename: string; contentType?: string };
/** Authenticated transfer only: no public storage URL or HTML preview. */
export function PrivateDocumentPreview({
  label,
  load,
}: {
  label: string;
  load: () => Promise<Download>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [file, setFile] = useState<{
    url: string;
    type: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      if (file) URL.revokeObjectURL(file.url);
    },
    [file],
  );
  async function open() {
    setBusy(true);
    setError(null);
    try {
      const result = await load();
      const type = result.contentType ?? result.blob.type;
      if (
        !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(
          type,
        )
      )
        throw new Error("Preview is unavailable for this file type.");
      setFile({
        url: URL.createObjectURL(new Blob([result.blob], { type })),
        type,
        name: result.filename,
      });
      dialog.current?.showModal();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to preview document.");
    } finally {
      setBusy(false);
    }
  }
  function close() {
    dialog.current?.close();
    setFile(null);
    opener.current?.focus();
  }
  return (
    <>
      <button
        ref={opener}
        type="button"
        className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-semibold text-primary"
        disabled={busy}
        onClick={() => void open()}
      >
        {busy ? "Loading preview…" : `View ${label}`}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <dialog
        ref={dialog}
        aria-label={`${label} preview`}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              "button,a[href],iframe",
            ),
          );
          const first = items[0],
            last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onCancel={close}
        onClose={() => {
          setFile(null);
          opener.current?.focus();
        }}
        className="m-auto max-h-[90dvh] w-[min(850px,94vw)] rounded-2xl border-0 bg-white p-0 backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <h2 className="font-semibold">{label}</h2>
          <button
            type="button"
            onClick={close}
            className="rounded-lg px-3 py-2"
          >
            Close preview
          </button>
        </div>
        <div className="max-h-[65dvh] overflow-auto p-4">
          {file?.type.startsWith("image/") ? (
            <img
              src={file.url}
              alt={label}
              className="mx-auto max-h-[60dvh] max-w-full object-contain"
            />
          ) : file ? (
            <iframe
              title={label}
              src={file.url}
              sandbox=""
              referrerPolicy="no-referrer"
              className="h-[60dvh] w-full border-0"
            />
          ) : null}
        </div>
        {file ? (
          <div className="border-t p-4 text-right">
            <a
              href={file.url}
              download={file.name}
              className="font-semibold text-primary"
            >
              Download {label}
            </a>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
