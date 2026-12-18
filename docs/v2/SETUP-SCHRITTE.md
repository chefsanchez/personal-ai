# Personal AI 2.0 – deine Schritte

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

## 3. Modal-Konto anlegen (unser Modell)

1. Auf modal.com registrieren, am einfachsten mit „Sign up with GitHub“.
2. Unter „Usage & Billing“ die Karte hinterlegen und **sofort ein monatliches Spend Limit von 11 $** (≈ 10 €) setzen. Die 30 $ Gratis-Guthaben werden immer zuerst verbraucht; mehr als das Limit wird nie abgebucht, und ohne Nutzung zahlst du nichts.
3. Unter „Settings → API Tokens“ ein Token erzeugen. Es besteht aus einer **Token-ID** und einem **Secret**.
4. Das Token **nicht in den Chat kopieren.** Im GitHub-Repo unter „Settings → Secrets and variables → Actions“ als `MODAL_TOKEN_ID` und `MODAL_TOKEN_SECRET` hinterlegen, dazu `STUDENT_KEY` (derselbe Wert wie das Cloudflare-Secret).
5. Unter „Actions → Modal ausrollen“ den Workflow starten. Beim ersten Mal den Haken für die Modellgewichte setzen. Die Schritte stehen in `modal/README.md`.

## 4. RunPod stilllegen

Die RunPod-Reserve wird nicht genutzt. Damit dort nichts weiterläuft:

1. Unter „Billing“ die **automatische Aufladung ausschalten**. Das Restguthaben kann einfach liegen bleiben.
2. Den alten Pod beenden (siehe Schritt 2) und prüfen, dass kein Network Volume übrig ist.

## 5. Optional: Cloudflare-Token für automatische Deploys

Für `wrangler deploy` aus der Cloud-Sitzung oder aus GitHub Actions: unter „My Profile → API Tokens“ ein Token mit der Vorlage **„Edit Cloudflare Workers“** und zusätzlich **D1: Edit** und **Workers AI: Read** erstellen. Auch das Token nur über das sichere Formular oder als GitHub-Secret `CLOUDFLARE_API_TOKEN` hinterlegen.

## Was Claude in Phase 0 selbst erledigt

- den alten Stand als Git-Tag `v0.4-legacy` markieren, bevor der alte Code entfernt wird. Lokal erledigt. Das Hochladen des Tags hat der Git-Proxy der Sitzung abgelehnt; der alte Stand bleibt über Commit `54dbd23` erreichbar.
- Modal-Preise, Lehrer-Modell, Qwen3.6-27B-Lizenz und die Kompatibilität von Unsloth und vLLM mit LoRA an den offiziellen Seiten prüfen, sobald diese Seiten aus der Sitzung erreichbar sind

## Danach: erstes Deployment

Gewählt: **Cloudflare baut und liefert selbst aus** (Workers Builds, über die bestehende GitHub-Verbindung). Die Klicks dafür stehen in `docs/BETRIEB.md` unter „Ausliefern über Cloudflare“: D1-Datenbank `personal-ai-v2` anlegen und ihre ID an Claude geben, drei Secrets setzen, Build- und Deploy-Befehl eintragen. Sobald der Pull Request in `main` landet, ersetzt die neue App die alte v0.4.
