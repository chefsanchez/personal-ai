import { HttpError } from './http';

/**
 * Einfaches Festfenster-Limit in D1. Zählt atomar hoch und lehnt ab,
 * sobald `limit` Anfragen im aktuellen Fenster überschritten sind.
 */
export async function rateLimit(db: D1Database, key: string, limit: number, windowMs: number, now: number): Promise<void> {
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
       RETURNING count`,
    )
    .bind(key, windowStart)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > limit) {
    throw new HttpError(429, 'Zu viele Anfragen. Bitte kurz warten.', 'RATE_LIMITED');
  }
}

/** Alte Fenster aufräumen (läuft gelegentlich im Hintergrund). */
export async function pruneRateLimits(db: D1Database, now: number): Promise<void> {
  await db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 24 * 3600_000).run();
}
