export function ok<T>(data: T) {
  return { ok: true, data };
}

export function listOk<T>(items: T[], pagination: { limit: number; offset: number; total?: number }, extra?: { counts?: Record<string, number> }) {
  return { ok: true, data: items, pagination, ...(extra?.counts ? { counts: extra.counts } : {}) };
}

export function error(message: string, code = "bad_request") {
  return { ok: false, error: { code, message } };
}
