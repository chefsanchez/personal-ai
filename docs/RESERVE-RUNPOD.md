# Reserve auf RunPod (derzeit nicht genutzt)

> **Stand 18.12.2026:** Entschieden ist „nur Modal“ mit 30 $ Gratis-Guthaben plus höchstens 10 € im Monat. Die Reserve ist im Code fertig, aber ausgeschaltet (`RESERVE_BUDGET_USD = 0`). Diese Anleitung gilt nur, falls sie später doch gebraucht wird.

Unser Modell hat drei Stufen:

```
1. Modal          monatliches Gratis-Guthaben (30 $), füllt sich jeden Monat neu
2. RunPod-Reserve dein vorhandenes RunPod-Guthaben, wird nur angetastet, wenn Modal nicht kann
3. Lehrer         Workers AI im Gratis-Kontingent, wenn beides nicht geht
```

Die Reserve springt ein, wenn
- das Modal-Guthaben des Monats fast aufgebraucht ist (ab 90 %),
- Modal (noch) nicht eingerichtet ist, oder
- Modal vor dem ersten Wort ausfällt.

Unter der Antwort steht dann „Unser Modell · Reserve“.

## Kostenschutz – bitte zuerst prüfen

1. **RunPod → Billing:** Die **automatische Aufladung (Auto-Pay) muss aus sein.** Dann ist dein jetziges Guthaben das Maximum, das je verbraucht werden kann. Ist es leer, hört RunPod einfach auf, und die App nimmt den Lehrer.
2. **RunPod → Pods:** Den alten Pod **beenden („Terminate“)**, nicht nur stoppen. Unter **Storage** dürfen keine Network Volumes übrig sein. Beides zieht sonst laufend Guthaben ab.
3. Die App bremst zusätzlich selbst:
   - Sie hört bei 90 % von `RESERVE_BUDGET_USD` auf.
   - Sie weckt die Reserve **nie** auf Vorrat, sondern nur für eine echte Frage.
   - Sie bucht jede Sekunde vorsichtig, eher zu hoch.

## Einrichten (einmalig, etwa 15 Minuten)

### 1. Serverless-Endpoint anlegen

In der RunPod-Konsole unter **Serverless → New Endpoint** die vLLM-Vorlage wählen (Quick Deploy „vLLM“, Image `runpod/worker-v1-vllm`). Typ: **Queue**, nicht „Load Balancer“, damit Anfragen beim Kaltstart warten statt abzubrechen.

**Modell** (Umgebungsvariablen des Endpoints):

| Variable | Wert |
|---|---|
| `MODEL_NAME` | `Qwen/Qwen3.6-27B-FP8` (dasselbe Modell wie auf Modal) |
| `OPENAI_SERVED_MODEL_NAME_OVERRIDE` | `qwen3.6-27b` |
| `MAX_MODEL_LEN` | `32768` |

**Grafikkarte:** Klasse **48 GB** (L40S, L40 oder RTX 6000 Ada).

**Worker-Einstellungen** – wichtig für die Kosten:

| Einstellung | Wert | Warum |
|---|---|---|
| Active Workers (Minimum) | **0** | Aktive Worker laufen und kosten ununterbrochen. |
| Max Workers | **1** | Nie mehr als eine Grafikkarte gleichzeitig. |
| Idle Timeout | **60 s** | Hält den Worker zwischen zwei Nachrichten kurz wach. Derselbe Wert steht in `RESERVE_IDLE_SECONDS`. |
| FlashBoot | an | Schnellere Kaltstarts. |

Bietet RunPod beim Endpoint an, das Modell vorab auf den Rechnern bereitzuhalten (Model-Caching), lohnt sich das: Dann muss es nicht bei jedem Kaltstart neu heruntergeladen werden.

**Kein Network Volume anlegen:** Speicher kostet monatlich Guthaben, auch wenn niemand fragt.

### 2. API-Schlüssel

Unter **Settings → API Keys** einen neuen Schlüssel anlegen. Wenn RunPod eingeschränkte Schlüssel anbietet, nimm den kleinsten Umfang, der diesen Endpoint aufrufen darf. Den Schlüssel **nicht in den Chat kopieren**.

### 3. In der App eintragen

Adresse und Schlüssel als Cloudflare-Secrets hinterlegen:

```bash
npx wrangler secret put RESERVE_URL
```

Als Wert `https://api.runpod.ai/v2/<ENDPOINT-ID>/openai` eingeben. Die ID steht in der RunPod-Konsole beim Endpoint. Ein angehängtes `/v1` ist auch in Ordnung.

```bash
npx wrangler secret put RESERVE_KEY
```

In `wrangler.jsonc` unter `vars` einstellen:

| Variable | Bedeutung |
|---|---|
| `RESERVE_BUDGET_USD` | Wie viel deines RunPod-Guthabens insgesamt verbraucht werden darf. Am besten etwas weniger als dein Kontostand. **`0` = Reserve aus.** |
| `RESERVE_GPU_USD_PER_HOUR` | Preis pro Stunde der gewählten Grafikkarte laut RunPod-Konsole (Flex-Worker). Voreinstellung 2,99 $. |
| `RESERVE_IDLE_SECONDS` | Gleicher Wert wie „Idle Timeout“ beim Endpoint. |
| `RESERVE_BOOT_SECONDS` | Geschätzter Kaltstart. Voreinstellung 120 s; bei langsamem Modell-Download höher setzen. |

Danach neu ausliefern:

```bash
npm run deploy
```

In der App unter **Ich → Wege zu unserem Modell** und unter **Modell** siehst du, wie viel der Reserve verbraucht ist.

## Was du erwarten kannst

- **Kaltstart:** Die erste Antwort nach einer Pause dauert, bis das Modell geladen ist; beim allerersten Mal inklusive Download. Die App zeigt solange „Unser Modell wacht auf …“.
- **Kosten pro Gespräch:** Eine Gesprächsrunde von 10 Minuten kostet mit Kaltstart und Nachlauf etwa 0,60–0,70 $.
- **Lernstände:** Die Reserve läuft vorerst mit dem Basismodell. Eigene trainierte Versionen kommen mit Phase 4 auch dorthin.
