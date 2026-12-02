import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { getCommandCentre } from "../../api/dashboard";
import { getConnectorStatus } from "../../api/internetAccess";
import { useAuth } from "../../auth/AuthContext";
import { hasPermission } from "../../auth/permissions";
import { Drawer } from "../../design-system/react/Drawer";
import { connectorPresence, primaryConnector } from "../internet/connectorStatus";
import { integrationState } from "../internet/connectorStatus";
import { Sidebar, type NavBadges } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell() {
  const location=useLocation();
  const contentRef=useRef<HTMLElement>(null);
  useEffect(()=>{if(contentRef.current)contentRef.current.scrollTop=0;},[location.pathname]);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [badges, setBadges] = useState<NavBadges>({});
  const { user } = useAuth();
  const role = user?.role ?? "resident";

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      const next: NavBadges = {};
      try {
        const centre = await getCommandCentre();
        if (centre.summary.totalResidents != null) next["/residents"] = String(centre.summary.totalResidents);
        if (centre.summary.applicants != null) next["/applications"] = String(centre.summary.applicants);
        if (centre.summary.occupancyPercentage != null) next["/rooms"] = `${centre.summary.occupancyPercentage}%`;
        if ((centre.actionable.paymentsAwaitingVerification ?? 0) > 0) next["/payments"] = `${centre.actionable.paymentsAwaitingVerification} to verify`;
        if ((centre.actionable.urgentMaintenance ?? 0) > 0) next["/maintenance"] = `${centre.actionable.urgentMaintenance} urgent`;
      } catch { /* badges stay empty when the command centre is unavailable */ }
      if (hasPermission(user.role, "internet:read")) {
        try {
          const status = await getConnectorStatus();
          const connector = primaryConnector(status);
          const presence = connector ? connectorPresence(connector.ageSeconds, status.staleAfterSeconds ?? 180) : "offline";
          next["/internet-access"] = integrationState(status, connector, presence, false, null).label;
        } catch { /* internet badge is optional */ }
      }
      if (alive) setBadges(next);
    };
    void load();
    return () => { alive = false; };
  }, [user]);

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-[#F8FAFB] text-slate-800 antialiased">
      <Topbar collapsed={collapsed} onToggleCollapsed={() => setCollapsed((value) => !value)} onMenuClick={() => setOpen(true)} />
      <div className="relative flex min-h-0 flex-1">
        <aside className={`hidden shrink-0 border-r border-slate-200/90 bg-white md:flex ${collapsed ? "w-[4.5rem]" : "w-64"}`}>
          <Sidebar role={role} collapsed={collapsed} badges={badges} />
        </aside>
        <Drawer className="md:hidden" open={open} side="left" title="Admin navigation" onClose={() => setOpen(false)}>
          <Sidebar role={role} badges={badges} onNavigate={() => setOpen(false)} />
        </Drawer>
        <main ref={contentRef} className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="km-module">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
