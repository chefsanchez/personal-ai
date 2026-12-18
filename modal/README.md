# Modal (Standard für unser Modell)

Unser Modell läuft auf Modal: zuerst mit den 30 $ Gratis-Guthaben des Monats, danach mit höchstens
11 $ (≈ 10 €), die du selbst zahlst. Ist auch das erreicht, antwortet bis zum Monatsende der Lehrer.

| Datei | Zweck | Stand |
|---|---|---|
| `serve.py` | vLLM mit Qwen3.6-27B (FP8) und LoRA-Versionen, OpenAI-kompatibel, nur mit `STUDENT_KEY` erreichbar | Phase 2 |
| `train.py`, `evaluate.py`, `clean.py`, `evalset/` | Training mit Bewertungshürde | Phase 4 |

## Kostenschutz

- **Ausgabenlimit in Modal:** Unter „Usage & Billing“ ein monatliches **Spend Limit von 11 $** setzen, *bevor* oder gleich nachdem du die Karte hinterlegst. Ist es erreicht, hält Modal die Arbeit an; mehr wird nie abgebucht. Ohne Nutzung zahlst du nichts.
- **Der Worker** bucht jede GPU-Sekunde vorsichtig und hört schon vorher auf (bei etwa 37 $ von 41 $, `MODAL_EXTRA_USD` in `wrangler.jsonc`). Dann antwortet der Lehrer.
- `max_containers=1`, Einschlafen nach 5 Minuten ohne Anfrage, harte Zeitgrenzen.

## Einrichten

### Am einfachsten: per GitHub-Action (nichts installieren)

1. Bei Modal unter „Settings → API Tokens“ ein Token erzeugen.
2. Im GitHub-Repo unter „Settings → Secrets and variables → Actions“ drei Secrets anlegen:
   - `MODAL_TOKEN_ID`
   - `MODAL_TOKEN_SECRET`
   - `STUDENT_KEY` (derselbe Wert wie das Cloudflare-Secret)
3. Unter „Actions → Modal ausrollen → Run workflow“ starten. Beim ersten Mal den Haken bei „Modellgewichte … laden“ setzen.
4. Die angezeigte Adresse (endet auf `.modal.run`) als Cloudflare-Secret `STUDENT_URL` eintragen.

### Oder von Hand

```bash
pip install modal
modal setup
modal secret create personal-ai-student STUDENT_KEY=<derselbe Wert wie im Worker>
modal run modal/serve.py
modal deploy modal/serve.py
```

`STUDENT_HOSTING` steht in `wrangler.jsonc` bereits auf `"modal"`. Die von Modal angezeigte Adresse als Secret hinterlegen:

```bash
npx wrangler secret put STUDENT_URL
```

Modellname, GPU, Kontextlänge und vLLM-Version stehen oben in `serve.py` und lassen sich über `PA_*`-Umgebungsvariablen beim Deploy ändern.
