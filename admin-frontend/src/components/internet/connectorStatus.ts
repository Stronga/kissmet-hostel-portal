import type { ConnectorPresence, ConnectorStatus, ConnectorStatusEntry } from "../../types/api";

export const ONLINE_AGE_SECONDS = 120;

export function connectorPresence(ageSeconds: number | null | undefined, staleAfterSeconds: number): ConnectorPresence {
  if (ageSeconds == null || !Number.isFinite(ageSeconds)) return "offline";
  if (ageSeconds < ONLINE_AGE_SECONDS) return "online";
  if (ageSeconds <= staleAfterSeconds) return "stale";
  return "offline";
}

export function primaryConnector(status: ConnectorStatus | null): ConnectorStatusEntry | null {
  // Defensive: a malformed or partial payload (no `connectors` array) must render "offline", not crash the page.
  const list: unknown = status?.connectors;
  return Array.isArray(list) ? (list[0] as ConnectorStatusEntry | undefined) ?? null : null;
}

export function formatAge(ageSeconds: number): string {
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const minutes = Math.floor(ageSeconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function integrationState(
  status: { configured: boolean; connectors?: unknown } | null,
  connector: { connectorStatus?: string; routerosStatus?: string } | null,
  presence: string,
  loading: boolean,
  error: string | null
) {
  if (loading && !status && !error) return { label: "Checking connector", tone: "neutral" as const };
  if (error || !status) return { label: "Status unavailable", tone: "warn" as const };
  if (!status.configured) return { label: "Not configured", tone: "neutral" as const };
  if (!connector) return { label: "Awaiting connection", tone: "neutral" as const };
  const degraded = presence === "online" && (connector.connectorStatus !== "ok" || connector.routerosStatus !== "ok");
  if (degraded) return { label: "Degraded", tone: "warn" as const };
  if (presence === "online") return { label: "Connected", tone: "ok" as const };
  return { label: "Connector offline", tone: "warn" as const };
}

export function presenceLabel(presence: ConnectorPresence): string {
  if (presence === "online") return "Online";
  if (presence === "stale") return "Stale";
  return "Offline";
}
