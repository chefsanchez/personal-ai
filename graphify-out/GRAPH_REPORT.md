# Graph Report - personal-ai  (2026-12-18)

## Corpus Check
- 76 files · ~51,212 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonc 1)

## Summary
- 629 nodes · 1311 edges · 30 communities (26 shown, 4 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7e028b0d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.tsx
- connector.mjs
- README.md
- devDependencies
- app
- chat.ts
- Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €
- auth.ts
- helpers.ts
- compilerOptions
- main.tsx
- serve.py
- scripts
- Betrieb
- Unser Modell auf dem eigenen Server
- steps
- Einrichtung in 4 Schritten
- Personal AI 2.0 – deine Schritte für Phase 0
- Personal AI 2.0 – Hinweise für Claude
- Personal AI 2.0
- tsconfig.json
- prompt.ts
- dependencies
- package.json
- vite.config.ts
- Markdown.tsx
- Einrichten (einmalig, etwa 15 Minuten)
- Einrichten
- allowScripts
- @cloudflare/vitest-plugin

## God Nodes (most connected - your core abstractions)
1. `Icon()` - 24 edges
2. `api()` - 21 edges
3. `HttpError` - 19 edges
4. `Chat()` - 19 edges
5. `MeScreen()` - 19 edges
6. `App()` - 18 edges
7. `StudentBridge` - 17 edges
8. `scripts` - 17 edges
9. `ErrorNotice()` - 14 edges
10. `toast()` - 14 edges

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

## Communities (30 total, 4 thin omitted)

### Community 0 - "app.tsx"
Cohesion: 0.06
Nodes (85): preact, ApiError, AuthState, ChatEvent, ChatMessage, ChatRequest, ConversationDetail, ConversationSummary (+77 more)

### Community 1 - "connector.mjs"
Cohesion: 0.11
Nodes (16): all, entries, files, html, preloads, ALLOWED_PATHS, backend, config (+8 more)

### Community 3 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, @babel/core@7.29.21, @playwright/test@1.66.1, typescript@7.1.2, vitest@5.1.2, workbox-build@7.4.1, workbox-window@7.4.1, @babel/core (+4 more)

### Community 4 - "app"
Cohesion: 0.07
Nodes (30): env, name, runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group (+22 more)

### Community 5 - "chat.ts"
Cohesion: 0.07
Nodes (59): accountState(), awakeUntil(), bookActivity(), bookStudentActivity(), BudgetAccount, BudgetConfig, budgetConfig(), BudgetState (+51 more)

### Community 6 - "Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €"
Cohesion: 0.09
Nodes (20): Ordner, 1. Funktionen, 2. Lehrer und Schüler im Detail, 3. Coding-Agent im Detail (`src/web/code/`, `src/worker/agent/`), 3b. Die weiteren Features, technisch, 4. Design: ruhig und hochwertig, 4b. Qualitätsprogramm: flüssig und ohne Bugs, 5. Technik (+12 more)

### Community 7 - "auth.ts"
Cohesion: 0.08
Nodes (46): hono, Role, createApp(), app, scheduled(), base64url(), encoder, randomToken() (+38 more)

### Community 8 - "helpers.ts"
Cohesion: 0.09
Nodes (26): vitest, loginVia(), registerVia(), b64url(), Cbor, cbor(), concat(), derSignature() (+18 more)

### Community 9 - "compilerOptions"
Cohesion: 0.06
Nodes (31): compilerOptions, exactOptionalPropertyTypes, isolatedModules, module, moduleResolution, noEmit, noFallthroughCasesInSwitch, noImplicitOverride (+23 more)

### Community 10 - "main.tsx"
Cohesion: 0.12
Nodes (13): Ablauf einer Chat-Nachricht, Architektur, Brückenprotokoll (JSON-Textnachrichten), Oberfläche, Sicherheit, Unser Modell: Hauptweg und Reserve, Überblick, FrameBuffer (+5 more)

### Community 11 - "serve.py"
Cohesion: 0.13
Nodes (5): adapter_modules(), download(), main(), serve(), vllm_command()

### Community 12 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, build, check, connector, db:migrate:local, db:migrate:remote, deploy, deploy:cloudflare (+9 more)

### Community 13 - "Betrieb"
Cohesion: 0.25
Nodes (8): Ausliefern über Cloudflare (Workers Builds) – der gewählte Weg, Bekannte Hinweise, Betrieb, Einstellungen (`wrangler.jsonc` → `vars`), Erstes Deployment von Hand (Alternative), Kostenschutz – zuerst, Updates, Wartung

### Community 14 - "Unser Modell auf dem eigenen Server"
Cohesion: 0.29
Nodes (7): Alternative: feste Adresse, Alternative: Modal, Automatisch mit dem Rechner starten, Optional: Unser Modell auf dem eigenen Server, So funktioniert es, Training auf dem eigenen Rechner (ab Phase 4), Welche Grafikkarte reicht wofür?

### Community 15 - "steps"
Cohesion: 0.07
Nodes (29): concurrency, cancel-in-progress, group, env, runs-on, steps, timeout-minutes, default (+21 more)

### Community 16 - "Einrichtung in 4 Schritten"
Cohesion: 0.40
Nodes (5): 1. Geheimen Schlüssel festlegen, 2. Modell lokal starten, 3. Verbindungsprogramm einrichten, 4. Starten, Einrichtung in 4 Schritten

### Community 17 - "Personal AI 2.0 – deine Schritte für Phase 0"
Cohesion: 0.25
Nodes (8): 1. Alte Daten sichern (Windows-PC, im Projektordner), 2. Laufende Kosten stoppen, 3. Modal-Konto anlegen (unser Modell), 4. RunPod stilllegen, 5. Optional: Cloudflare-Token für automatische Deploys, Danach: erstes Deployment, Personal AI 2.0 – deine Schritte, Was Claude in Phase 0 selbst erledigt

### Community 19 - "Personal AI 2.0"
Cohesion: 0.40
Nodes (5): Doku, Lokal starten, Personal AI 2.0, Prüfen, Stand

### Community 21 - "prompt.ts"
Cohesion: 0.18
Nodes (15): ChatMode, RouteReason, asData(), fitHistory(), MAX_CONTEXT_CHARS, MAX_CONTEXT_MESSAGES, MAX_MESSAGE_CHARS, systemPrompt() (+7 more)

### Community 22 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, dompurify@3.5.1, hono@5.0.3, marked@18.4.2, preact@11.3.0, @simplewebauthn/browser@14.2.0, @simplewebauthn/server@14.2.1, dompurify (+3 more)

### Community 23 - "package.json"
Cohesion: 0.20
Nodes (9): description, wrangler@4.176.0, engines, node, name, private, type, version (+1 more)

### Community 24 - "vite.config.ts"
Cohesion: 0.22
Nodes (8): @cloudflare/vite-plugin@1.72.3, @preact/preset-vite@2.10.6, vite@8.4.4, vite-plugin-pwa@2.0.0, @cloudflare/vite-plugin, @preact/preset-vite, vite, vite-plugin-pwa

### Community 25 - "Markdown.tsx"
Cohesion: 0.43
Nodes (6): Block, Markdown(), cache, marked, renderMarkdown(), splitBlocks()

### Community 26 - "Einrichten (einmalig, etwa 15 Minuten)"
Cohesion: 0.29
Nodes (7): 1. Serverless-Endpoint anlegen, 2. API-Schlüssel, 3. In der App eintragen, Einrichten (einmalig, etwa 15 Minuten), Kostenschutz – bitte zuerst prüfen, Reserve auf RunPod (derzeit nicht genutzt), Was du erwarten kannst

### Community 27 - "Einrichten"
Cohesion: 0.67
Nodes (3): Am einfachsten: per GitHub-Action (nichts installieren), Einrichten, Oder von Hand

### Community 28 - "allowScripts"
Cohesion: 0.40
Nodes (5): allowScripts, esbuild@0.28.1, esbuild@0.28.2, workerd@1.20261210.1, workerd@1.20261216.1

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architektur` connect `main.tsx` to `Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Should `app.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06253369272237197 - nodes in this community are weakly interconnected._
- **Why does `StudentBridge` connect `Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €` to `chat.ts`, `auth.ts`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Should `connector.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11333333333333333 - nodes in this community are weakly interconnected._
- **Why does `hono` connect `auth.ts` to `chat.ts`, `dependencies`, `package.json`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Should `app` be split into smaller, more focused modules?**
  _Cohesion score 0.07096774193548387 - nodes in this community are weakly interconnected._
- **Should `chat.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07229832572298325 - nodes in this community are weakly interconnected._