/** Kalendertag in UTC, z. B. '2026-12-18'. */
export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Erster Tag des Monats in UTC, z. B. '2026-12-01'. */
export function monthStartOf(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 7)}-01`;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
