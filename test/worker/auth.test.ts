import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { SoftAuthenticator } from './authenticator';
import { cookieFrom, harness, resetDb, seedUser } from './helpers';

const SETUP = 'test-setup-token-0123456789';

async function registerVia(h: ReturnType<typeof harness>, device: SoftAuthenticator, body: Record<string, unknown>) {
  const options = await h.request('/api/auth/register/options', { json: body });
  if (options.status !== 200) return { status: options.status, session: null };
  const challengeCookie = cookieFrom(options, '__Host-pa_challenge')!;
  const optionsJson = (await options.json()) as { challenge: string };
  const verify = await h.request('/api/auth/register/verify', { json: { response: await device.register(optionsJson) }, cookie: challengeCookie });
  return { status: verify.status, session: cookieFrom(verify) };
}

async function loginVia(h: ReturnType<typeof harness>, device: SoftAuthenticator) {
  const options = await h.request('/api/auth/login/options', { json: {} });
  const challengeCookie = cookieFrom(options, '__Host-pa_challenge')!;
  const optionsJson = (await options.json()) as { challenge: string };
  const verify = await h.request('/api/auth/login/verify', { json: { response: await device.authenticate(optionsJson) }, cookie: challengeCookie });
  return { status: verify.status, session: cookieFrom(verify) };
}

describe('Passkeys', () => {
  beforeEach(resetDb);

  it('richtet den ersten Betreiber mit SETUP_TOKEN ein und meldet ihn an', async () => {
    const h = harness();
    expect(await (await h.request('/api/auth/state')).json()).toEqual({ setupRequired: true });

    const wrong = await h.request('/api/auth/register/options', { json: { name: 'Philipp', setupToken: 'falsch-falsch-falsch' } });
    expect(wrong.status).toBe(403);

    const device = await new SoftAuthenticator().init();
    const result = await registerVia(h, device, { name: 'Philipp', setupToken: SETUP });
    expect(result.status).toBe(200);
    expect(result.session).toBeTruthy();

    const me = (await (await h.request('/api/me', { cookie: result.session! })).json()) as { user: { name: string; role: string } };
    expect(me.user).toMatchObject({ name: 'Philipp', role: 'owner' });
    expect(await (await h.request('/api/auth/state')).json()).toEqual({ setupRequired: false });

    // Zweite Einrichtung ist nicht möglich.
    const again = await h.request('/api/auth/register/options', { json: { name: 'Eve', setupToken: SETUP } });
    expect(again.status).toBe(409);

    // Anmelden mit demselben Passkey.
    const login = await loginVia(h, device);
    expect(login.status).toBe(200);
    expect(login.session).toBeTruthy();
    const counter = await env.DB.prepare('SELECT counter FROM passkeys WHERE id = ?').bind(device.id).first<{ counter: number }>();
    expect(counter?.counter).toBe(1);
  });

  it('lehnt unbekannte Passkeys und fehlende Challenges ab', async () => {
    const h = harness();
    await seedUser('Anna', 'owner');
    const stranger = await new SoftAuthenticator().init();
    expect((await loginVia(h, stranger)).status).toBe(401);
    const noChallenge = await h.request('/api/auth/login/verify', { json: { response: await stranger.authenticate({ challenge: 'abc' }) } });
    expect(noChallenge.status).toBe(400);
  });

  it('nimmt neue Personen nur mit gültiger, einmaliger Einladung auf', async () => {
    const h = harness();
    const owner = await seedUser('Anna', 'owner');
    expect((await h.request('/api/auth/register/options', { json: { name: 'Ben' } })).status).toBe(403);

    const created = await h.request('/api/admin/invites', { json: { days: 1 }, cookie: owner.cookie });
    expect(created.status).toBe(200);
    const { url } = (await created.json()) as { url: string };
    const token = url.split('#')[1]!;

    const ben = await registerVia(h, await new SoftAuthenticator().init(), { name: 'Ben', invite: token });
    expect(ben.status).toBe(200);
    const me = (await (await h.request('/api/me', { cookie: ben.session! })).json()) as { user: { role: string } };
    expect(me.user.role).toBe('member');

    // Dieselbe Einladung ein zweites Mal: abgelehnt.
    const reuse = await registerVia(h, await new SoftAuthenticator().init(), { name: 'Carl', invite: token });
    expect(reuse.status).toBe(403);
  });

  it('schützt den Betreiberbereich und Anfragen von fremden Seiten', async () => {
    const h = harness();
    const member = await seedUser('Ben');
    expect((await h.request('/api/admin/invites', { json: {}, cookie: member.cookie })).status).toBe(403);
    expect((await h.request('/api/me')).status).toBe(401);
    const evil = await h.request('/api/me', { method: 'PATCH', json: { name: 'X' }, cookie: member.cookie, headers: { Origin: 'https://evil.example' } });
    expect(evil.status).toBe(403);
  });

  it('meldet den Anmeldezustand ohne Fehlerstatus', async () => {
    const h = harness();
    const anonymous = await h.request('/api/auth/session');
    expect(anonymous.status).toBe(200);
    expect(await anonymous.json()).toEqual({ user: null });
    const user = await seedUser('Ben');
    const known = (await (await h.request('/api/auth/session', { cookie: user.cookie })).json()) as { user: { name: string } | null };
    expect(known.user).toMatchObject({ name: 'Ben' });
  });

  it('beendet die Session beim Abmelden', async () => {
    const h = harness();
    const user = await seedUser('Ben');
    expect((await h.request('/api/me', { cookie: user.cookie })).status).toBe(200);
    await h.request('/api/auth/logout', { json: {}, cookie: user.cookie });
    expect((await h.request('/api/me', { cookie: user.cookie })).status).toBe(401);
    expect(await (await h.request('/api/auth/session', { cookie: user.cookie })).json()).toEqual({ user: null });
  });
});
