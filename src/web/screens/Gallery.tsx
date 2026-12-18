import { useState } from 'preact/hooks';
import { ErrorNotice, SkeletonLines } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { setTheme } from '../lib/theme';

const SAMPLE = `Hier sind **zwei Tests** für \`parse_date()\`:

\`\`\`python
def test_iso():
    assert parse_date("2026-12-18") == date(2026, 12, 18)
\`\`\`

1. Normale Daten
2. Zeitzonen

| Fall | Ergebnis |
|---|---|
| ISO | grün |`;

/** Komponenten-Galerie (/dev/galerie): Grundlage für Screenshot-Tests in hell und dunkel. */
export function Gallery() {
  const [on, setOn] = useState(true);
  const [chip, setChip] = useState(true);
  return (
    <main class="screen">
      <div class="screen-inner">
        <h1 class="title-xl">Galerie</h1>
        <div class="segmented" role="group" aria-label="Farbschema">
          <button aria-pressed="false" onClick={() => setTheme('light')}>
            Hell
          </button>
          <button aria-pressed="false" onClick={() => setTheme('dark')}>
            Dunkel
          </button>
        </div>

        <section style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button class="btn btn-primary">Primär</button>
          <button class="btn btn-quiet">Ruhig</button>
          <button class="btn btn-danger">Gefährlich</button>
          <button class="btn btn-primary" disabled>
            Deaktiviert
          </button>
        </section>

        <section style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button class="chip" aria-pressed={chip} onClick={() => setChip(!chip)}>
            <Icon name="code" size={16} />
            Code
          </button>
          <button class="chip" aria-pressed="false">
            Lehrer
          </button>
          <span class="badge badge-accent">Unser Modell v7</span>
          <span class="badge">Lehrer</span>
          <button class="switch" role="switch" aria-checked={on} aria-label="Schalter" onClick={() => setOn(!on)} />
        </section>

        <div class="msg msg-user">Schreib Tests für parse_date().</div>
        <article class="msg msg-ai">
          <Markdown text={SAMPLE} />
          <div class="msg-meta">
            <span class="badge badge-accent">Unser Modell</span>
          </div>
        </article>
        <span class="waking">
          <span class="dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          Unser Modell wacht auf …
        </span>

        <ErrorNotice message="Die Antwort konnte nicht erzeugt werden." onRetry={() => undefined} />
        <SkeletonLines lines={3} />
        <div class="meter" aria-hidden="true">
          <i style={{ transform: 'scaleX(0.42)' }} />
        </div>
      </div>
    </main>
  );
}
