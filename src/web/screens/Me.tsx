import { useEffect, useState } from 'preact/hooks';
import type { InviteInfo, MeResponse, StatusResponse } from '../../shared/api';
import { ErrorNotice, SkeletonLines, toast } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { addPasskey } from '../lib/passkey';
import { setTheme, themeChoice, type ThemeChoice } from '../lib/theme';

interface BridgeInfo {
  connected: boolean;
  backend: string | null;
  models: string[];
}

function date(ms: number): string {
  return new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function MeScreen({ status, onLogout }: { status: StatusResponse | null; onLogout: () => void }) {
  const [data, setData] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeChoice>(themeChoice());
  const [invites, setInvites] = useState<InviteInfo[]>([]);
  const [bridge, setBridge] = useState<BridgeInfo | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try {
      const me = await api<MeResponse>('/me');
      setData(me);
      if (me.user.role === 'owner') {
        const [inv, br] = await Promise.all([api<{ invites: InviteInfo[] }>('/admin/invites'), api<BridgeInfo>('/student/bridge')]);
        setInvites(inv.invites);
        setBridge(br);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function chooseTheme(choice: ThemeChoice) {
    setTheme(choice);
    setThemeState(choice);
  }

  async function toggleLearning() {
    if (!data) return;
    const next = !data.user.learningOptIn;
    setData({ ...data, user: { ...data.user, learningOptIn: next } });
    try {
      await api('/me', { method: 'PATCH', body: { learningOptIn: next } });
    } catch (err) {
      setData({ ...data, user: { ...data.user, learningOptIn: !next } });
      toast((err as Error).message);
    }
  }

  async function newPasskey() {
    setBusy(true);
    try {
      await addPasskey();
      toast('Passkey hinzugefügt');
      await load();
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removePasskey(id: string) {
    if (!confirm('Diesen Passkey entfernen? Mit dem Gerät kannst du dich dann nicht mehr anmelden.')) return;
    try {
      await api(`/me/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function createInvite() {
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>('/admin/invites', { body: { days: 7 } });
      try {
        if (navigator.share) await navigator.share({ title: 'Einladung zu Personal AI', url });
        else {
          await navigator.clipboard.writeText(url);
          toast('Einladungslink kopiert');
        }
      } catch {
        await navigator.clipboard.writeText(url).catch(() => undefined);
        toast('Einladungslink kopiert');
      }
      await load();
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api('/auth/logout', { body: {} }).catch(() => undefined);
    onLogout();
  }

  return (
    <main class="screen">
      <div class="screen-inner">
        <h1 class="title-xl">Ich</h1>
        {error && <ErrorNotice message={error} onRetry={() => void load()} />}
        {!data && !error && <SkeletonLines lines={4} />}
        {data && (
          <>
            <section class="card" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span class="icon-wrap">
                <Icon name="me" />
              </span>
              <div class="grow">
                <strong>{data.user.name}</strong>
                <div class="muted" style={{ fontSize: '14px' }}>
                  {data.user.role === 'owner' ? 'Betreiber' : 'Mitglied'}
                </div>
              </div>
            </section>

            <section>
              <h2 class="section-title">Darstellung</h2>
              <div class="segmented" role="group" aria-label="Farbschema">
                {(
                  [
                    ['light', 'Hell'],
                    ['dark', 'Dunkel'],
                    ['system', 'System'],
                  ] as const
                ).map(([value, label]) => (
                  <button key={value} aria-pressed={theme === value} onClick={() => chooseTheme(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 class="section-title">Unser Modell</h2>
              <div class="list">
                <div class="list-row">
                  <div class="grow">
                    <div>Aus meinen Coding-Läufen lernen</div>
                    <div class="muted" style={{ fontSize: '13px' }}>
                      Nur freigegebene Beispiele, nie private Chats.
                    </div>
                  </div>
                  <button class="switch" role="switch" aria-checked={data.user.learningOptIn} aria-label="Aus meinen Coding-Läufen lernen" onClick={() => void toggleLearning()} />
                </div>
              </div>
            </section>

            <section>
              <h2 class="section-title">Passkeys</h2>
              <div class="list">
                {data.passkeys.map((p) => (
                  <div key={p.id} class="list-row">
                    <Icon name="key" size={20} class="muted" />
                    <div class="grow">
                      <div>{p.name ?? 'Gerät'}</div>
                      <div class="muted" style={{ fontSize: '13px' }}>
                        seit {date(p.createdAt)}
                        {p.lastUsedAt ? ` · zuletzt ${date(p.lastUsedAt)}` : ''}
                      </div>
                    </div>
                    {data.passkeys.length > 1 && (
                      <button class="icon-btn" aria-label="Passkey entfernen" onClick={() => void removePasskey(p.id)}>
                        <Icon name="trash" size={18} />
                      </button>
                    )}
                  </div>
                ))}
                <button class="list-row" disabled={busy} onClick={() => void newPasskey()} style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  <Icon name="plus" size={20} />
                  Weiteres Gerät hinzufügen
                </button>
              </div>
            </section>

            {data.user.role === 'owner' && (
              <>
                <section>
                  <h2 class="section-title">Wege zu unserem Modell</h2>
                  <div class="list">
                    {status?.student.hosting === 'self' ? (
                      <div class="list-row">
                        <span class={bridge?.connected ? 'dot dot-ok' : 'dot'} aria-hidden="true" />
                        <div class="grow">
                          <div>{bridge?.connected ? `Eigener Server verbunden · ${bridge.backend ?? ''}` : 'Eigener Server nicht verbunden'}</div>
                          <div class="muted ellipsis" style={{ fontSize: '13px' }}>
                            {bridge?.connected ? bridge.models.join(', ') || 'keine Modelle gemeldet' : 'Anleitung: docs/EIGENER-SERVER.md'}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div class="list-row">
                        <span class={status?.student.configured && !status.student.blocked ? 'dot dot-ok' : 'dot'} aria-hidden="true" />
                        <div class="grow">
                          <div>Modal · Hauptweg</div>
                          <div class="muted ellipsis" style={{ fontSize: '13px' }}>
                            {!status?.student.configured
                              ? 'Noch nicht eingerichtet – Anleitung: modal/README.md'
                              : `${status.budget.usedUsd.toFixed(2)} $ von ${status.budget.limitUsd} $ diesen Monat (${status.budget.freeUsd} $ geschenkt + ${status.budget.extraUsd} $ von dir)`}
                          </div>
                        </div>
                      </div>
                    )}
                    {status?.reserve && (
                      <div class="list-row">
                        <span class={!status.reserve.blocked ? 'dot dot-ok' : 'dot'} aria-hidden="true" />
                        <div class="grow">
                          <div>RunPod · Reserve</div>
                          <div class="muted ellipsis" style={{ fontSize: '13px' }}>
                            {`${status.reserve.usedUsd.toFixed(2)} $ von ${status.reserve.limitUsd} $ insgesamt${status.reserve.blocked ? ' · aufgebraucht' : ''}`}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                <section>
                  <h2 class="section-title">Einladungen</h2>
                  <div class="list">
                    {invites.slice(0, 10).map((invite) => (
                      <div key={invite.id} class="list-row">
                        <Icon name="link" size={20} class="muted" />
                        <div class="grow">
                          <div>{invite.usedBy ? `Angenommen von ${invite.usedBy}` : invite.expiresAt < Date.now() ? 'Abgelaufen' : 'Offen'}</div>
                          <div class="muted" style={{ fontSize: '13px' }}>
                            erstellt {date(invite.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                    <button class="list-row" disabled={busy} onClick={() => void createInvite()} style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      <Icon name="plus" size={20} />
                      Person einladen
                    </button>
                  </div>
                </section>
              </>
            )}

            <button class="btn btn-danger" onClick={() => void logout()}>
              <Icon name="logout" size={18} />
              Abmelden
            </button>
          </>
        )}
      </div>
    </main>
  );
}
