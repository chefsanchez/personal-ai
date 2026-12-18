import { render } from 'preact';
import { App } from './app';
import { reportError } from './lib/api';
import { onStreamsIdle, streamsIdle } from './lib/stream-buffer';
import { applyTheme } from './lib/theme';
import './styles/app.css';

applyTheme();

window.addEventListener('error', (event) => reportError(event.message, event.error instanceof Error ? event.error.stack : undefined));
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as unknown;
  if (reason instanceof Error && reason.name === 'AbortError') return;
  reportError(reason instanceof Error ? reason.message : String(reason), reason instanceof Error ? reason.stack : undefined);
});

render(<App />, document.getElementById('app')!);

// Service Worker: Updates erst einspielen, wenn gerade keine Antwort gestreamt wird.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        // Neu laden nur, wenn die App im Hintergrund ist und nichts gestreamt wird –
        // so verliert niemand eine halbe Antwort oder einen angefangenen Text.
        const tryApply = () => {
          if (document.visibilityState === 'hidden' && streamsIdle()) void update(true);
        };
        document.addEventListener('visibilitychange', tryApply);
        onStreamsIdle(tryApply);
      },
    });
  });
}
