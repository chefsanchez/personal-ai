# Graph Report - personal-ai  (2026-12-18)

## Corpus Check
- 73 files · ~47,625 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: .example 2, (none) 2, .jsonc 1)

## Summary
- 579 nodes · 1249 edges · 21 communities (19 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e3eefab8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.tsx
- connector.mjs
- README.md
- package.json
- app
- chat.ts
- Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €
- auth.ts
- helpers.ts
- compilerOptions
- StudentBridge
- serve.py
- scripts
- Betrieb
- Unser Modell auf dem eigenen Server
- 2. Lehrer und Schüler im Detail
- Einrichtung in 4 Schritten
- Personal AI 2.0 – deine Schritte für Phase 0
- Personal AI 2.0 – Hinweise für Claude
- Personal AI 2.0
- tsconfig.json

## God Nodes (most connected - your core abstractions)
1. `Icon()` - 24 edges
2. `api()` - 21 edges
3. `Chat()` - 19 edges
4. `MeScreen()` - 19 edges
5. `HttpError` - 19 edges
6. `App()` - 18 edges
7. `StudentBridge` - 17 edges
8. `scripts` - 16 edges
9. `toast()` - 14 edges
10. `ErrorNotice()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Ablauf einer Chat-Nachricht` --references--> `route()`  [INFERRED]
  docs/ARCHITEKTUR.md → src/worker/ai/router.ts
- `Ausführung des Schülers` --references--> `StudentBridge`  [INFERRED]
  docs/v2/PLAN.md → src/worker/bridge/student-bridge.ts
- `Oberfläche` --references--> `FrameBuffer`  [INFERRED]
  docs/ARCHITEKTUR.md → src/web/lib/stream-buffer.ts
- `Ordner` --references--> `StudentBridge`  [INFERRED]
  docs/ARCHITEKTUR.md → src/worker/bridge/student-bridge.ts
- `Harness` --calls--> `createApp()`  [EXTRACTED]
  test/worker/helpers.ts → src/worker/app.ts

## Import Cycles
- None detected.

## Communities (21 total, 2 thin omitted)

### Community 0 - "app.tsx"
Cohesion: 0.06
Nodes (81): preact, Me, StatusResponse, App(), Auth, BoundaryState, ErrorBoundary, ErrorNotice() (+73 more)

### Community 1 - "connector.mjs"
Cohesion: 0.11
Nodes (16): all, entries, files, html, preloads, ALLOWED_PATHS, backend, config (+8 more)

### Community 2 - "README.md"
Cohesion: 0.36
Nodes (3): Einrichten, Kostenschutz, Modal (Alternative zum eigenen Server)

### Community 3 - "package.json"
Cohesion: 0.05
Nodes (49): allowScripts, esbuild@0.28.1, esbuild@0.28.2, workerd@1.20261210.1, workerd@1.20261216.1, dependencies, dompurify@3.5.1, hono@5.0.3 (+41 more)

### Community 4 - "app"
Cohesion: 0.07
Nodes (30): env, name, runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group (+22 more)

### Community 5 - "chat.ts"
Cohesion: 0.06
Nodes (67): ChatEvent, ChatMessage, ChatMode, ChatRequest, ConversationDetail, ConversationSummary, ModelKind, PasskeyInfo (+59 more)

### Community 6 - "Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €"
Cohesion: 0.18
Nodes (11): 1. Funktionen, 3. Coding-Agent im Detail (`src/web/code/`, `src/worker/agent/`), 3b. Die weiteren Features, technisch, 4. Design: ruhig und hochwertig, 4b. Qualitätsprogramm: flüssig und ohne Bugs, 5. Technik, 6. Phasen, 7. Prüfung (+3 more)

### Community 7 - "auth.ts"
Cohesion: 0.07
Nodes (52): hono, ApiError, AuthState, InviteInfo, MeResponse, Role, SessionInfo, createApp() (+44 more)

### Community 8 - "helpers.ts"
Cohesion: 0.09
Nodes (25): vitest, loginVia(), registerVia(), b64url(), Cbor, cbor(), concat(), derSignature() (+17 more)

### Community 9 - "compilerOptions"
Cohesion: 0.06
Nodes (31): compilerOptions, exactOptionalPropertyTypes, isolatedModules, module, moduleResolution, noEmit, noFallthroughCasesInSwitch, noImplicitOverride (+23 more)

### Community 10 - "StudentBridge"
Cohesion: 0.09
Nodes (16): Ablauf einer Chat-Nachricht, Architektur, Brückenprotokoll (JSON-Textnachrichten), Oberfläche, Ordner, Sicherheit, Unser Modell: zwei Wege, Überblick (+8 more)

### Community 11 - "serve.py"
Cohesion: 0.13
Nodes (5): adapter_modules(), download(), main(), serve(), vllm_command()

### Community 12 - "scripts"
Cohesion: 0.12
Nodes (16): scripts, build, check, connector, db:migrate:local, db:migrate:remote, deploy, dev (+8 more)

### Community 13 - "Betrieb"
Cohesion: 0.29
Nodes (7): Bekannte Hinweise, Betrieb, Einstellungen (`wrangler.jsonc` → `vars`), Erstes Deployment, Kostenschutz – zuerst, Updates, Wartung

### Community 14 - "Unser Modell auf dem eigenen Server"
Cohesion: 0.29
Nodes (7): Alternative: feste Adresse, Alternative: Modal, Automatisch mit dem Rechner starten, So funktioniert es, Training auf dem eigenen Rechner (ab Phase 4), Unser Modell auf dem eigenen Server, Welche Grafikkarte reicht wofür?

### Community 15 - "2. Lehrer und Schüler im Detail"
Cohesion: 0.29
Nodes (7): 2. Lehrer und Schüler im Detail, Ausführung des Schülers, Automatisches Training (`modal/train.py`, geplante Modal-Funktion), Datenschutz, In der App: Bereich „Unser Modell“, Router (`src/worker/ai/router.ts`), So lernt der Schüler

### Community 16 - "Einrichtung in 4 Schritten"
Cohesion: 0.40
Nodes (5): 1. Geheimen Schlüssel festlegen, 2. Modell lokal starten, 3. Verbindungsprogramm einrichten, 4. Starten, Einrichtung in 4 Schritten

### Community 17 - "Personal AI 2.0 – deine Schritte für Phase 0"
Cohesion: 0.22
Nodes (8): 1. Alte Daten sichern (Windows-PC, im Projektordner), 2. Laufende Kosten stoppen, 3. Unser Modell: eigener Rechner (Standard), 4. Optional: Cloudflare-Token für automatische Deploys, Danach: erstes Deployment, Nur falls kein passender Rechner da ist: Modal, Personal AI 2.0 – deine Schritte, Was Claude in Phase 0 selbst erledigt

### Community 19 - "Personal AI 2.0"
Cohesion: 0.40
Nodes (5): Doku, Lokal starten, Personal AI 2.0, Prüfen, Stand

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StudentBridge` connect `StudentBridge` to `chat.ts`, `auth.ts`, `2. Lehrer und Schüler im Detail`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Should `app.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.061455525606469004 - nodes in this community are weakly interconnected._
- **Why does `hono` connect `auth.ts` to `package.json`, `chat.ts`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `connector.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11333333333333333 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05152394775036284 - nodes in this community are weakly interconnected._
- **Should `app` be split into smaller, more focused modules?**
  _Cohesion score 0.07096774193548387 - nodes in this community are weakly interconnected._
- **Should `chat.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06282271944922548 - nodes in this community are weakly interconnected._