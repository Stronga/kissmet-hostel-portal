import { useEffect, useState, type ReactNode } from "react";
import { API_BASE_URL } from "../api/client";

const message = "Kissmet is temporarily unavailable for scheduled maintenance. Please try again shortly.";
/** One operational screen; the portal's normal layout and visual identity are unchanged. */
export function MaintenanceNotice({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let live = true;
    const announce = () => { if (live) setActive(true); };
    async function check() {
      try {
        const response = await fetch(`${API_BASE_URL}/maintenance/status`, { headers: { Accept: "application/json" }, cache: "no-store", credentials: "include" });
        if (!response.ok) return;
        const value = await response.json() as { maintenance?: boolean };
        if (live && typeof value?.maintenance === "boolean") setActive(value.maintenance);
      } catch { /* An unavailable network must not manufacture a maintenance state. */ }
    }
    window.addEventListener("kissmet:maintenance", announce);
    void check();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void check(); }, 15000);
    return () => { live = false; clearInterval(timer); window.removeEventListener("kissmet:maintenance", announce); };
  }, []);
  if (!active) return <>{children}</>;
  return <main className="min-h-screen flex items-center justify-center bg-background p-6"><section role="alert" aria-live="assertive" className="max-w-xl rounded-2xl bg-white p-8 shadow-sm"><p className="font-semibold text-primary">Kissmet Hostel</p><h1 className="mt-3 text-2xl font-semibold">Scheduled maintenance</h1><p className="mt-4 text-text-secondary">{message}</p><p className="mt-3 text-sm text-text-secondary">New submissions are paused. This page checks automatically and will return when service resumes.</p><button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-full bg-primary px-5 py-3 font-semibold text-white">Check again</button></section></main>;
}
