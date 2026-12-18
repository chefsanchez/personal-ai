# Graph Report - personal-ai  (2026-12-18)

## Corpus Check
- 38 files · ~38,218 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .webmanifest 1)

## Summary
- 264 nodes · 363 edges · 19 communities (12 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `86756060`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- runtime.test.js
- Betrieb und Deployment
- package.json
- windows
- worker.js
- Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €
- 🚀 In 3 Schritten wechseln
- Übergabe an Codex: Personal AI – Stand 26./27. Oktober 2026
- Modellbetrieb für 2–5 Nutzer
- Übergabe an Codex: Personal AI – Stand 27. Oktober 2026 (00:10 Uhr)
- sw.js
- Verify-Deployment.ps1
- switch-provider.sh script
- Personal AI 2.0 – deine Schritte für Phase 0
- Personal AI 2.0 – Hinweise für Claude

## God Nodes (most connected - your core abstractions)
1. `Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €` - 11 edges
2. `api()` - 10 edges
3. `createWorker()` - 10 edges
4. `render()` - 9 edges
5. `adminRoute()` - 9 edges
6. `health()` - 8 edges
7. `2. Lehrer und Schüler im Detail` - 7 edges
8. `Betrieb und Deployment` - 7 edges
9. `Wie deine persönliche KI dazulernt` - 7 edges
10. `scripts` - 7 edges

## Surprising Connections (you probably didn't know these)
- `1. Was seit deinem letzten Stand erfolgreich umgesetzt wurde` --references--> `loadAdmin()`  [INFERRED]
  docs/CODEX-HANDOVER-2026-10-27.md → public/app.js
- `1. Was seit deinem letzten Stand erfolgreich umgesetzt wurde` --references--> `loadProfile()`  [INFERRED]
  docs/CODEX-HANDOVER-2026-10-27.md → public/app.js
- `1. Was seit deinem letzten Stand erfolgreich umgesetzt wurde` --references--> `selectAdminUser()`  [INFERRED]
  docs/CODEX-HANDOVER-2026-10-27.md → public/app.js
- `browserHarness()` --calls--> `createWorker()`  [EXTRACTED]
  scripts/browser-harness.mjs → src/worker.js
- `fixture()` --calls--> `createWorker()`  [EXTRACTED]
  test/admin.test.js → src/worker.js

## Import Cycles
- None detected.

## Communities (19 total, 7 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.10
Nodes (34): 1. Was seit deinem letzten Stand erfolgreich umgesetzt wurde, api(), applyTheme(), autoDetectTheme(), clearPrivateViews(), controls(), conversations, declinedDialog (+26 more)

### Community 1 - "runtime.test.js"
Cohesion: 0.09
Nodes (9): browserHarness(), check(), directory, require, bundleFixture(), execute, migration, root (+1 more)

### Community 2 - "Betrieb und Deployment"
Cohesion: 0.07
Nodes (25): Automatische Anmeldung mit Cloudflare Access, Bereitstellen und prüfen, Betrieb und Deployment, D1 sichern und aktualisieren, Daten und iPhone, GPU und echter Modelltest, Vor dem ersten produktiven Update, Diagnose – 26. Oktober 2026 (+17 more)

### Community 3 - "package.json"
Cohesion: 0.10
Nodes (23): dependencies, jose@^6.2.13, devDependencies, miniflare@^5.20261023.0-beta, @playwright/test@^1.64.1, wrangler@^4.153.0, engines, node (+15 more)

### Community 4 - "windows"
Cohesion: 0.10
Nodes (20): WRANGLER_LOG_PATH, WRANGLER_SEND_METRICS, jobs, windows, name, on, pull_request, push (+12 more)

### Community 5 - "worker.js"
Cohesion: 0.08
Nodes (26): authMode(), authorize(), keySets, verifyAccess(), TERMS_VERSION, adminRoute(), conversationId(), createWorker() (+18 more)

### Community 6 - "Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €"
Cohesion: 0.11
Nodes (18): 1. Funktionen, 2. Lehrer und Schüler im Detail, 3. Coding-Agent im Detail (`src/web/code/`, `src/worker/agent/`), 3b. Die weiteren Features, technisch, 4. Design: ruhig und hochwertig, 4b. Qualitätsprogramm: flüssig und ohne Bugs, 5. Technik, 6. Phasen (+10 more)

### Community 7 - "🚀 In 3 Schritten wechseln"
Cohesion: 0.20
Nodes (9): Auf Mac (Terminal):, Auf Windows (PowerShell):, 🚀 In 3 Schritten wechseln, Oder ChatGPT / Codex anweisen:, OpenRouter Schnellstart & Umschalt-Anleitung, Schritt 1: OpenRouter API-Key holen (1 Minute), Schritt 2: Mit einem Klick / Befehl umschalten, Schritt 3: Zurück zu RunPod wechseln (falls gewünscht) (+1 more)

### Community 8 - "Übergabe an Codex: Personal AI – Stand 26./27. Oktober 2026"
Cohesion: 0.25
Nodes (7): 2. Aktueller Systemstatus, 3. Direkte nächste Schritte für Codex, 4. Wichtigste Befehle, Schritt 1: Echten Chat & D1-Gedächtnis mit RunPod testen, Schritt 2: Merge in `main`, Schritt 3: Cloudflare Access (optional für passwortlosen Mehrbenutzerbetrieb), Übergabe an Codex: Personal AI – Stand 26./27. Oktober 2026

### Community 9 - "Modellbetrieb für 2–5 Nutzer"
Cohesion: 0.25
Nodes (8): Alternative: Cloudflare Workers AI, Alternative: RunPod Serverless, Beispiel: OpenRouter, Datenschutz und Mehrbenutzerbetrieb, Empfehlung, Modellbetrieb für 2–5 Nutzer, Optionen, Plattform und Budgetschutz

### Community 10 - "Übergabe an Codex: Personal AI – Stand 27. Oktober 2026 (00:10 Uhr)"
Cohesion: 0.25
Nodes (7): 1. Was vollständig umgesetzt und live geschaltet wurde, 2. Aktueller Systemstatus, 3. Direkter nächster Schritt für Codex, 4. Zeit- und Aufwandskalkulation bis zur vollständigen Fertigstellung, 5. Wichtigste Befehle, Echten Chat & D1-Gedächtnis mit RunPod testen, Übergabe an Codex: Personal AI – Stand 27. Oktober 2026 (00:10 Uhr)

### Community 17 - "Personal AI 2.0 – deine Schritte für Phase 0"
Cohesion: 0.29
Nodes (6): 1. Alte Daten sichern (Windows-PC, im Projektordner), 2. Laufende Kosten stoppen, 3. Modal-Konto anlegen (das einzige neue Konto), 4. Optional: Cloudflare-Token für automatische Deploys, Personal AI 2.0 – deine Schritte für Phase 0, Was Claude in Phase 0 selbst erledigt

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `miniflare` connect `package.json` to `runtime.test.js`, `worker.js`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10256410256410256 - nodes in this community are weakly interconnected._
- **Why does `jose` connect `package.json` to `runtime.test.js`, `worker.js`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `runtime.test.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09247311827956989 - nodes in this community are weakly interconnected._
- **Should `Betrieb und Deployment` be split into smaller, more focused modules?**
  _Cohesion score 0.0735632183908046 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09782608695652174 - nodes in this community are weakly interconnected._
- **Should `windows` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._