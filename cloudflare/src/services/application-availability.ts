import type { AdminRepository } from "../repositories/admin.repository";

export type ApplicationAvailabilityStatus = "open" | "closed" | "upcoming";

export interface ApplicationAvailability {
  status: ApplicationAvailabilityStatus;
  note: string | null;
  opensOn: string | null;
  canStart: boolean;
}

const STATUSES = new Set<ApplicationAvailabilityStatus>(["open", "closed", "upcoming"]);

/** Hostel dates are Africa/Accra, which is UTC year-round. */
export function hostelToday(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function effectiveAvailability(input: {
  status?: string | null;
  note?: string | null;
  opensOn?: string | null;
}, today = hostelToday()): ApplicationAvailability {
  const configured = STATUSES.has(input.status as ApplicationAvailabilityStatus)
    ? input.status as ApplicationAvailabilityStatus
    : "open";
  const opensOn = input.opensOn && /^\d{4}-\d{2}-\d{2}$/.test(input.opensOn) ? input.opensOn : null;
  const status: ApplicationAvailabilityStatus = configured === "upcoming" && opensOn && opensOn <= today ? "open" : configured;
  return {
    status,
    note: input.note?.trim() ? input.note.trim() : null,
    opensOn,
    canStart: status === "open"
  };
}

export async function readApplicationAvailability(repo: AdminRepository, today = hostelToday()): Promise<ApplicationAvailability> {
  const row = await repo.first<{ application_availability?: string | null; application_availability_note?: string | null; application_opens_on?: string | null }>(
    "SELECT application_availability, application_availability_note, application_opens_on FROM system_settings WHERE id = 1"
  );
  return effectiveAvailability({
    status: row?.application_availability ?? "open",
    note: row?.application_availability_note ?? null,
    opensOn: row?.application_opens_on ?? null
  }, today);
}

export function applicationStartError(availability: ApplicationAvailability): string | null {
  if (availability.canStart) return null;
  if (availability.status === "upcoming") {
    return availability.opensOn
      ? `Applications are not open yet. They open on ${availability.opensOn}.`
      : "Applications are not open yet.";
  }
  return availability.note ?? "Applications are closed.";
}
