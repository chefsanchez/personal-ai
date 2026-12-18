import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv, SessionUser } from '../types';
import { randomToken, sha256 } from './crypto';
import { HttpError, isHttps } from './http';
import { DAY, HOUR } from './time';

const SESSION_DAYS = 30;
const SESSION_REFRESH_MS = HOUR;

/** Unter HTTPS mit __Host--Präfix: nur eigener Host, nur Secure, Pfad "/". */
export function cookieName(c: Context, base: string): string {
  return isHttps(c) ? `__Host-${base}` : base;
}

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = randomToken(32);
  const now = c.var.deps.now();
  const userAgent = c.req.header('User-Agent')?.slice(0, 200) ?? null;
  await c.env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, user_agent, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(await sha256(token), userId, userAgent, now, now, now + SESSION_DAYS * DAY)
    .run();
  setCookie(c, cookieName(c, 'pa_session'), token, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function endSession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, cookieName(c, 'pa_session'));
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, cookieName(c, 'pa_session'), { path: '/', secure: isHttps(c) });
}

interface SessionRow {
  token_hash: string;
  last_seen_at: number;
  expires_at: number;
  id: string;
  name: string;
  role: 'owner' | 'member';
  learning_opt_in: number;
  daily_message_limit: number | null;
  disabled: number;
}

/** Liest die angemeldete Person oder null. Verlängert die Session gleitend. */
export async function readSession(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, cookieName(c, 'pa_session'));
  if (!token || token.length > 100) return null;
  const hash = await sha256(token);
  const row = await c.env.DB.prepare(
    `SELECT s.token_hash, s.last_seen_at, s.expires_at, u.id, u.name, u.role, u.learning_opt_in, u.daily_message_limit, u.disabled
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
  )
    .bind(hash)
    .first<SessionRow>();
  const now = c.var.deps.now();
  if (!row || row.expires_at <= now || row.disabled) return null;
  if (now - row.last_seen_at > SESSION_REFRESH_MS) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?')
        .bind(now, now + SESSION_DAYS * DAY, hash)
        .run(),
    );
  }
  c.set('sessionHash', hash);
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    learningOptIn: row.learning_opt_in === 1,
    dailyMessageLimit: row.daily_message_limit,
  };
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await readSession(c);
  if (!user) throw new HttpError(401, 'Bitte melde dich an', 'UNAUTHENTICATED');
  c.set('user', user);
  await next();
};

export const requireOwner: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user?.role !== 'owner') throw new HttpError(403, 'Nur für Betreiber', 'FORBIDDEN');
  await next();
};
