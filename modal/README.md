# Modal (Alternative zum eigenen Server)

Standard ist der **eigene Rechner** über die Brücke – siehe [`docs/EIGENER-SERVER.md`](../docs/EIGENER-SERVER.md).
Modal ist nur nötig, wenn kein Rechner mit passender Grafikkarte da ist.

| Datei | Zweck | Stand |
|---|---|---|
| `serve.py` | vLLM mit Qwen3.6-27B (FP8) und LoRA-Versionen, OpenAI-kompatibel, nur mit `STUDENT_KEY` erreichbar | Phase 2 |
| `train.py`, `evaluate.py`, `clean.py`, `evalset/` | Training mit Bewertungshürde | Phase 4 |

## Kostenschutz

- Modal Starter **ohne Karte**: Ist das Gratis-Guthaben aufgebraucht, stoppt Modal – es entstehen keine Kosten.
- `max_containers=1`, Einschlafen nach 5 Minuten ohne Anfrage, harte Zeitgrenzen.
- Der Worker bucht jede GPU-Sekunde und nimmt ab 90 % des Monatsguthabens keine Anfragen mehr an (`src/worker/ai/budget.ts`); dann antwortet der Lehrer.

## Einrichten

```bash
pip install modal
modal setup
modal secret create personal-ai-student STUDENT_KEY=<derselbe Wert wie im Worker>
modal run modal/serve.py
modal deploy modal/serve.py
```

Danach im Worker `STUDENT_HOSTING` auf `"modal"` stellen (`wrangler.jsonc`) und die angezeigte Adresse als Secret hinterlegen:

```bash
npx wrangler secret put STUDENT_URL
```

Modellname, GPU, Kontextlänge und vLLM-Version stehen oben in `serve.py` und lassen sich über `PA_*`-Umgebungsvariablen beim Deploy ändern.
