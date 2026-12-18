import { useEffect, useState } from 'preact/hooks';
import type { AuthState } from '../../shared/api';
import { ErrorNotice } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { loginWithPasskey, passkeysSupported, registerPasskey } from '../lib/passkey';
import { navigate } from '../lib/router';

type Mode = 'loading' | 'login' | 'setup' | 'invite';

export function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('loading');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invite = location.pathname === '/einladung' ? location.hash.slice(1) : '';

  useEffect(() => {
    if (invite) {
      setMode('invite');
      return;
    }
    api<AuthState>('/auth/state')
      .then((state) => setMode(state.setupRequired ? 'setup' : 'login'))
      .catch(() => setMode('login'));
  }, [invite]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (location.pathname === '/einladung') navigate('/heute', { replace: true });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const supported = passkeysSupported();

  return (
    <main class="login">
      <div class="login-box">
        <img class="login-logo" src="/icons/icon-192.png" alt="" width={72} height={72} />
        <h1 class="title-l">Personal AI</h1>

        {!supported && <ErrorNotice message="Dieser Browser kann keine Passkeys. Bitte Safari, Chrome oder Edge in aktueller Version nutzen." />}

        {mode === 'loading' && <div class="skeleton" style={{ height: '48px' }} />}

        {mode === 'login' && (
          <>
            <p class="muted" style={{ margin: 0 }}>
              Melde dich mit deinem Passkey an – Face ID, Fingerabdruck oder Geräte-PIN.
            </p>
            <button class="btn btn-primary" disabled={busy || !supported} onClick={() => run(loginWithPasskey)}>
              <Icon name="key" size={18} />
              {busy ? 'Einen Moment …' : 'Mit Passkey anmelden'}
            </button>
            <p class="muted" style={{ margin: 0, fontSize: '13px' }}>
              Noch kein Zugang? Du brauchst einen Einladungslink.
            </p>
          </>
        )}

        {(mode === 'setup' || mode === 'invite') && (
          <form
            style={{ display: 'flex', flexDirection: 'column', gap: '14px', textAlign: 'left' }}
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => registerPasskey(mode === 'setup' ? { name, setupToken: code } : { name, invite }));
            }}
          >
            <p class="muted" style={{ margin: 0, textAlign: 'center' }}>
              {mode === 'setup'
                ? 'Willkommen! Richte die App als Betreiber ein. Den Einrichtungs-Code hast du als Secret SETUP_TOKEN hinterlegt.'
                : 'Du wurdest eingeladen. Wie sollen wir dich nennen?'}
            </p>
            <div class="field">
              <label for="name">Dein Name</label>
              <input id="name" class="input" autocomplete="nickname" maxLength={60} required value={name} onInput={(e) => setName(e.currentTarget.value)} />
            </div>
            {mode === 'setup' && (
              <div class="field">
                <label for="code">Einrichtungs-Code</label>
                <input id="code" class="input" type="password" autocomplete="off" required value={code} onInput={(e) => setCode(e.currentTarget.value)} />
              </div>
            )}
            <button class="btn btn-primary" type="submit" disabled={busy || !supported || !name.trim()}>
              <Icon name="key" size={18} />
              {busy ? 'Einen Moment …' : 'Passkey erstellen'}
            </button>
          </form>
        )}

        {error && <ErrorNotice message={error} />}
      </div>
    </main>
  );
}
