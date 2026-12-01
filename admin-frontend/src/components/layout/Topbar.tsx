import { useEffect, useState } from "react";
import { Bell, KeyRound, LogOut, Menu, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { activityUnreadCount } from "../../api/activity";
import { BrandMark } from "../../design-system/react/BrandMark";
import { useAuth } from "../../auth/AuthContext";
import { formatStatus } from "../../utils/format";

export function Topbar({
  collapsed,
  onToggleCollapsed,
  onMenuClick
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onMenuClick: () => void;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!user) return;
    let alive = true;
    activityUnreadCount().then((count) => { if (alive) setUnread(count); }).catch(() => { if (alive) setUnread(0); });
    return () => { alive = false; };
  }, [user]);
  const initials = (user?.displayName ?? "Staff").split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "S";

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/90 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)] sm:px-6">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <button type="button" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 md:hidden" onClick={onMenuClick} aria-label="Open sidebar menu">
          <Menu className="h-5 w-5" />
        </button>
        <button type="button" className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none md:flex" onClick={onToggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed}>
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark height={36} className="h-9 w-9 shrink-0 rounded-lg object-contain" alt="Kissmet" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-slate-900">Kissmet</span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Admin Portal</span>
            </div>
            <p className="truncate text-xs font-medium text-slate-500">Hostel administration</p>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 sm:gap-4">
        <form className="relative hidden items-center lg:flex" onSubmit={(event) => { event.preventDefault(); navigate(`/residents?search=${encodeURIComponent(query.trim())}`); }}>
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" aria-hidden />
          <input aria-label="Search residents, rooms, IDs" value={query} onChange={(event) => setQuery(event.target.value)} className="w-64 rounded-lg border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700" placeholder="Search residents, rooms, IDs..." />
        </form>
        <div className="hidden items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/80 px-2.5 py-1 text-xs font-medium text-amber-900 sm:flex">
          <span className={`h-2 w-2 rounded-full bg-amber-500 ${unread > 0 ? "animate-pulse" : ""}`} />
          <span>{unread} action items pending</span>
        </div>
        <Link to="/dashboard" className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell className="h-5 w-5" />
          {unread > 0 ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" /> : null}
        </Link>
        <div className="flex items-center gap-2 border-l border-slate-200 pl-2 sm:gap-3 sm:pl-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 ring-2 ring-emerald-700/20" aria-hidden>{initials}</div>
          <div className="hidden text-left leading-tight md:block">
            <div className="text-xs font-bold text-slate-800">{user?.displayName ?? "Staff"}</div>
            <div className="text-xs font-medium text-slate-500">{formatStatus(user?.role)}</div>
          </div>
          <Link to="/change-password" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Change password" title="Change password"><KeyRound className="h-4 w-4" /></Link>
          <button type="button" onClick={() => void logout()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Log out"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </header>
  );
}
