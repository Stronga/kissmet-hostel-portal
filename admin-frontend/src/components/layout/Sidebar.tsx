import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { BrandMark } from "../../design-system/react/BrandMark";
import type { RoleCode } from "../../types/api";
import { navGroups } from "./navigation";

export type NavBadges = Partial<Record<string, string>>;

export function Sidebar({
  role,
  collapsed = false,
  badges = {},
  onNavigate
}: {
  role: RoleCode;
  collapsed?: boolean;
  badges?: NavBadges;
  onNavigate?: () => void;
  onToggleCollapsed?: () => void;
}) {
  const location=useLocation();
  const navRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView?.({block:"nearest"});},[location.pathname]);
  const groups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.roles || item.roles.includes(role))
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className={`flex h-full flex-col justify-between bg-white ${collapsed ? "sidebar-collapsed" : ""}`}>
      <div ref={navRef} className="min-h-0 flex-1 space-y-6 overflow-y-auto p-3.5">
        {groups.map((group) => (
          <div key={group.label}>
            <div className={`mb-2.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-400 ${collapsed ? "sr-only" : ""}`}>{group.label}</div>
            <nav className="space-y-1" aria-label={group.label}>
              {group.items.map((item) => {
                const badge = badges[item.to];
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={item.label}
                    onClick={onNavigate}
                    className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition ${collapsed ? "justify-center px-2" : "justify-between"} ${isActive ? "bg-emerald-800 py-2.5 font-semibold text-white shadow-sm shadow-emerald-900/10" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex min-w-0 items-center gap-3">
                          <item.icon className={`h-4 w-4 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} aria-hidden />
                          <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
                        </span>
                        {!collapsed && badge ? <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${badgeTone(item.to, badge)}`}>{badge}</span> : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
      <div className={`m-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 ${collapsed ? "sr-only" : ""}`}>
        <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium">System Role</span>
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">{roleLabel(role)}</span>
        </div>
        <div className="truncate text-xs text-slate-500">Kissmet Hostels</div>
      </div>
    </div>
  );
}

function roleLabel(role: RoleCode) {
  return role.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function badgeTone(path: string, badge: string) {
  if (path === "/payments") return "border border-amber-200/60 bg-amber-50 text-amber-800";
  if (path === "/maintenance") return "border border-rose-200/60 bg-rose-50 text-rose-700";
  if (path === "/internet-access" && /offline|degraded|unavailable/i.test(badge)) return "bg-amber-50 text-amber-800";
  return "bg-slate-100 text-slate-700";
}
