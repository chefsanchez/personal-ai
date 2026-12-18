import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AuthState, Role, SessionInfo } from '../../shared/api';
import { randomToken, safeEqual, sha256 } from '../lib/crypto';
import { HttpError, isHttps, readJson, str } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { cookieName, createSession, endSession, readSession } from '../lib/session';
import { MINUTE } from '../lib/time';
import type { AppEnv } from '../types';

const CHALLENGE_TTL_MS = 5 * MINUTE;

type ChallengeKind = 'register' | 'login' | 'add';

interface RegisterPayload {
  name: string;
  role: Role;
  /** 'setup' für den allerersten Betreiber, sonst Hash der Einladung. */
  via: 'setup' | { inviteHash: string };
}

interface ChallengeRow {
  id: string;
  challenge: string;
  kind: ChallengeKind;
  user_id: string | null;
  payload: string | null;
  expires_at: number;
}

function relyingParty(c: Context<AppEnv>) {
  const url = new URL(c.req.url);
  return { rpID: url.hostname, origin: url.origin, rpName: c.env.APP_NAME || 'Personal AI' };
}

async function guard(c: Context<AppEnv>) {
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  await rateLimit(c.env.DB, `auth:${ip}`, 30, 10 * MINUTE, c.var.deps.now());
}

async function storeChallenge(
  c: Context<AppEnv>,
  kind: ChallengeKind,
  challenge: string,
  userId: string | null,
  payload: unknown,
): Promise<void> {
  const now = c.var.deps.now();
  const challengeId = randomToken(24);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now),
    c.env.DB.prepare(
      'INSERT INTO auth_challenges (id, challenge, kind, user_id, payload, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(challengeId, challenge, kind, userId, payload === null ? null : JSON.stringify(payload), now + CHALLENGE_TTL_MS),
  ]);
  setCookie(c, cookieName(c, 'pa_challenge'), challengeId, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: 'Strict',
    path: '/',
    maxAge: CHALLENGE_TTL_MS / 1000,
  });
}

/** Holt die Challenge genau einmal ab (danach ist sie gelöscht). */
async function takeChallenge(c: Context<AppEnv>, kind: ChallengeKind): Promise<ChallengeRow> {
  const challengeId = getCookie(c, cookieName(c, 'pa_challenge'));
  deleteCookie(c, cookieName(c, 'pa_challenge'), { path: '/', secure: isHttps(c) });
  if (!challengeId) throw new HttpError(400, 'Anmeldevorgang abgelaufen. Bitte erneut versuchen.', 'CHALLENGE_MISSING');
  const row = await c.env.DB.prepare('DELETE FROM auth_challenges WHERE id = ? RETURNING *').bind(challengeId).first<ChallengeRow>();
  if (!row || row.kind !== kind || row.expires_at < c.var.deps.now()) {
    throw new HttpError(400, 'Anmeldevorgang abgelaufen. Bitte erneut versuchen.', 'CHALLENGE_EXPIRED');
  }
  return row;
}

async function hasUsers(db: D1Database): Promise<boolean> {
  return (await db.prepare('SELECT 1 AS one FROM users LIMIT 1').first()) !== null;
}

async function validInvite(db: D1Database, inviteHash: string, now: number): Promise<{ role: Role } | null> {
  return db
    .prepare('SELECT role FROM invites WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
    .bind(inviteHash, now)
    .first<{ role: Role }>();
}

function parseTransports(value: string | null): AuthenticatorTransport[] | undefined {
  if (!value) return undefined;
  try {
    const list = JSON.parse(value) as unknown;
    return Array.isArray(list) ? (list.filter((t) => typeof t === 'string') as AuthenticatorTransport[]) : undefined;
  } catch {
    return undefined;
  }
}

function credentialResponse<T>(body: Record<string, unknown>): T {
  const response = body.response;
  if (!response || typeof response !== 'object' || typeof (response as { id?: unknown }).id !== 'string') {
    throw new HttpError(400, 'Antwort des Passkeys fehlt');
  }
  return response as T;
}

export const authRoutes = new Hono<AppEnv>();

/** Wer ist angemeldet? Antwortet immer mit 200, damit die Anmeldeseite keine Fehler erzeugt. */
authRoutes.get('/session', async (c) => {
  const user = await readSession(c);
  const body: SessionInfo = {
    user: user ? { id: user.id, name: user.name, role: user.role, learningOptIn: user.learningOptIn } : null,
  };
  return c.json(body);
});

authRoutes.get('/state', async (c) => {
  const state: AuthState = { setupRequired: !(await hasUsers(c.env.DB)) };
  return c.json(state);
});

// Registrierung: erster Betreiber mit SETUP_TOKEN, alle anderen nur mit Einladung.
authRoutes.post('/register/options', async (c) => {
  await guard(c);
  const body = await readJson(c.req.raw);
  const name = str(body.name, 'Name', { max: 60 });
  const now = c.var.deps.now();
  let payload: RegisterPayload;

  if (typeof body.setupToken === 'string') {
    const expected = c.env.SETUP_TOKEN;
    if (!expected || expected.length < 16) throw new HttpError(403, 'Einrichtung ist nicht freigeschaltet', 'SETUP_DISABLED');
    if (!(await safeEqual(body.setupToken, expected))) throw new HttpError(403, 'Einrichtungs-Code stimmt nicht', 'SETUP_TOKEN_INVALID');
    if (await hasUsers(c.env.DB)) throw new HttpError(409, 'Die App ist bereits eingerichtet', 'ALREADY_SET_UP');
    payload = { name, role: 'owner', via: 'setup' };
  } else if (typeof body.invite === 'string' && body.invite.length <= 100) {
    const inviteHash = await sha256(body.invite);
    const invite = await validInvite(c.env.DB, inviteHash, now);
    if (!invite) throw new HttpError(403, 'Einladung ist ungültig oder abgelaufen', 'INVITE_INVALID');
    payload = { name, role: invite.role, via: { inviteHash } };
  } else {
    throw new HttpError(403, 'Registrierung nur mit Einladung', 'INVITE_REQUIRED');
  }

  const userId = crypto.randomUUID();
  const { rpID, rpName } = relyingParty(c);
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: name,
    userDisplayName: name,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  await storeChallenge(c, 'register', options.challenge, userId, payload);
  return c.json(options);
});

authRoutes.post('/register/verify', async (c) => {
  await guard(c);
  const body = await readJson(c.req.raw);
  const response = credentialResponse<RegistrationResponseJSON>(body);
  const row = await takeChallenge(c, 'register');
  const payload = JSON.parse(row.payload ?? 'null') as RegisterPayload | null;
  if (!payload || !row.user_id) throw new HttpError(400, 'Anmeldevorgang ungültig');

  const { rpID, origin } = relyingParty(c);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: row.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
  } catch {
    throw new HttpError(400, 'Passkey konnte nicht bestätigt werden', 'PASSKEY_INVALID');
  }
  if (!verification.verified) throw new HttpError(400, 'Passkey konnte nicht bestätigt werden', 'PASSKEY_INVALID');

  const now = c.var.deps.now();
  const db = c.env.DB;
  const userId = row.user_id;
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  const insertPasskey = db
    .prepare(
      `INSERT INTO passkeys (id, user_id, public_key, counter, transports, device_type, backed_up, name, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)`,
    )
    .bind(
      credential.id,
      userId,
      isoBase64URL.fromBuffer(credential.publicKey),
      credential.counter,
      JSON.stringify(credential.transports ?? []),
      credentialDeviceType,
      credentialBackedUp ? 1 : 0,
      deviceName(c),
      now,
      userId,
    );

  // Den Zugang atomar beanspruchen: Einrichtung nur ohne Nutzer, Einladung nur einmal.
  // Person und Passkey entstehen in derselben Transaktion, damit es nie Konten ohne Passkey gibt.
  if (payload.via === 'setup') {
    const [created] = await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, name, role, created_at)
           SELECT ?, ?, 'owner', ? WHERE NOT EXISTS (SELECT 1 FROM users)`,
        )
        .bind(userId, payload.name, now),
      insertPasskey,
    ]);
    if (!created?.meta.changes) throw new HttpError(409, 'Die App ist bereits eingerichtet', 'ALREADY_SET_UP');
  } else {
    const inviteHash = payload.via.inviteHash;
    const claimed = await db
      .prepare('UPDATE invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING role')
      .bind(now, inviteHash, now)
      .first<{ role: Role }>();
    if (!claimed) throw new HttpError(403, 'Einladung ist ungültig oder abgelaufen', 'INVITE_INVALID');
    try {
      await db.batch([
        db.prepare('INSERT INTO users (id, name, role, created_at) VALUES (?, ?, ?, ?)').bind(userId, payload.name, claimed.role, now),
        db.prepare('UPDATE invites SET used_by = ? WHERE token_hash = ?').bind(userId, inviteHash),
        insertPasskey,
      ]);
    } catch (error) {
      // Einladung wieder freigeben, wenn das Anlegen scheitert.
      await db.prepare('UPDATE invites SET used_at = NULL WHERE token_hash = ? AND used_by IS NULL').bind(inviteHash).run();
      throw error;
    }
  }

  await createSession(c, userId);
  return c.json({ ok: true });
});

// Anmeldung ohne Benutzernamen: Der Passkey bringt die Person mit.
authRoutes.post('/login/options', async (c) => {
  await guard(c);
  const { rpID } = relyingParty(c);
  const options = await generateAuthenticationOptions({ rpID, userVerification: 'preferred' });
  await storeChallenge(c, 'login', options.challenge, null, null);
  return c.json(options);
});

interface PasskeyRow {
  id: string;
  user_id: string;
  public_key: string;
  counter: number;
  transports: string | null;
  disabled: number;
}

authRoutes.post('/login/verify', async (c) => {
  await guard(c);
  const body = await readJson(c.req.raw);
  const response = credentialResponse<AuthenticationResponseJSON>(body);
  const row = await takeChallenge(c, 'login');
  const passkey = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.public_key, p.counter, p.transports, u.disabled
       FROM passkeys p JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
  )
    .bind(response.id)
    .first<PasskeyRow>();
  if (!passkey || passkey.disabled) throw new HttpError(401, 'Dieser Passkey ist hier nicht bekannt', 'PASSKEY_UNKNOWN');

  const { rpID, origin } = relyingParty(c);
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: row.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.id,
        publicKey: isoBase64URL.toBuffer(passkey.public_key),
        counter: passkey.counter,
        transports: parseTransports(passkey.transports),
      },
      requireUserVerification: false,
    });
  } catch {
    throw new HttpError(401, 'Anmeldung fehlgeschlagen', 'PASSKEY_INVALID');
  }
  if (!verification.verified) throw new HttpError(401, 'Anmeldung fehlgeschlagen', 'PASSKEY_INVALID');

  await c.env.DB.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?')
    .bind(verification.authenticationInfo.newCounter, c.var.deps.now(), passkey.id)
    .run();
  await createSession(c, passkey.user_id);
  return c.json({ ok: true });
});

// Weiteren Passkey (neues Gerät) für die angemeldete Person hinzufügen.
authRoutes.post('/passkeys/options', async (c) => {
  await guard(c);
  const user = await readSession(c);
  if (!user) throw new HttpError(401, 'Bitte melde dich an', 'UNAUTHENTICATED');
  const existing = await c.env.DB.prepare('SELECT id, transports FROM passkeys WHERE user_id = ?')
    .bind(user.id)
    .all<{ id: string; transports: string | null }>();
  const { rpID, rpName } = relyingParty(c);
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: user.name,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id),
    attestationType: 'none',
    excludeCredentials: existing.results.map((p) => ({ id: p.id, transports: parseTransports(p.transports) })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  await storeChallenge(c, 'add', options.challenge, user.id, null);
  return c.json(options);
});

authRoutes.post('/passkeys/verify', async (c) => {
  await guard(c);
  const user = await readSession(c);
  if (!user) throw new HttpError(401, 'Bitte melde dich an', 'UNAUTHENTICATED');
  const body = await readJson(c.req.raw);
  const response = credentialResponse<RegistrationResponseJSON>(body);
  const row = await takeChallenge(c, 'add');
  if (row.user_id !== user.id) throw new HttpError(400, 'Anmeldevorgang ungültig');
  const { rpID, origin } = relyingParty(c);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: row.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
  } catch {
    throw new HttpError(400, 'Passkey konnte nicht bestätigt werden', 'PASSKEY_INVALID');
  }
  if (!verification.verified) throw new HttpError(400, 'Passkey konnte nicht bestätigt werden', 'PASSKEY_INVALID');
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  await c.env.DB.prepare(
    `INSERT INTO passkeys (id, user_id, public_key, counter, transports, device_type, backed_up, name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      credential.id,
      user.id,
      isoBase64URL.fromBuffer(credential.publicKey),
      credential.counter,
      JSON.stringify(credential.transports ?? []),
      credentialDeviceType,
      credentialBackedUp ? 1 : 0,
      deviceName(c),
      c.var.deps.now(),
    )
    .run();
  return c.json({ ok: true });
});

authRoutes.post('/logout', async (c) => {
  await endSession(c);
  return c.json({ ok: true });
});

/** Grober Gerätename aus dem User-Agent, damit Passkeys in „Ich“ unterscheidbar sind. */
function deviceName(c: Context<AppEnv>): string {
  const ua = c.req.header('User-Agent') ?? '';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Gerät';
}
