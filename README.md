# Personal AI 2.0

Eine installierbare KI-App für Freunde, Familie und ausgewählte Personen (iPhone, Android, iPad, Desktop) mit einem **eigenen Modell, das von allen lernt**. Sie kostet dauerhaft **0 €**.

- **Unser Modell (Schüler):** Qwen3.6-27B in der Cloud auf **Modal**, mit dem monatlichen Gratis-Guthaben. Die Grafikkarte läuft nur, wenn jemand fragt.
- **Reserve:** dein vorhandenes **RunPod**-Guthaben. Es springt ein, wenn das Modal-Guthaben eines Monats aufgebraucht ist oder Modal ausfällt.
- **Lehrer:** ein starkes Coding-Modell auf Cloudflare Workers AI, im Gratis-Kontingent. Er übernimmt schwere Aufgaben und alles, wofür kein Guthaben mehr da ist.
- **Optional:** ein eigener Rechner mit Grafikkarte über die Brücke, ohne Domain, offenen Port oder Tunnel.
- **Anmeldung** per Passkey (Face ID, Fingerabdruck, Geräte-PIN). Neue Personen kommen nur über Einladungslinks dazu.
- **Ruhiges, flüssiges Design:** Live-Antworten, hell und dunkel, offline-fähige Hülle.

Der Plan steht in [`docs/v2/PLAN.md`](docs/v2/PLAN.md), der Klick-Prototyp in [`docs/v2/prototyp/`](docs/v2/prototyp/). Der alte Stand v0.4 ist im Commit `54dbd23` erreichbar.

## Stand

| Phase | Inhalt | Status |
|---|---|---|
| 0–1 | Plan, Klick-Prototyp | ✅ |
| 2 | Fundament: Passkeys, Einladungen, Chat mit Streaming, Schüler auf Modal mit RunPod-Reserve (optional eigener Server), Lehrer, Router, Kontingente, PWA, Tests, CI | ✅ |
| 3–4 | Lernen: Feedback, „Besser so“, Few-Shot, Training mit Bewertungshürde | als Nächstes |
| 5–10 | Coding-Agent, Bilder, Wissensbasis, Deep Research, Handy-Integration, Start | geplant |

## Lokal starten

Du brauchst Node.js 22.12 oder neuer. Die Pakete sind mit npm 11 installiert; ältere npm-Versionen können `npm ci` abbrechen. In dem Fall `npx -y npm@11 ci` verwenden.

```bash
npm ci
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:migrate:local
```

```bash
PA_OFFLINE=1 npm run dev
```

- `PA_OFFLINE=1` schaltet die Verbindung zu Workers AI aus. Der Lehrer antwortet dann nicht, alles andere läuft lokal. Ohne die Variable braucht der Start ein `wrangler login`.
- Beim ersten Öffnen fragt die App nach dem **Einrichtungscode**: dem `SETUP_TOKEN` aus `.dev.vars`. Wer sich damit anmeldet, wird Betreiber und kann unter „Ich“ Einladungen erzeugen.
- Unser Modell anschließen: [`modal/README.md`](modal/README.md), Reserve: [`docs/RESERVE-RUNPOD.md`](docs/RESERVE-RUNPOD.md).
- Die Komponenten-Galerie liegt unter `/dev/galerie`.

## Prüfen

```bash
npm run check
```

Das führt Typprüfung, Worker-Tests (lokale D1, simulierter Schüler und Lehrer, echte Passkey-Abläufe mit Software-Authenticator), Build und Größenbudget aus. Das Budget liegt bei höchstens 150 KB JavaScript und 30 KB CSS (gzip). Dieselben Schritte laufen in GitHub Actions (`.github/workflows/check.yml`).

## Doku

| Datei | Inhalt |
|---|---|
| [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md) | Aufbau, Datenfluss, Sicherheit |
| [`docs/BETRIEB.md`](docs/BETRIEB.md) | Erstes Deployment, Secrets, Updates, Kostenschutz |
| [`modal/README.md`](modal/README.md) | Unser Modell auf Modal (Standard) |
| [`docs/RESERVE-RUNPOD.md`](docs/RESERVE-RUNPOD.md) | Reserve auf RunPod |
| [`docs/EIGENER-SERVER.md`](docs/EIGENER-SERVER.md) | Optional: eigener Rechner über die Brücke |
| [`docs/v2/SETUP-SCHRITTE.md`](docs/v2/SETUP-SCHRITTE.md) | Deine einmaligen Schritte (Konten, Kosten stoppen) |
