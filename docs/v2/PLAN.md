# Personal AI 2.0 – eigenes Coding-Modell, das von einem Lehrer lernt, für 0 €

## Context

Die alte App (v0.4.0) war ein Chatfenster an einem bezahlten GPU-Server, der fast immer aus war: wenig Nutzen, laufende Kosten. Sie wird **komplett von null** neu gebaut:
- als installierbare Web-App für **iPhone und Android** (dazu iPad und Desktop)
- für Freunde, Familie und ausgewählte Personen
- mit Passkey-Anmeldung
- im Design **ruhig und hochwertig**, flüssig und ohne Bugs
- **dauerhaft kostenlos**

**Kern:** ein **eigenes Modell, das jeder anlernen kann, das automatisch dazulernt und beim Programmieren extrem stark ist**. Dazu ein vollwertiger **Coding-Agent**.

> **Änderung vom 18.12.2026 (während Phase 2):** „Unser Modell“ läuft **nur auf Modal**: 30 $ Gratis-Guthaben pro Monat **plus höchstens 10 € (11 $), die du selbst zahlst**. Abgesichert ist das durch das Spend Limit in Modal und den Guthaben-Wächter im Worker. Ist beides aufgebraucht, antwortet der Lehrer. Nichts wird lokal gehostet. Ausgeschaltet vorbereitet sind eine RunPod-Reserve (`docs/RESERVE-RUNPOD.md`) und ein eigener Rechner über die Brücke (`docs/EIGENER-SERVER.md`). Damit gilt statt „immer 0 €“: **höchstens 10 € im Monat, von dir festgelegt**.

**Gewählte Modell-Strategie: Lehrer und eigener Schüler.** Grundlage ist die Recherche vom 18.12.2026; Zahlen von Drittseiten werden in Phase 0 an den offiziellen Seiten bestätigt.

| Rolle | Modell | Wo | Warum |
|---|---|---|---|
| **Schüler = „Unser Modell“** | **Qwen3.6-27B** (offen, Apache 2.0, mit Bildverständnis) | **Modal**, Gratis-Guthaben von 30 $ pro Monat plus höchstens 10 € selbst bezahlt | Laut Qwen 77,2 % bei SWE-bench Verified. Dichtes Modell, deshalb gut mit LoRA trainierbar. Eigene Gewichte, echte Lernschritte. |
| **Lehrer** | stärkstes offenes Coding-Modell auf Workers AI, **Kimi K2.7-code oder GLM-5.2** (Auswahl in Phase 0) | **Cloudflare Workers AI**, Gratis-Kontingent | Spitzen-Coding für schwere Aufgaben. Liefert geprüfte Lösungen, von denen der Schüler lernt. |
| Hilfsmodelle | Bilderzeugung (FLUX), Whisper, `bge-m3`-Embeddings | Workers AI | Bilder, Sprache, Suche |

**Konten:** Cloudflare und GitHub hast du schon. **Neu ist nur Modal**, mit Karte und einem Spend Limit von 11 $ (≈ 10 €) pro Monat. Dass die Anmeldung dort per GitHub oder Google geht, wird in Phase 0 bestätigt. Kaggle, Groq, Gemini und andere fallen weg.

**Ehrliche Grenzen:**
- **Modal-Budget:** 30 $ geschenkt plus höchstens 11 $ (≈ 10 €) selbst bezahlt pro Monat, zusammen grob 20 GPU-Stunden für Betrieb und 2–4 Trainingsläufe. Der Schüler schläft, wenn niemand ihn braucht. Beim Öffnen der App wird er vorgewärmt, damit der Kaltstart (etwa 1–2 Minuten) meist nicht spürbar ist. Ist das Monatsbudget fast aufgebraucht, übernimmt automatisch der Lehrer. Mehr als dein Spend Limit wird nie abgebucht.
- **Lehrer-Kontingent:** Workers AI gibt 10.000 Neurons pro Tag. Große Lehrer-Modelle sind teuer pro Token, darum nur einige Dutzend schwere Aufgaben pro Tag. Der Router setzt den Lehrer gezielt ein.
- **Lernen:** Der Schüler lernt durch Training vor allem **Stil, Verhalten und Lösungswege**. **Fakten** lernt er zuverlässiger über Gedächtnis, Wissensbasis und Beispiele.
- **Coding:** Ausgeführt werden Python, JavaScript/TypeScript, SQL und HTML/CSS im Browser. Andere Sprachen schreibt die KI, kann sie im Browser aber nicht laufen lassen.
- **Deep Research** nutzt ohne Suchmaschinen-Konto freie Quellen: Wikipedia, Wikidata, arXiv, OpenAlex, RSS-Feeds und mitgegebene Links.
- **On-Device-Modus** nur mit WebGPU: ein aktuelles iOS mit Safari oder Android 12+ mit Chrome 121+.

---

## 1. Funktionen

| # | Feature | Was du davon hast |
|---|---|---|
| 1 | **Unser Modell, das dazulernt** | Euer eigenes Qwen3.6-27B. Es lernt **sofort** aus Korrekturen und Beispielen und **automatisch** durch echtes Training: aus euren Lehrbeispielen und aus Lösungen des Lehrers, die nachweislich funktionieren. Eine neue Version geht nur live, wenn sie messbar besser ist. |
| 2 | **Coding-Agent** | Baut ganze Apps mit Live-Vorschau, führt Code und Tests im Browser aus, repariert selbst, bis alles grün ist. Code-Karte für große Repos, Branches und PRs auf GitHub, nutzbar als API in VS Code. Dazu der Code-Interpreter für Daten. |
| 3 | **Deep Research** | Ein Agent liest viele Quellen und schreibt einen Bericht mit Zitaten; er läuft im Hintergrund, eine Push-Nachricht meldet das Ende. |
| 4 | **Wissensbasis mit Zitaten** | Eigene PDFs und Notizen; Antworten zeigen die genaue Fundstelle. |
| 5 | **Teilen und Sprachassistent** | iPhone: Siri und das Teilen-Menü über Kurzbefehle. Android: die App im System-Teilen-Menü, dazu App-Kurzbefehle. |
| 6 | **On-Device-Modus** | Ein kleines Modell direkt auf dem Handy: offline, privat, ohne Kontingent. |
| 7 | **Live-Artefakte** | Mini-Apps, Rechner, Diagramme und Spiele direkt im Chat, per Link teilbar. |

**Grundausstattung, wie bei ChatGPT:**
- Chat mit Live-Antworten, Gesprächsliste, Markdown und Code
- Fotos verstehen
- Bilder erzeugen und im **Bild-Studio** bearbeiten
- Diktieren, Vorlesen, Gesprächsmodus
- Gedächtnis, eigene Anweisungen, Bibliothek

---

## 2. Lehrer und Schüler im Detail

### Ausführung des Schülers

**Reserve: RunPod Serverless** (vLLM-Worker, OpenAI-kompatibel)
- Springt ein, wenn das Modal-Guthaben des Monats fast aufgebraucht ist, Modal fehlt oder vor dem ersten Wort ausfällt.
- Eigenes Konto im Guthaben-Wächter, gezählt über alle Tage; wird nie vorgewärmt.

**Optional statt Modal: eigener Rechner** (`server/connector.mjs`, Durable Object `StudentBridge`)
- llama.cpp, Ollama oder vLLM, angebunden über die Brücke ohne Tunnel, Domain oder offenen Port.

**Standard: Modal** (`modal/serve.py`)
- vLLM mit **Qwen3.6-27B in FP8** auf einer 48-GB-GPU (L40S-Klasse) und **LoRA-Adaptern, die sich im laufenden Betrieb wechseln lassen**: neue Version ohne Neustart, alte bleibt für den Rückfall.
- Der Dienst skaliert auf null, wenn niemand ihn nutzt. Modal-Speicher-Snapshots verkürzen den Kaltstart. Öffnet jemand die App, schickt sie ein Vorwärmsignal; die Leerlaufzeit bis zum Einschlafen ist einstellbar (Standard 5 Minuten).
- Der Endpunkt ist OpenAI-kompatibel und nur mit einem geheimen Schlüssel erreichbar, den nur der Cloudflare Worker kennt.
- **Guthaben-Wächter** (`src/worker/ai/budget.ts`): Die GPU-Sekunden werden pro Tag gebucht. Ab etwa 90 % des Monatsguthabens nimmt die App keine neuen Schüler-Aufrufe mehr an; der Router schaltet auf den Lehrer um. Das steht auch so in der App.

### Router (`src/worker/ai/router.ts`)
- **Standard ist der Schüler** für Chat, Code, Bilder verstehen und Werkzeugnutzung.
- **Zum Lehrer geht es**, wenn:
  - die Aufgabe als schwer eingestuft ist,
  - der Schüler im Agenten zweimal an Tests scheitert,
  - der Nutzer „Lehrer fragen“ wählt,
  - das Modal-Guthaben fast aufgebraucht ist.
- Unter jeder Antwort steht ein kleines Etikett, „Unser Modell v7“ oder „Lehrer“. **„Vergleichen“** zeigt beide Antworten nebeneinander; die bessere Wahl wird zum Lernsignal.

### So lernt der Schüler
- **Von euch:**
  - 👍/👎 unter jeder Antwort.
  - **„Besser so“:** korrigieren oder selbst schreiben.
  - **Lehr-Modus:** Übungsfragen beantworten oder Regeln festlegen.
  - **Herausforderungen:** Die App zeigt Fragen, bei denen der Schüler schwach ist.
- **Vom Lehrer, das ist Destillation:** Löst der Lehrer eine Aufgabe, an der der Schüler gescheitert ist, und sind die **Tests grün**, wird die Lösung samt Lösungsweg ein Trainingsbeispiel. Aus dem gescheiterten Schülerversuch und der Lehrer-Lösung wird ein Vorher-nachher-Paar. So wird der Schüler genau dort besser, wo er schwach ist.
- **Von sich selbst:** Jeder Agenten-Lauf mit grünen Tests wird ein positives Beispiel.
- **Sofort wirksam:** Freigegebene Beispiele bekommen ein Embedding. Die ähnlichsten werden bei neuen Fragen als Vorlage mitgegeben (dynamisches Few-Shot), schon vor dem nächsten Training.

### Automatisches Training (`modal/train.py`, geplante Modal-Funktion)
1. Auslöser: wöchentlich, sobald mindestens 50 neue Beispiele da sind, oder per „Jetzt trainieren“ vom Betreiber. Das Guthaben wird vorher geprüft.
2. Die freigegebenen Beispiele kommen über einen Dienst-Schlüssel aus dem Worker.
3. **Bereinigung:** Dubletten entfernen, persönliche Daten per Muster und Modellprüfung entfernen, schwache Beispiele aussortieren.
4. **LoRA-Training mit Unsloth** (QLoRA) auf einer einzelnen GPU, mit begrenzter Laufzeit (Standard höchstens 60 Minuten).
5. **Bewertung als Hürde:** ein fester Testsatz, der nie trainiert wird. Er enthält Code-Aufgaben mit Tests (Bestehensquote), eure 👍-Lieblingsfragen und Regeltests. **Nur wenn die neue Version besser ist und nichts schlechter wird**, wird sie freigegeben.
6. Der Adapter wird im Modal-Volume abgelegt, der Worker aktiviert die neue Version. Die alte bleibt für einen Rückfall mit einem Tipp erhalten.

### In der App: Bereich „Unser Modell“
- Version, Herkunft der Beispiele (von euch oder vom Lehrer), Testergebnisse im Verlauf
- Anteil der Fragen, die der Schüler schon allein schafft
- Modal-Guthaben dieses Monats, nächstes Training
- eigene Beiträge ansehen und zurückziehen

### Datenschutz
Trainingsmaterial entsteht nur aus ausdrücklich freigegebenen Beispielen und aus Coding-Läufen von Personen, die das Lernen dafür eingeschaltet haben. Private Chats und private Repos werden nie automatisch genutzt. Anfragen gehen nur an Cloudflare, euren eigenen Modal-Dienst und euren eigenen RunPod-Endpoint.

---

## 3. Coding-Agent im Detail (`src/web/code/`, `src/worker/agent/`)

- **Ausführung im Browser, gratis:**
  - Python mit Pyodide (inklusive pytest, numpy, pandas) und Ruff-wasm
  - JavaScript/TypeScript: esbuild-wasm, TypeScript-Compiler, ein Test-Runner im Stil von Vitest, Ausführung in einem isolierten Worker
  - SQL mit SQLite-wasm
  - Web-Apps mit **Live-Vorschau** im Sandbox-Ursprung; Fehler aus der Vorschau gehen automatisch an den Agenten zurück
  - virtuelles Projekt in IndexedDB, versioniert mit isomorphic-git, Rückgängig pro Schritt
- **Agenten-Schleife:**
  - Ablauf: Plan → lesen und suchen → Änderung als Diff → Tests, Typprüfung, Lint → reparieren. Das wiederholt sich, bis alles grün ist, höchstens 25 Schritte.
  - Werkzeuge: `list_files`, `read_file`, `search_code`, `code_map`, `apply_patch`, `run`, `run_tests`, `typecheck`, `lint`, `preview_errors`.
  - Bei schweren Aufgaben erzeugt der Schüler 2–3 Kandidaten, die Tests wählen; erst danach wird der Lehrer gefragt.
  - Die Sitzung liegt in einem Durable Object und überlebt das Schließen der App.
- **Code-Karte (graphify-Prinzip):** web-tree-sitter baut einen Graphen aus Symbolen, Importen und Aufrufen, dazu Embeddings. Der Agent bekommt nur die relevanten Ausschnitte; die Karte ist auch als Ansicht in der App da.
- **GitHub, mit deinem vorhandenen Konto:**
  - Anmeldung über eine GitHub App, nur für freigegebene Repos; der Worker leitet die API-Aufrufe weiter.
  - Der Agent arbeitet auf einem eigenen Branch, committet und erstellt auf Wunsch einen PR; dazu PR-Reviews.
  - **Push nur nach deinem Tipp.**
- **Code-Modus in der Oberfläche:**
  - Desktop: Dateibaum, CodeMirror 6, **Diff mit Annehmen oder Ablehnen pro Änderung**, Tests und Terminal, Vorschau.
  - Handy: dieselben Teile als Tabs.
  - Fortschritt live: „Schritt 7/25 · 12 von 14 Tests grün“.
- **Im Editor nutzen:**
  - ein OpenAI-kompatibler Endpunkt `/v1/chat/completions` mit persönlichem, widerrufbarem Schlüssel, für VS Code (z. B. Continue), Cursor, Aider
  - ein MCP-Server für Wissensbasis, Gedächtnis und Code-Karte

## 3b. Die weiteren Features, technisch

- **Deep Research:**
  - Läuft als **Cloudflare Workflow**; Ersatz wäre ein Durable Object mit Alarmen.
  - Schritte: Teilfragen planen, Quellen abfragen, Seiten lesen, Fakten mit Quelle notieren, Widersprüche prüfen, Bericht mit Zitaten schreiben.
  - Fortschritt live; **Web-Push** am Ende (VAPID).
- **Wissensbasis:** `AI.toMarkdown`, dann Abschnitte, dann **Hybrid-Suche** aus D1-FTS5 und `bge-m3` (Reciprocal Rank Fusion). `[1]`-Zitate öffnen die Fundstelle; Sammlungen sind privat oder geteilt.
- **Teilen und Sprachassistent:**
  - Android: Web Share Target und `shortcuts` im Manifest.
  - iPhone: ein widerrufbarer Kurzbefehl-Schlüssel nur für `POST /api/quick`, dazu eine Einrichtungsseite für Siri und das Teilen-Menü.
- **On-Device:** WebLLM mit einem 1–2-GB-Modell, transformers.js für Hintergrund-Entfernung und Whisper lokal. Mit „Privat“ bleibt der Verlauf nur auf dem Gerät.
- **Live-Artefakte:** iframe mit `sandbox="allow-scripts"` auf eigener Ursprungs-Domain, einem Mini-Worker `personal-ai-sandbox`. Versionen, widerrufbarer öffentlicher Link.
- **Bilder:** Der Schüler versteht Bilder selbst (Qwen3.6 hat Bildverständnis eingebaut). Erzeugen und KI-Bearbeiten über FLUX auf Workers AI; einfache Bearbeitung im Browser.

---

## 4. Design: ruhig und hochwertig

| Element | Festlegung |
|---|---|
| Schrift | Systemschrift (SF Pro auf iOS, Roboto auf Android), Größen 34 / 22 / 17 / 15 / 13, wachsen mit der Systemschriftgröße |
| Farben hell | Hintergrund `#FAFAF8`, Flächen `#FFFFFF`, Text `#1C1C1E`, Nebentext `#6E6E73`, Linien `#E8E8E4` |
| Farben dunkel | Hintergrund `#0E0E10`, Flächen `#1A1A1D`, Text `#F2F2F2`, Nebentext `#9A9AA0` |
| Akzent | ruhiges Indigo `#5B5BD6` (dunkel `#7C7CF0`), sparsam eingesetzt, mindestens WCAG AA |
| Formen | 8-pt-Raster, Ecken 14 / 22 px, Schatten nur bei schwebenden Elementen, Glas nur bei Tab- und Eingabeleiste |
| Bewegung | 200 ms, Feder-Kurven; entfällt bei „Bewegung reduzieren“ |
| Icons | Lucide |

**Bildschirme:**
- **Heute:** Schnellaktionen, laufende Recherchen und Agenten, „Weiter, wo du warst“, Kontingent und Guthaben, „Hilf unserem Modell“.
- **Chat:** ＋ (Foto, Kamera, Datei, Wissen), Modus-Chips (Code · Recherche · Privat · Lehrer), Mikrofon. Unter jeder Antwort 👍 👎 · Besser so · Vergleichen · Kopieren · Vorlesen und das Modell-Etikett.
- **Code** · **Bild-Studio** · **Wissen** · **Unser Modell** · **Ich** (Betreiberbereich eingeschlossen) · **Anmeldung**.
- **Navigation:** auf dem Handy die Tab-Leiste Heute · Chats · Code · Modell · Ich; auf Tablet und Desktop eine Seitenleiste.

**Plattform-Anpassungen:**
- Die Android-Zurück-Geste schließt zuerst Blätter.
- Tastatur: `interactive-widget=resizes-content` auf Android, `visualViewport` auf iOS.
- Haptik auf Android; Systemleisten-Farben passen sich hell und dunkel an.

**Erst der Klick-Prototyp aller Bildschirme in hell und dunkel, dann der Code.**

## 4b. Qualitätsprogramm: flüssig und ohne Bugs

**Feste Grenzen, die in der CI geprüft werden. Wird eine überschritten, wird der Build rot:**

| Messgröße | Grenze |
|---|---|
| JavaScript der App-Hülle | ≤ 150 KB (gzip); Editor, Laufzeiten, On-Device-KI und Studio laden erst bei Bedarf |
| LCP, Mittelklasse-Android auf 4G simuliert | < 1,5 s; Lighthouse Mobile ≥ 95 bei Performance und Barrierefreiheit |
| INP | < 100 ms |
| CLS | < 0,02 |
| Bildrate | 60 fps, auf 120-Hz-Displays 120 fps; keine Long Tasks > 50 ms während Streams |

**So wird das technisch erreicht:**
- **Stream-Rendering:** Tokens werden pro `requestAnimationFrame` gesammelt; schrittweises Markdown, nur der letzte Block wird neu gezeichnet; das Mitscrollen stoppt beim Hochscrollen.
- **Lange Listen:** Virtualisierung und `content-visibility`; feste Bild-Seitenverhältnisse.
- **Hauptthread frei:** Laufzeiten, WebLLM, transformers.js, Bildbearbeitung (OffscreenCanvas) und das Parsen großer Dateien laufen in Web Workern.
- **Animationen** nur über `transform` und `opacity`; Blätter lassen sich ziehen.
- **Kein Zoom- oder Tastatur-Bug:** Eingabefelder ≥ 16 px, `dvh`, Safe Areas, `overscroll-behavior: contain`.
- **Jeder Zustand gestaltet:** leer, Skelett, Fehler mit „Erneut versuchen“, offline, Kontingent leer, „Unser Modell wacht auf …“ (Vorwärmen).
- **Robust:** Fehlergrenzen pro Bildschirm, Fehler-Log in D1; Updates erst, wenn kein Stream läuft.
- **Barrierefreiheit:** VoiceOver und TalkBack, Fokus, große Systemschrift.
- **Komponenten-Galerie** `/dev/galerie` als Grundlage der Screenshot-Tests.

---

## 5. Technik

Cloudflare läuft im **Free Plan ohne Zahlungsmethode**. Modal läuft im **Starter-Plan ohne Karte**, die RunPod-Reserve nur mit vorhandenem Guthaben ohne automatische Aufladung; beide zusätzlich mit eigenem Guthaben-Wächter. Ein überschrittenes Kontingent führt nur zu Ablehnung, nie zu Kosten.

| Schicht | Wahl |
|---|---|
| Server | Cloudflare Worker mit **Hono** und TypeScript; Durable Objects für Agenten- und Recherche-Sitzungen; Workflows; Cron |
| KI | **Schüler:** Qwen3.6-27B mit vLLM und LoRA auf Modal, Reserve auf RunPod Serverless, optional eigener Rechner über die Brücke. **Lehrer und Hilfsmodelle:** Workers AI. Router, Kontingent- und Guthaben-Buchhaltung im Worker |
| Training | Unsloth-QLoRA mit Bewertungshürde. Der Trainer **holt** sich Aufträge und Beispiele beim Worker ab und meldet das Ergebnis zurück. Er läuft als Modal-Funktion, alternativ auf RunPod oder einem eigenen Rechner. |
| Daten | D1: Nutzer, Chats, Gedächtnis, Wissens-Abschnitte mit FTS5, Lehrbeispiele, Modellversionen, Dateien als BLOBs mit Grenzen pro Person |
| Frontend | Preact, Vite, vite-plugin-pwa, CodeMirror 6; schwere Teile werden erst bei Bedarf in Web Workern geladen |
| Anmeldung | Passkeys (`@simplewebauthn`), HttpOnly-Session, Einladungslinks, Geräte- und API-Schlüssel |

### Projektstruktur
```
src/worker/   index.ts · routes/{auth,chat,quick,images,files,knowledge,research,artifacts,memory,learning,admin}.ts
              ai/{router,student,teacher,budget,quota,tools}.ts · learning/{feedback,examples,fewshot,distill,export,versions}.ts
              agent/{loop,tools,session-do,github,openai-compat,mcp}.ts
              knowledge/{ingest,search}.ts · research/{workflow,sources}.ts · lib/{session,permissions,push,storage}.ts
src/sandbox/  Mini-Worker für Artefakte und Code-Vorschau
src/web/      screens/{Today,Chat,Code,Studio,Knowledge,Library,Model,Me,Login}.tsx · components/*
              code/{editor,diff,filetree,preview,terminal,runtimes/*,codemap,git} · local/ · lib/*
modal/        serve.py · train.py · evaluate.py · clean.py · evalset/ · README.md
migrations/0001_init.sql · test/{worker,e2e,modal} · docs/{ARCHITEKTUR,BETRIEB,MODELL}.md
.github/workflows/check.yml
```

**Aufräumen:** Der alte Code (`src/*.js`, `public/`, `scripts/`, die alten Migrationen, Übergabe-Dokumente) wird entfernt. Der alte Stand bleibt über den Tag `v0.4-legacy` erreichbar. Übernommen werden die Sicherheitsideen aus `src/worker.js` (Größenlimits, `redirect: 'manual'`, Erinnerungen „als Daten, nicht als Anweisungen“) und das App-Icon.

---

## 6. Phasen

0. **Absichern und bestätigen:**
   - Alte D1-Datenbank exportieren, Tag `v0.4-legacy` setzen.
   - **Den RunPod-Pod beenden (terminate)**, bei OpenRouter die Aufladung prüfen, Cloudflare im Free Plan ohne Karte.
   - An den offiziellen Seiten bestätigen: Modal-Starter (Guthaben, keine Karte, Anmeldung), GPU-Preise, Lehrer-Modell und Neuron-Preise auf Workers AI, Qwen3.6-27B-Lizenz, Unsloth-Unterstützung und vLLM mit LoRA.
   - Du: bei Modal anmelden, Karte hinterlegen, **Spend Limit 11 $** setzen und das Token als GitHub-Secret hinterlegen; bei RunPod die automatische Aufladung ausschalten.
1. **Klick-Prototyp** aller Bildschirme, danach deine Freigabe.
2. ✅ **Fundament:** Gerüst, CI, D1, Passkeys, Chat mit Streaming, **Schüler auf Modal** mit Vorwärmen und Guthaben-Wächter (geschenkt + gedeckelter Eigenanteil), ausgeschaltet vorbereitet: RunPod-Reserve und eigener Rechner, **Lehrer und Router**, Galerie und Qualitäts-Checks.
3. **Lernen, Teil 1:** 👍/👎, Besser so, Vergleichen, Lehr-Modus, Few-Shot, Bereich „Unser Modell“.
4. **Lernen, Teil 2:** Trainings-Funktion, Bereinigung, Destillation vom Lehrer, Bewertungshürde, LoRA-Wechsel im laufenden Betrieb, Rückfall. Erster Lauf mit einem kleinen Startdatensatz.
5. **Coding-Agent:** Laufzeiten, Schleife, Code-Modus mit Diff und Vorschau, Code-Karte, GitHub, Endpunkt für Editoren, MCP, Code-Interpreter, Artefakte.
6. **Sehen und Bilder:** Bild-Studio, Bibliothek.
7. **Wissensbasis** und **Gedächtnis**.
8. **Deep Research** mit Push.
9. **Handy-Integration:** Siri, Android-Teilen, Kurzbefehle, On-Device-Modus, Sprache.
10. **Start:**
    - Heute-Ansicht, Betreiberbereich, Rechtliches-Seite, Doku.
    - `wrangler deploy`, `modal deploy` und den RunPod-Endpoint anlegen. Dafür braucht es dein Cloudflare- und Modal-Login oder Tokens mit begrenzten Rechten.

Das Qualitätsprogramm läuft ab Phase 2 mit. Eine Phase ist erst fertig, wenn die Geräte-Matrix grün ist. Nach jeder Phase gibt es einen Commit und einen Push auf `claude/hopeful-feynman-5b3sv2`; einen Pull Request nur auf Wunsch.

## 7. Prüfung

- **`npm test`** in der Worker-Laufzeit mit lokaler D1 und gemocktem Schüler und Lehrer. Geprüft werden:
  - **Datentrennung:** Fremde Chats, Dateien, Sammlungen, Artefakte und Repos sind nicht erreichbar, auch nicht über manipulierte IDs.
  - **Router:**
    - Standard ist der Schüler.
    - Bei schweren Aufgaben, zweimal gescheiterten Tests oder fast leerem Guthaben geht es zum Lehrer.
    - Beim Wechsel geht kein Stream verloren.
  - **Guthaben-Wächter:** Schüler-Aufrufe stoppen ab der Grenze. Kontingent-Buchhaltung, gespeichert wird nach dem Streamen.
  - **Lernen:**
    - Nur freigegebene Beispiele landen im Export.
    - Destillation übernimmt nur Lehrer-Lösungen mit grünen Tests.
    - Der Filter für persönliche Daten greift.
    - Few-Shot zieht die passenden Beispiele.
    - Ein Versionswechsel und der Rückfall funktionieren.
  - **Coding-Agent:**
    - Schrittlimit wird eingehalten.
    - `apply_patch` beschädigt nichts.
    - Der GitHub-Proxy kommt nur an freigegebene Repos und pusht nie ohne Bestätigung.
    - Der OpenAI-kompatible Endpunkt hält Format und Schlüsselprüfung ein.
- **`test/modal`** (Python, in der CI auf der CPU mit einem winzigen Modell):
  - Bereinigung und Datenformat.
  - **Die Bewertungshürde lässt eine schlechtere Version nicht durch.**
  - Rauchtest von Training und Adapter-Laden.
- **Benchmark**, nächtlich mit den echten Modellen, solange Kontingent und Guthaben reichen: 20 eigene Coding-Aufgaben. Die Bestehensquote von Schüler und Lehrer wird verfolgt; nach jedem Training muss die Quote des Schülers steigen oder gleich bleiben.
- **Geräte-Matrix**, Playwright mit WebKit und Chromium: iPhone SE, iPhone 15 Pro Max, Pixel 8, ein Android mit 360 px Breite, iPad und Desktop.
  - Screenshot-Vergleich in hell und dunkel.
  - Lighthouse CI.
  - Flüssigkeitstest mit 500 Nachrichten und einem langen Stream.
  - Tastaturtest; Android-Zurück-Geste und Share Target.
- **`npm run e2e`:**
  - Passkey-Login.
  - Chat mit Stream und Modell-Etikett; „Besser so“ wirkt sofort.
  - Coding-Agent baut eine kleine Web-App mit grünen Tests und Diff.
  - Code-Interpreter mit CSV.
  - Artefakt läuft isoliert, Bild-Studio, Wissens-Zitat.
- **`npm run build`**, `wrangler deploy --dry-run` und ein Modal-Probelauf.
- **Abnahme auf deinem iPhone und einem Android-Handy:**
  - installieren und anmelden; Siri und Android-Teilen
  - flüssiges Streamen und Scrollen
  - „Unser Modell wacht auf“ dauert kurz
  - ein echtes Repo verbinden und einen PR mit grünen Tests bekommen
  - das Modell in VS Code nutzen
  - einmal „Jetzt trainieren“, dann die neue Version mit besserem Testergebnis sehen
  - in den Dashboards von Cloudflare und Modal prüfen, dass **0 € anfallen**
