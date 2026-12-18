// Prüft das Größenbudget der App-Hülle (Qualitätsprogramm): JS ≤ 150 KB gzip.
// Schwere Teile (Editor, Laufzeiten, On-Device-KI) müssen später per Lazy-Load kommen.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_JS = 150 * 1024;
const BUDGET_CSS = 30 * 1024;
const dir = 'dist/client';

const html = readFileSync(join(dir, 'index.html'), 'utf8');
// Alles, was index.html direkt lädt, gehört zur Hülle.
const entries = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const preloads = [...html.matchAll(/rel="modulepreload"[^>]*href="\/(assets\/[^"]+)"/g)].map((m) => m[1]);
const files = [...new Set([...entries, ...preloads])];

let js = 0;
let css = 0;
for (const file of files) {
  const size = gzipSync(readFileSync(join(dir, file)), { level: 9 }).length;
  if (file.endsWith('.js')) js += size;
  else css += size;
  console.log(`${(size / 1024).toFixed(1).padStart(7)} KB  ${file}`);
}
const all = readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.js'));
console.log(`\nHülle: JS ${(js / 1024).toFixed(1)} KB / ${BUDGET_JS / 1024} KB · CSS ${(css / 1024).toFixed(1)} KB / ${BUDGET_CSS / 1024} KB · Dateien gesamt: ${all.length}`);

if (js > BUDGET_JS || css > BUDGET_CSS) {
  console.error('✖ Größenbudget überschritten');
  process.exit(1);
}
console.log('✓ Größenbudget eingehalten');
