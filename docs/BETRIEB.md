# Betrieb

## Kostenschutz – zuerst

- **Cloudflare im Free Plan ohne Zahlungsmethode.** Überschrittene Grenzen führen dann nur zu Ablehnungen, nie zu Rechnungen. Workers AI ist auf 10.000 Neurons pro Tag begrenzt. Die App teilt sie selbst noch einmal ein (`TEACHER_DAILY_NEURONS`, `DAILY_TEACHER_LIMIT`).
- **Eigener Rechner:** Es fallen keine Cloud-Kosten an, nur Strom.
- **Modal** (nur wenn genutzt): Starter-Plan ohne Karte. Dazu kommen der Guthaben-Wächter im Worker (Stopp bei 90 %) und `max_containers=1`.
- Es gibt keine kostenpflichtigen Bibliotheken, keine weiteren Anbieter und keine Analyse-Dienste.

## Erstes Deployment

Voraussetzung: `npx wrangler login`, oder ein API-Token mit „Edit Cloudflare Workers“, „D1: Edit“ und „Workers AI: Read“ als `CLOUDFLARE_API_TOKEN`.

1. Datenbank anlegen und die angezeigte `database_id` in `wrangler.jsonc` eintragen, anstelle von `00000000-…`:

   ```bash
   npx wrangler d1 create personal-ai-v2
   ```

2. Schema anwenden:

   ```bash
   npm run db:migrate:remote
   ```

3. Secrets setzen. `SETUP_TOKEN` braucht mindestens 16 Zeichen und wird nur für die allererste Anmeldung gebraucht. `STUDENT_KEY` braucht mindestens 24 Zeichen und ist derselbe Wert wie in `server/.env` bzw. im Modal-Secret.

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

6. Unser Modell anschließen: [`EIGENER-SERVER.md`](EIGENER-SERVER.md) oder [`../modal/README.md`](../modal/README.md).

Zufallswerte für die Secrets erzeugst du zum Beispiel so:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Secrets nie in den Chat, in Screenshots oder ins Repository. `.dev.vars` und `server/.env` stehen in `.gitignore`.

## Einstellungen (`wrangler.jsonc` → `vars`)

| Variable | Standard | Bedeutung |
|---|---|---|
| `STUDENT_HOSTING` | `self` | `self` = eigener Rechner, `modal` = Modal |
| `STUDENT_BASE_MODEL` | `qwen3.6-27b` | Modellname, den der Schüler-Server meldet |
| `TEACHER_MODEL` | `@cf/moonshotai/kimi-k2.7-code` | Lehrer auf Workers AI. Vor dem ersten Deploy im Modellkatalog prüfen. |
| `DAILY_MESSAGE_LIMIT` | `200` | Nachrichten pro Person und Tag |
| `DAILY_TEACHER_LIMIT` | `20` | Lehrer-Antworten pro Person und Tag |
| `TEACHER_DAILY_NEURONS` | `8000` | Anteil der 10.000 Gratis-Neurons für den Lehrer |
| `MODAL_MONTHLY_BUDGET_USD`, `BUDGET_STOP_RATIO`, `STUDENT_GPU_USD_PER_HOUR` | `30`, `0.9`, `1.99` | Guthaben-Wächter, nur bei `modal` |
| `STUDENT_IDLE_SECONDS`, `STUDENT_BOOT_SECONDS` | `300`, `60` | Schlaf- und Aufwachzeiten, nur bei `modal` |

Optionales Secret `STUDENT_URL`: feste HTTPS-Adresse des Schülers (Modal oder ein eigener Server mit Domain). Ohne diese Adresse läuft bei `self` alles über die Brücke.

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
