import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listActivity, markActivityRead, type ActivityView, type StaffTaskItem } from "../../api/activity";
import { ActivityItem } from "../../design-system/react/ActivityItem";
import { EmptyState, ErrorState, LoadingState } from "../../design-system/react/States";
import { formatDateTime, formatStatus } from "../../utils/format";

const pageSize = 20;
const views: Array<{ id: ActivityView; label: string }> = [
  { id: "action_required", label: "Action required" },
  { id: "all", label: "All activity" },
  { id: "completed", label: "Completed" }
];

export function ActivityCentre({ onCollapse }: { onCollapse?: () => void }) {
  const navigate = useNavigate();
  const [view, setView] = useState<ActivityView>("action_required");
  const [items, setItems] = useState<StaffTaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    listActivity({ view, limit: pageSize, offset: 0 })
      .then((page) => {
        if (!alive) return;
        setItems(page.items);
        setTotal(page.pagination.total);
        setOffset(page.items.length);
      })
      .catch((err: unknown) => { if (alive) setError(err instanceof Error ? err.message : "Unable to load activity."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [view]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = await listActivity({ view, limit: pageSize, offset });
      setItems((current) => [...current, ...page.items]);
      setTotal(page.pagination.total);
      setOffset((current) => current + page.items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load more activity.");
    } finally {
      setLoadingMore(false);
    }
  }

  function openItem(item: StaffTaskItem) {
    void markActivityRead(item.id).catch(() => undefined);
    setItems((current) => current.map((row) => row.id === item.id ? { ...row, unread: false } : row));
    navigate(item.href);
  }

  const maintenance = items.filter((item) => item.category === "maintenance");
  const general = items.filter((item) => item.category !== "maintenance");

  return (
    <section className="km-feed" aria-label="Activity and action centre" data-testid="activity-centre">
      <div className="km-feed__head">
        <h2>Recent activities</h2>
        {onCollapse ? <button type="button" className="km-feed__collapse" onClick={onCollapse} aria-expanded="true">Collapse</button> : null}
      </div>
      <div className="km-tabs" role="tablist" aria-label="Activity views">
        {views.map((entry, index) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`activity-tab-${entry.id}`}
            aria-selected={view === entry.id}
            aria-controls={`activity-panel-${entry.id}`}
            tabIndex={view === entry.id ? 0 : -1}
            className={view === entry.id ? "is-selected" : undefined}
            onClick={() => setView(entry.id)}
            onKeyDown={(event) => {
              const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!delta) return;
              event.preventDefault();
              const next = views[(index + delta + views.length) % views.length];
              setView(next.id);
              document.getElementById(`activity-tab-${next.id}`)?.focus();
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {loading ? <LoadingState label="Loading activity" /> : null}
      {error ? <ErrorState title="Activity is unavailable" message={error} /> : null}
      {!loading && !error && !items.length ? <EmptyState title="Nothing in this view" message="Open work will appear here." /> : null}
      {!loading && !error ? <div role="tabpanel" id={`activity-panel-${view}`} aria-labelledby={`activity-tab-${view}`}><FeedList items={general} onOpen={openItem} /></div> : null}
      {!loading && !error && maintenance.length ? (
        <div className="km-feed__group">
          <h3>Maintenance requests <Bell className="km-feed__bell-icon" aria-hidden="true" /></h3>
          <FeedList items={maintenance} onOpen={openItem} />
        </div>
      ) : null}
      {!loading && items.length < total ? (
        <button type="button" className="km-feed__more" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      ) : null}
    </section>
  );
}

function FeedList({ items, onOpen }: { items: StaffTaskItem[]; onOpen: (item: StaffTaskItem) => void }) {
  if (!items.length) return null;
  return (
    <div className="km-feed__list">
      {items.map((item) => (
        <ActivityItem
          key={item.id}
          compact
          urgent={item.priority === "urgent"}
          title={item.title}
          detail={[item.unavailableReason ?? formatStatus(item.category), item.updatedAt ? formatDateTime(item.updatedAt) : null].filter(Boolean).join(" · ")}
          meta={item.detail ?? undefined}
          unread={item.unread}
          unresolved={item.unresolved}
          onClick={() => onOpen(item)}
        />
      ))}
    </div>
  );
}
