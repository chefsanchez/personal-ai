# Betrieb

## Kostenschutz – zuerst

- **Cloudflare im Free Plan ohne Zahlungsmethode.** Überschrittene Grenzen führen dann nur zu Ablehnungen, nie zu Rechnungen. Workers AI ist auf 10.000 Neurons pro Tag begrenzt. Die App teilt sie selbst noch einmal ein (`TEACHER_DAILY_NEURONS`, `DAILY_TEACHER_LIMIT`).
- **Modal:** 30 $ Gratis-Guthaben pro Monat plus höchstens 11 $ (≈ 10 €) selbst bezahlt. Das **Spend Limit in Modal** (11 $) ist die harte Grenze; der Guthaben-Wächter im Worker hört schon vorher auf. Dazu `max_containers=1`.
- **RunPod-Reserve:** derzeit aus (`RESERVE_BUDGET_USD = 0`). Falls sie je genutzt wird: nur mit vorhandenem Guthaben, automatische Aufladung aus. Details: [`RESERVE-RUNPOD.md`](RESERVE-RUNPOD.md).
- **Eigener Rechner** (optional): Es fallen keine Cloud-Kosten an, nur Strom.
- Es gibt keine kostenpflichtigen Bibliotheken, keine weiteren Anbieter und keine Analyse-Dienste.

## Ausliefern über Cloudflare (Workers Builds) – der gewählte Weg

Der Worker „personal-ai“ ist im Cloudflare-Dashboard mit diesem GitHub-Repo verbunden. Jeder Push auf `main` geht damit automatisch live; Pushes auf andere Branches werden nur gebaut und geprüft; dabei wird nichts hochgeladen.

Einmalig im Dashboard einrichten:

1. **Datenbank anlegen:** Storage & Databases → D1 → „Create“, Name `personal-ai-v2`. Die angezeigte **Database ID** in `wrangler.jsonc` anstelle von `00000000-…` eintragen (die ID ist kein Geheimnis). Die alte Datenbank `personal-ai-db` der v0.4 wurde gelöscht und wird nicht mehr gebraucht.
2. **Secrets setzen:** Workers & Pages → personal-ai → Settings → Variables and Secrets → „Add“, Typ **Secret**:
   - `SETUP_TOKEN` (mindestens 16 Zeichen, nur für die allererste Anmeldung)
   - `STUDENT_KEY` (mindestens 24 Zeichen, derselbe Wert wie das GitHub-Secret für Modal)
   - `STUDENT_URL` (Adresse aus dem Lauf „Modal ausrollen“; kann auch später kommen)
3. **Build-Einstellungen:** Workers & Pages → personal-ai → Settings → Builds:
   - Build command: `npm run build` (Cloudflare installiert die Pakete vorher selbst mit `npm clean-install`)
   - Deploy command: `npm run deploy:cloudflare` (wendet neue Migrationen an und liefert dann aus)
   - Non-production branch deploy command: `npx wrangler deploy --dry-run` (baut und prüft Branches vollständig, lädt aber nichts hoch; `versions upload` scheitert, solange neue Durable Objects noch nicht ausgeliefert sind)
   - Root directory: leer lassen
   - Die Node-Version (24, mit npm 11) kommt aus der Datei `.node-version`.

Bricht der Build bei den Migrationen mit einem Rechtefehler ab, fehlt dem Build-Token „D1: Edit“. Dann unter Settings → Builds → API token ein Token mit „Edit Cloudflare Workers“ und zusätzlich „D1: Edit“ wählen.

Variablen aus `wrangler.jsonc` überschreiben beim Ausliefern die Klartext-Variablen im Dashboard. Secrets bleiben erhalten.

## Erstes Deployment von Hand (Alternative)

Voraussetzung: `npx wrangler login`, oder ein API-Token mit „Edit Cloudflare Workers“, „D1: Edit“ und „Workers AI: Read“ als `CLOUDFLARE_API_TOKEN`.

1. Datenbank anlegen und die angezeigte `database_id` in `wrangler.jsonc` eintragen, anstelle von `00000000-…`:

   ```bash
   npx wrangler d1 create personal-ai-v2
   ```

2. Schema anwenden:

   ```bash
   npm run db:migrate:remote
   ```

3. Secrets setzen. `SETUP_TOKEN` braucht mindestens 16 Zeichen und wird nur für die allererste Anmeldung gebraucht. `STUDENT_KEY` braucht mindestens 24 Zeichen und ist derselbe Wert wie im Modal-Secret (bzw. in `server/.env` beim eigenen Rechner).

   ```bash
   npx wrangler secret put SETUP_TOKEN
   ```

   ```bash
   npx wrangler secret put STUDENT_KEY
   ```

4. Bauen und ausliefern:

   ```bash
   npm run deploy
   ```

5. Die angezeigte Adresse (`https://personal-ai.<konto>.workers.dev`) öffnen, den Einrichtungscode eingeben und einen Passkey anlegen. Danach bist du Betreiber.

6. Unser Modell anschließen: [`../modal/README.md`](../modal/README.md).

Zufallswerte für die Secrets erzeugst du zum Beispiel so:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Secrets nie in den Chat, in Screenshots oder ins Repository. `.dev.vars` und `server/.env` stehen in `.gitignore`.

## Einstellungen (`wrangler.jsonc` → `vars`)

| Variable | Standard | Bedeutung |
|---|---|---|
| `STUDENT_HOSTING` | `modal` | `modal` = Modal, `self` = eigener Rechner über die Brücke |
| `STUDENT_BASE_MODEL` | `qwen3.6-27b` | Modellname, den der Schüler-Server meldet |
| `TEACHER_MODEL` | `@cf/moonshotai/kimi-k2.7-code` | Lehrer auf Workers AI. Vor dem ersten Deploy im Modellkatalog prüfen. |
| `DAILY_MESSAGE_LIMIT` | `200` | Nachrichten pro Person und Tag |
| `DAILY_TEACHER_LIMIT` | `20` | Lehrer-Antworten pro Person und Tag |
| `TEACHER_DAILY_NEURONS` | `8000` | Anteil der 10.000 Gratis-Neurons für den Lehrer |
| `MODAL_MONTHLY_BUDGET_USD` | `30` | Gratis-Guthaben von Modal pro Monat |
| `MODAL_EXTRA_USD` | `11` | Was du selbst pro Monat höchstens zahlst (≈ 10 €). Gleicher Wert wie das Spend Limit in Modal. |
| `BUDGET_STOP_RATIO`, `STUDENT_GPU_USD_PER_HOUR` | `0.9`, `1.99` | Sicherheitsabstand und Preis für die Schätzung |
| `STUDENT_IDLE_SECONDS`, `STUDENT_BOOT_SECONDS` | `300`, `120` | Schlaf- und Aufwachzeiten, nur bei `modal` |
| `RESERVE_BUDGET_USD` | `0` | RunPod-Reserve, derzeit aus; Betrag = wie viel des RunPod-Guthabens insgesamt verbraucht werden darf |
| `RESERVE_GPU_USD_PER_HOUR`, `RESERVE_IDLE_SECONDS`, `RESERVE_BOOT_SECONDS` | `2.99`, `60`, `120` | Schätzung der RunPod-Kosten |
| `RESERVE_MODEL`, `RESERVE_LABEL` | `qwen3.6-27b`, `Unser Modell · Reserve` | Modellname auf RunPod, Etikett unter der Antwort |

Secrets für unser Modell:
- `STUDENT_URL`: Adresse von Modal (oder eines eigenen Servers mit Domain). Ohne diese Adresse läuft bei `self` alles über die Brücke.
- `RESERVE_URL`, `RESERVE_KEY`: nur für die (derzeit ausgeschaltete) RunPod-Reserve.

## Updates

1. Neue Migrationen anwenden:

   ```bash
   npm run db:migrate:remote
   ```

2. Neu ausliefern:

   ```bash
   npm run deploy
   ```

Die App holt sich die neue Version selbst, sobald sie im Hintergrund ist und keine Antwort läuft.

## Wartung

- **Nächtlicher Cron** (03:17 UTC): löscht abgelaufene Sessions, Challenges, Rate-Limit-Zähler und alte Fehlerprotokolle.
- **Fehlerprotokoll:** Betreiber sehen es über `GET /api/admin/errors`. In der App wird es in Phase 10 angezeigt.
- **Logs:** Cloudflare-Dashboard → Workers → `personal-ai` → Observability.

## Bekannte Hinweise

- `npm audit` meldet mittlere Lücken nur in Build-Werkzeugen (`vite-plugin-pwa`/`workbox-build`, `@preact/preset-vite`). Die ausgelieferte App ist nicht betroffen: `npm audit --omit=dev` meldet 0 Lücken. Die vorgeschlagenen „Fixes“ wären Rückstufungen auf ältere Hauptversionen, deshalb bleiben die aktuellen Versionen.
- Lokal ohne Anmeldung bei Cloudflare mit `PA_OFFLINE=1` starten. Workers AI ist immer entfernt, auch im Entwicklungsmodus.
