# Architektur

## Überblick

```
Browser / installierte App (Preact-PWA)
   │  HTTPS, Session-Cookie, SSE für Live-Antworten
   ▼
Cloudflare Worker (Hono, TypeScript) ── D1 (SQLite)
   ├─ 1. Modal (modal/serve.py): unser Modell, 30 $ geschenkt + höchstens 11 $ selbst bezahlt pro Monat
   ├─ 2. Workers AI: Lehrer
   ├─ ausgeschaltet: RunPod Serverless als Reserve
   └─ ausgeschaltet: Durable Object „StudentBridge“ ◄══ WebSocket ══ eigener Rechner (server/connector.mjs)
```

Alles läuft in **einem** Worker: Er liefert die App-Dateien aus (Static Assets, SPA-Fallback), beantwortet `/api/*` und nimmt, falls genutzt, die Brücke vom eigenen Rechner an.

## Ordner

| Ordner | Inhalt |
|---|---|
| `src/worker/` | Einstieg `index.ts` (fetch + nächtlicher Cron), `app.ts` (Hono-Routen, Fehlerprotokoll) |
| `src/worker/routes/` | `auth` (Passkeys, Sessions), `me` (Profil, Geräte, Betreiberbereich), `chat` (SSE-Chat, Gespräche), `status` (Modellstatus, Vorwärmen, Brücke) |
| `src/worker/ai/` | `router` (Schüler oder Lehrer), `student` (Hauptweg und Reserve), `teacher`, `budget` (Guthaben für Modal und RunPod), `quota` (Tageskontingente), `prompt`, `stream` (SSE-Parser) |
| `src/worker/bridge/` | `StudentBridge`, das Durable Object für den eigenen Rechner |
| `src/worker/lib/` | HTTP-Helfer, Krypto, Sessions, Rate-Limits |
| `src/shared/api.ts` | Typen, die Worker und App gemeinsam nutzen |
| `src/web/` | App: `screens/`, `components/`, `lib/` (API, Router, Passkey, Markdown, Stream-Puffer) |
| `server/` | `connector.mjs` für den eigenen Rechner (Node ≥ 22, ohne Abhängigkeiten) |
| `modal/` | `serve.py`: unser Modell auf Modal |
| `migrations/` | D1-Schema |
| `test/worker/` | Tests in der echten Worker-Laufzeit |

## Ablauf einer Chat-Nachricht

1. `POST /api/chat` prüft Session, Herkunft (Same-Origin), Größe und Rate-Limit und **reserviert** atomar einen Platz im Tageskontingent.
2. Die Nutzernachricht wird gespeichert. Im privaten Modus wird nichts gespeichert; der Verlauf kommt dann vom Gerät.
3. `route()` entscheidet:
   - **Standard:** der Schüler.
   - Der Schüler läuft auf **Modal**. Ist die (derzeit ausgeschaltete) RunPod-Reserve eingerichtet, springt sie ein, wenn das Monatsbudget fast aufgebraucht oder Modal nicht eingerichtet ist (Grund `reserve`).
   - **Lehrer**, wenn eine der folgenden Bedingungen zutrifft:
     - die Person wählt ihn
     - kein Weg zum Schüler ist frei (nicht eingerichtet oder beide Guthaben aufgebraucht)
     - die Aufgabe ist schwer (Schwierigkeit ≥ 4)
4. Die Antwort wird als SSE gestreamt: `meta` → `route` → (`waking`, nur bei schlafender Cloud-GPU) → `delta`… → `done`/`error`.
   - Fällt ein Weg **vor dem ersten Wort** aus, wechselt der Worker ohne Abbruch: Modal → Reserve → Lehrer.
   - Die Arbeit läuft in `waitUntil`, damit ein Verbindungsabbruch nichts halb speichert.
5. Danach wird die Antwort gespeichert (Status `done`, `partial` oder `error`) und das Kontingent gebucht.

## Unser Modell: Hauptweg und Reserve

| Weg | Einstellung | Abrechnung |
|---|---|---|
| **Modal** (Standard) | `STUDENT_HOSTING = "modal"`, Secret `STUDENT_URL`, Schlüssel `STUDENT_KEY` | monatlich: `MODAL_MONTHLY_BUDGET_USD` geschenkt + `MODAL_EXTRA_USD` selbst bezahlt; Vorwärmen beim Öffnen der App |
| RunPod-Reserve (aus) | Secrets `RESERVE_URL` + `RESERVE_KEY`, `RESERVE_BUDGET_USD` > 0 | einmaliges Guthaben, gezählt über alle Tage; wird nie vorgewärmt |
| Eigener Rechner (optional, statt Modal) | `STUDENT_HOSTING = "self"`; ohne `STUDENT_URL` über die **Brücke** | keine |

Jeder Weg hat seinen eigenen Schlüssel, der nur an genau diesen Dienst geht. Die Guthaben werden getrennt gebucht (`budget_daily.gpu_seconds` bzw. `reserve_seconds`), jeweils vorsichtig mit Kaltstart und Leerlauf geschätzt.

### Brückenprotokoll (JSON-Textnachrichten)

- **Worker → Rechner:** `{t:'req', id, path, body}`, `{t:'cancel', id}`
- **Rechner → Worker:** `{t:'hello', backend, models}`, `{t:'head', id, status}`, `{t:'chunk', id, data}`, `{t:'end', id}`, `{t:'err', id, message}`
- **Anmeldung:** über WebSocket-Subprotokolle `pa-bridge.v1` und `key.<STUDENT_KEY>`, Vergleich in konstanter Zeit. Pro IP sind höchstens 30 Versuche in 10 Minuten erlaubt.
- **Erlaubte Pfade:** Weitergeleitet wird nur `/v1/chat/completions`.
- **Lebenszeichen:** Ping/Pong beantwortet Cloudflare ohne das Durable Object zu wecken (Hibernation).
- **Zeitgrenzen:** 150 s bis zur ersten Antwort, 60 s zwischen Teilstücken.

## Sicherheit

- **Passkeys** (WebAuthn): Challenges gelten nur einmal und laufen nach 5 Minuten ab. Der Zähler wird geprüft.
- **Erster Betreiber:** nur mit `SETUP_TOKEN` und nur, solange es noch niemanden gibt.
- **Weitere Personen:** nur mit einer einmaligen Einladung. Der Code steht im URL-Fragment und erreicht so keine Server-Logs.
- **Sessions:** In der Datenbank liegt nur ein SHA-256-Hash. Cookie `__Host-pa_session` mit HttpOnly, Secure und SameSite=Lax, 30 Tage gleitend.
- **Schreibende Anfragen:** nur von der eigenen Herkunft (`Origin` / `Sec-Fetch-Site`) und nur mit `Content-Type: application/json`, mit Größenlimits.
- **Datentrennung:** Jede Abfrage ist an `user_id` gebunden. Fremde IDs ergeben 404.
- **Erinnerungen:** Sie gehen als **Daten**, nicht als Anweisungen, in den Prompt (`<notizen>`-Block, spitze Klammern ersetzt).
- **Ausgehende Aufrufe:** mit `redirect: 'manual'`. Der Schlüssel geht nur an den eigenen Dienst.
- **Markdown:** wird mit DOMPurify bereinigt. Eine strenge CSP steht in `public/_headers`.

## Oberfläche

- **Rahmen:** Preact mit eigenem kleinem Router. Auf dem Handy eine Tab-Leiste, ab 900 px eine Seitenleiste.
- **Live-Antworten:** Teilstücke werden pro `requestAnimationFrame` gesammelt (`FrameBuffer`). Markdown wird blockweise zwischengespeichert, damit nur der letzte Block neu gezeichnet wird.
- **PWA:** vite-plugin-pwa mit `registerType: 'prompt'`. Updates werden erst angewandt, wenn die App im Hintergrund ist und kein Stream läuft.
- **Fehler:** Jede Seite hat eine eigene Fehlergrenze. Fehler im Browser landen im Fehlerprotokoll (`error_log`), das der Betreiber einsehen kann.
