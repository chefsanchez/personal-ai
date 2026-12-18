import { Hono } from 'hono';
import type { InviteInfo, MeResponse, Role } from '../../shared/api';
import { randomToken, sha256 } from '../lib/crypto';
import { HttpError, id, optionalStr, readJson } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { requireOwner, requireUser } from '../lib/session';
import { DAY, MINUTE } from '../lib/time';
import type { AppEnv } from '../types';

export const meRoutes = new Hono<AppEnv>();
meRoutes.use('*', requireUser);

meRoutes.get('/', async (c) => {
  const user = c.var.user;
  const passkeys = await c.env.DB.prepare(
    'SELECT id, name, created_at, last_used_at, backed_up FROM passkeys WHERE user_id = ? ORDER BY created_at',
  )
    .bind(user.id)
    .all<{ id: string; name: string | null; created_at: number; last_used_at: number | null; backed_up: number }>();
  const body: MeResponse = {
    user: { id: user.id, name: user.name, role: user.role, learningOptIn: user.learningOptIn },
    passkeys: passkeys.results.map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: p.created_at,
      lastUsedAt: p.last_used_at,
      backedUp: p.backed_up === 1,
    })),
  };
  return c.json(body);
});

meRoutes.patch('/', async (c) => {
  const body = await readJson(c.req.raw);
  const name = optionalStr(body.name, 'Name', { max: 60 });
  const learning = body.learningOptIn;
  if (learning !== undefined && typeof learning !== 'boolean') throw new HttpError(400, 'learningOptIn muss true oder false sein');
  await c.env.DB.prepare(
    'UPDATE users SET name = COALESCE(?, name), learning_opt_in = COALESCE(?, learning_opt_in) WHERE id = ?',
  )
    .bind(name ?? null, learning === undefined ? null : learning ? 1 : 0, c.var.user.id)
    .run();
  return c.json({ ok: true });
});

meRoutes.delete('/passkeys/:id', async (c) => {
  const passkeyId = c.req.param('id');
  if (!/^[A-Za-z0-9_-]{1,512}$/.test(passkeyId)) throw new HttpError(400, 'Ungültiger Passkey');
  // Den letzten Passkey nicht löschen, sonst sperrt man sich aus.
  const result = await c.env.DB.prepare(
    `DELETE FROM passkeys WHERE id = ? AND user_id = ?
       AND (SELECT COUNT(*) FROM passkeys WHERE user_id = ?) > 1`,
  )
    .bind(passkeyId, c.var.user.id, c.var.user.id)
    .run();
  if (!result.meta.changes) throw new HttpError(409, 'Der letzte Passkey kann nicht entfernt werden', 'LAST_PASSKEY');
  return c.json({ ok: true });
});

/** Fehler aus der Oberfläche protokollieren (für den Betreiberbereich). */
meRoutes.post('/errors', async (c) => {
  await rateLimit(c.env.DB, `errors:${c.var.user.id}`, 20, 10 * MINUTE, c.var.deps.now());
  const body = await readJson(c.req.raw, 16 * 1024);
  const message = optionalStr(body.message, 'message', { max: 500 }) ?? 'Unbekannter Fehler';
  const detail = optionalStr(body.detail, 'detail', { max: 4000 }) ?? null;
  await c.env.DB.prepare('INSERT INTO error_log (user_id, source, message, detail, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(c.var.user.id, 'web', message, detail, c.var.deps.now())
    .run();
  return c.json({ ok: true });
});

// Betreiberbereich -------------------------------------------------------

export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use('*', requireUser, requireOwner);

adminRoutes.post('/invites', async (c) => {
  const body = await readJson(c.req.raw);
  const note = optionalStr(body.note, 'Notiz', { max: 80 }) ?? null;
  const role: Role = body.role === 'owner' ? 'owner' : 'member';
  const days = typeof body.days === 'number' && body.days >= 1 && body.days <= 30 ? Math.floor(body.days) : 7;
  const token = randomToken(24);
  const now = c.var.deps.now();
  await c.env.DB.prepare(
    'INSERT INTO invites (token_hash, created_by, role, note, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(await sha256(token), c.var.user.id, role, note, now + days * DAY, now)
    .run();
  // Das Token steht im Fragment (#), damit es in keinem Server-Log landet.
  const url = `${new URL(c.req.url).origin}/einladung#${token}`;
  return c.json({ url, expiresAt: now + days * DAY });
});

adminRoutes.get('/invites', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT i.token_hash, i.note, i.role, i.expires_at, i.used_at, u.name AS used_by_name, i.created_at
       FROM invites i LEFT JOIN users u ON u.id = i.used_by ORDER BY i.created_at DESC LIMIT 100`,
  ).all<{
    token_hash: string;
    note: string | null;
    role: Role;
    expires_at: number;
    used_at: number | null;
    used_by_name: string | null;
    created_at: number;
  }>();
  const invites: InviteInfo[] = rows.results.map((r) => ({
    id: r.token_hash,
    note: r.note,
    role: r.role,
    expiresAt: r.expires_at,
    usedAt: r.used_at,
    usedBy: r.used_by_name,
    createdAt: r.created_at,
  }));
  return c.json({ invites });
});

adminRoutes.delete('/invites/:id', async (c) => {
  const inviteId = id(c.req.param('id'), 'Einladung');
  await c.env.DB.prepare('DELETE FROM invites WHERE token_hash = ? AND used_at IS NULL').bind(inviteId).run();
  return c.json({ ok: true });
});

adminRoutes.get('/users', async (c) => {
  const day = new Date(c.var.deps.now()).toISOString().slice(0, 10);
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.role, u.disabled, u.created_at, COALESCE(d.messages, 0) AS messages_today
       FROM users u LEFT JOIN usage_daily d ON d.user_id = u.id AND d.day = ? ORDER BY u.created_at`,
  )
    .bind(day)
    .all();
  return c.json({ users: rows.results });
});

adminRoutes.get('/errors', async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id, user_id, source, message, detail, created_at FROM error_log ORDER BY created_at DESC LIMIT 100',
  ).all();
  return c.json({ errors: rows.results });
});
