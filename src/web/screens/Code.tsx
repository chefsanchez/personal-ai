import { Icon } from '../components/Icon';
import { onLinkClick } from '../lib/router';

const COMING = [
  'Projekte mit Dateibaum, Editor und Live-Vorschau',
  'Code und Tests laufen direkt im Browser (Python, JavaScript/TypeScript, SQL)',
  'Der Agent repariert selbst, bis alle Tests grün sind',
  'Änderungen als Diff – annehmen oder ablehnen pro Stelle',
  'GitHub: eigener Branch und Pull Request, Push nur nach deinem Tipp',
];

export function Code() {
  return (
    <main class="screen">
      <div class="screen-inner">
        <h1 class="title-xl">Code</h1>
        <a class="quick" href="/chat/neu?modus=code" onClick={(e) => onLinkClick(e, '/chat/neu?modus=code')}>
          <span class="icon-wrap">
            <Icon name="code" size={20} />
          </span>
          Code-Frage stellen
          <span class="muted" style={{ fontWeight: 400, fontSize: '14px' }}>
            Schon jetzt: Erklären, Schreiben, Fehler finden – im Chat mit Code-Modus.
          </span>
        </a>
        <section>
          <h2 class="section-title">Der Coding-Agent kommt</h2>
          <div class="list">
            {COMING.map((item) => (
              <div key={item} class="list-row">
                <Icon name="check" size={18} class="muted" />
                <span class="grow">{item}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
