# Personal AI 2.0 – deine Schritte für Phase 0

Diese Schritte brauchen deine eigenen Konten. Sie dauern zusammen etwa 15 Minuten. Nichts davon kostet Geld.

## 1. Alte Daten sichern (Windows-PC, im Projektordner)

```powershell
npx wrangler d1 export personal-ai-db --remote --output backups/legacy-v0.4.sql
```

Die Datei bleibt lokal; `backups/` steht in `.gitignore`.

## 2. Laufende Kosten stoppen

- **RunPod:** Im Dashboard den Pod `f1cf2041wgp4d4` **beenden („Terminate“)**, nicht nur pausieren. Ein pausierter Pod kostet weiter Speichergebühren. Danach unter „Storage“ prüfen, dass kein Volume übrig ist.
- **OpenRouter** (falls ein Konto besteht): Unter „Credits“ prüfen, dass **keine automatische Aufladung** aktiv ist.
- **Cloudflare:** Unter „Workers & Pages → Plans“ muss **Free** stehen. Unter „Billing“ sollte keine Zahlungsmethode hinterlegt sein. Dann kann nie etwas berechnet werden.

## 3. Modal-Konto anlegen (das einzige neue Konto)

1. Auf modal.com registrieren, am einfachsten mit „Sign up with GitHub“ oder Google.
2. **Keine Kreditkarte hinterlegen.** Der Starter-Plan enthält ein monatliches Gratis-Guthaben.
3. Unter „Settings → API Tokens“ ein Token erzeugen. Es besteht aus einer **Token-ID** und einem **Secret**.
4. Das Token **nicht in den Chat kopieren.** Wenn es soweit ist (Phase 2), fragt dich Claude über ein sicheres Formular danach, oder du hinterlegst es selbst als GitHub-Secret `MODAL_TOKEN_ID` / `MODAL_TOKEN_SECRET`.

## 4. Optional: Cloudflare-Token für automatische Deploys

Für `wrangler deploy` aus der Cloud-Sitzung oder aus GitHub Actions: unter „My Profile → API Tokens“ ein Token mit der Vorlage **„Edit Cloudflare Workers“** und zusätzlich **D1: Edit** und **Workers AI: Read** erstellen. Auch das Token nur über das sichere Formular oder als GitHub-Secret `CLOUDFLARE_API_TOKEN` hinterlegen.

## Was Claude in Phase 0 selbst erledigt

- den alten Stand als Git-Tag `v0.4-legacy` markieren, bevor der alte Code entfernt wird
- Modal-Preise, Lehrer-Modell, Qwen3.6-27B-Lizenz und die Kompatibilität von Unsloth und vLLM mit LoRA an den offiziellen Seiten prüfen, sobald diese Seiten aus der Sitzung erreichbar sind
