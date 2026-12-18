# Modal (Standard für unser Modell)

Unser Modell läuft auf Modal mit dem monatlichen Gratis-Guthaben. Ist es aufgebraucht, springt die
**RunPod-Reserve** ein ([`docs/RESERVE-RUNPOD.md`](../docs/RESERVE-RUNPOD.md)), danach der Lehrer.
Optional geht statt Modal auch ein eigener Rechner ([`docs/EIGENER-SERVER.md`](../docs/EIGENER-SERVER.md)).

| Datei | Zweck | Stand |
|---|---|---|
| `serve.py` | vLLM mit Qwen3.6-27B (FP8) und LoRA-Versionen, OpenAI-kompatibel, nur mit `STUDENT_KEY` erreichbar | Phase 2 |
| `train.py`, `evaluate.py`, `clean.py`, `evalset/` | Training mit Bewertungshürde | Phase 4 |

## Kostenschutz

- Modal Starter **ohne Karte**: Ist das Gratis-Guthaben aufgebraucht, stoppt Modal – es entstehen keine Kosten.
- `max_containers=1`, Einschlafen nach 5 Minuten ohne Anfrage, harte Zeitgrenzen.
- Der Worker bucht jede GPU-Sekunde und nimmt ab 90 % des Monatsguthabens keine Anfragen mehr an (`src/worker/ai/budget.ts`); dann antwortet der Lehrer.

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
