import { Bell } from "lucide-react";
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../api/client";
type Notice = {
  id: number;
  title: string;
  detail: string | null;
  action_label: string;
  href: string;
  created_at: string;
  read_at: string | null;
};
type Feed = { items: Notice[]; unreadCount: number };
type FeedState = {
  feed: Feed;
  error: string | null;
  setError: (message: string | null) => void;
  load: () => Promise<void>;
};
const FeedContext = createContext<FeedState | null>(null);
export function ResidentNotificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [feed, setFeed] = useState<Feed>({ items: [], unreadCount: 0 });
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await apiRequest<{ data: Feed }>("/resident/me/notifications");
      if (
        !r?.data ||
        !Array.isArray(r.data.items) ||
        typeof r.data.unreadCount !== "number"
      )
        throw new Error("Invalid notification response");
      setFeed(r.data);
      setError(null);
    } catch {
      setError("Notifications are temporarily unavailable.");
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60000);
    return () => clearInterval(timer);
  }, [load]);
  return (
    <FeedContext.Provider value={{ feed, error, setError, load }}>
      {children}
    </FeedContext.Provider>
  );
}
export function NotificationCentre() {
  const state = useContext(FeedContext);
  if (!state) throw new Error("Notification provider is required");
  const { feed, error, setError, load } = state;
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  async function openNotice(n: Notice) {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest(`/resident/me/notifications/${n.id}/read`, {
        method: "POST",
      });
      // Server supplies only resident portal paths. Never follow an external href.
      if (
        !/^\/(application|booking|documents|payments|room|maintenance)(\?|$)/.test(
          n.href,
        )
      )
        throw new Error("Unavailable destination");
      dialog.current?.close();
      navigate(n.href);
      await load();
    } catch {
      setError("Unable to open this notification. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-label={`Notifications (${feed.unreadCount} unread)`}
        className="relative rounded-full p-2 text-primary"
        onClick={() => {
          dialog.current?.showModal();
          void load();
        }}
      >
        <Bell size={22} />
        {feed.unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1.5 text-[10px] text-white">
            {feed.unreadCount}
          </span>
        ) : null}
      </button>
      <dialog
        ref={dialog}
        aria-label="Notifications"
        onClose={() => opener.current?.focus()}
        className="m-auto max-h-[85dvh] w-[min(560px,94vw)] rounded-3xl border-0 bg-white p-0 text-text-primary backdrop:bg-black/40"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-white p-5">
          <h2 className="text-lg font-bold">Notifications</h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-full px-3 py-2"
          >
            Close notifications
          </button>
        </header>
        <div className="max-h-[60dvh] overflow-y-auto p-5">
          {error ? <p role="alert">{error}</p> : null}
          <button
            type="button"
            className="mb-4 font-semibold text-primary"
            disabled={busy || feed.unreadCount === 0}
            onClick={() => {
              setBusy(true);
              void apiRequest("/resident/me/notifications/read-all", {
                method: "POST",
              })
                .then(load)
                .catch(() => setError("Unable to mark notifications as read."))
                .finally(() => setBusy(false));
            }}
          >
            Mark all as read
          </button>
          {feed.items.length ? (
            feed.items.map((n) => (
              <article
                key={n.id}
                className={`border-b border-border py-4 ${n.read_at ? "" : "rounded-xl bg-primary/5 px-3"}`}
              >
                <h3 className="font-semibold">{n.title}</h3>
                <p className="mt-1 text-xs text-text-secondary">
                  {n.read_at ? "Read" : "Unread"} ·{" "}
                  {new Date(n.created_at).toLocaleString()}
                </p>
                {n.detail ? <p className="mt-2 text-sm">{n.detail}</p> : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void openNotice(n)}
                  className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  {n.action_label}
                </button>
              </article>
            ))
          ) : !error ? (
            <p>No notifications yet.</p>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
