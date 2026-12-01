import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Drawer } from "../../design-system/react/Drawer";
import { useAuth } from "../../auth/AuthContext";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const role = user?.role ?? "resident";

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <div className={`fixed inset-y-0 left-0 z-30 hidden bg-white lg:block ${collapsed ? "w-[4.5rem]" : "w-[12.5rem]"}`}>
        <Sidebar role={role} collapsed={collapsed} onToggleCollapsed={() => setCollapsed((value) => !value)} />
      </div>
      <Drawer
        className="lg:hidden"
        open={open}
        side="left"
        title="Admin navigation"
        hideTitle
        onClose={() => setOpen(false)}
      >
        <Sidebar role={role} onNavigate={() => setOpen(false)} />
      </Drawer>
      <div className={`min-w-0 ${collapsed ? "lg:pl-[4.5rem]" : "lg:pl-[12.5rem]"}`}>
        <Topbar onMenuClick={() => setOpen(true)} />
        <main className="min-w-0 px-3 py-3 lg:px-4 lg:py-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
