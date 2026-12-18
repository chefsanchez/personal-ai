# Optional: Unser Modell auf dem eigenen Server

> Standard ist **Modal** mit RunPod als Reserve (siehe `modal/README.md` und `docs/RESERVE-RUNPOD.md`). Diese Anleitung ist nur für den Fall, dass doch einmal ein Rechner mit Grafikkarte dauerhaft bereitsteht. Umschalten mit `STUDENT_HOSTING = "self"` in `wrangler.jsonc`.

Personal AI kann „Unser Modell“ (den Schüler) auf einem eigenen Rechner mit Grafikkarte laufen lassen. Dann gibt es **kein Guthaben, kein Modal-Konto und keine laufenden Kosten außer Strom**.

## So funktioniert es

```
Handy/PC  ──►  Cloudflare Worker (App)  ◄══ WebSocket ══  dein Rechner
                    │                                      ├─ connector.mjs
                    └─ Lehrer (Workers AI), wenn            └─ llama.cpp / Ollama / vLLM
                       dein Rechner aus ist                     mit dem Modell
```

- **Die Brücke:** Auf deinem Rechner läuft `server/connector.mjs`. Das Programm baut **von sich aus** eine verschlüsselte WebSocket-Verbindung zur App auf. Das klappt hinter jedem Router, ohne Portfreigabe, ohne Tunnel und ohne eigene Domain; die Adresse bleibt immer gleich.
- **Sicherheit:** Die Verbindung wird nur mit dem geheimen Schlüssel `STUDENT_KEY` angenommen. Die App darf über die Brücke ausschließlich Chat-Anfragen (`/v1/chat/completions`) an dein lokales Modell schicken, sonst nichts auf deinem Rechner erreichen.
- **Rechner aus?** Dann antwortet automatisch der Lehrer über Workers AI. In der App steht „Lehrer“ unter der Antwort.
- **Kosten:** Die Brücke ist ein Durable Object im Cloudflare Free Plan und schläft, solange niemand fragt. Es entstehen keine Cloudflare-Kosten, nur dein Strom.

## Welche Grafikkarte reicht wofür?

| Grafikspeicher (VRAM) | Empfehlung | Programm |
|---|---|---|
| **48 GB oder mehr** | Qwen3.6-27B in FP8, volle Qualität, LoRA-Wechsel im Betrieb | vLLM |
| **24–32 GB** (z. B. RTX 3090, 4090, 5090) | Qwen3.6-27B in 4 Bit (GGUF `Q4_K_M`, etwa 17 GB) | llama.cpp oder Ollama |
| **12–16 GB** | ein kleineres Qwen-Modell (etwa 8–14B, 4 Bit) – spürbar schwächer beim Programmieren | llama.cpp oder Ollama |
| **unter 12 GB / keine GPU** | nicht empfohlen; der Lehrer übernimmt alles | – |
| **Mac mit Apple-Chip, ab 32 GB** | Qwen3.6-27B in 4 Bit | llama.cpp oder Ollama |

Die genauen Modelldateien und Einstellungen legen wir fest, sobald deine Grafikkarte feststeht.

## Einrichtung in 4 Schritten

### 1. Geheimen Schlüssel festlegen

Erzeuge einen langen Zufallswert (mindestens 24 Zeichen) und hinterlege ihn als Cloudflare-Secret:

```bash
npx wrangler secret put STUDENT_KEY
```

Denselben Wert trägst du gleich in `server/.env` ein. Teile ihn mit niemandem.

### 2. Modell lokal starten

**Variante A – llama.cpp** (schlank, sehr schnell bei 4 Bit):

```bash
llama-server -m PFAD/ZUM/MODELL.gguf --host 127.0.0.1 --port 8080 -ngl 99 -c 32768 --jinja
```

**Variante B – Ollama** (am einfachsten):

```bash
ollama serve
```

Danach in `server/.env` den Modellnamen aus `ollama list` bei `PA_LOCAL_MODEL` eintragen.

**Variante C – vLLM** (ab 48 GB, mit LoRA-Wechsel):

```bash
vllm serve Qwen/Qwen3.6-27B-FP8 --served-model-name qwen3.6-27b --host 127.0.0.1 --port 8000 --enable-lora --max-loras 2
```

Das lokale Modell lauscht nur auf `127.0.0.1`, ist also von außen nicht erreichbar.

### 3. Verbindungsprogramm einrichten

Voraussetzung ist Node.js 22 oder neuer.

```bash
cp server/.env.example server/.env
```

In `server/.env` eintragen:
- `PA_APP_URL`: die Adresse deiner App
- `PA_STUDENT_KEY`: der Schlüssel aus Schritt 1
- `PA_LOCAL_URL`: die Adresse aus Schritt 2

### 4. Starten

```bash
node server/connector.mjs
```

Erscheint `✓ verbunden · llama.cpp · Modelle: …`, ist alles bereit. In der App zeigt „Unser Modell“ den Status **verbunden**.

## Automatisch mit dem Rechner starten

- **Windows:** In der Aufgabenplanung eine Aufgabe „Beim Anmelden“ anlegen, die `node` mit dem Argument `C:\Pfad\zu\personal-ai\server\connector.mjs` startet. Das lokale Modell (Ollama startet sich selbst) genauso eintragen.
- **Linux:** eine systemd-Benutzereinheit mit `ExecStart=/usr/bin/node /pfad/zu/personal-ai/server/connector.mjs` und `Restart=always`.

Das Verbindungsprogramm verbindet sich nach Abbrüchen selbst neu, mit Wartezeiten von 1 bis 30 Sekunden.

## Training auf dem eigenen Rechner (ab Phase 4)

Das Training holt freigegebene Lernbeispiele über einen geschützten Export der App ab, trainiert einen LoRA-Adapter (Unsloth, QLoRA) und meldet Version und Testergebnis zurück. Der Ablauf ist absichtlich **„abholen und zurückmelden“**, damit er gleich gut auf deinem Rechner und auf Modal läuft:

- Für Qwen3.6-27B mit QLoRA sind etwa **24 GB VRAM** die Untergrenze; mit 48 GB geht es bequem.
- Neue Versionen gehen nur live, wenn sie im festen Testsatz besser sind und nichts schlechter wird.
- llama.cpp und vLLM können LoRA-Adapter im Betrieb wechseln, Ollama über ein eigenes Modell mit `ADAPTER`.

## Alternative: Modal

Wer keinen passenden Rechner hat, kann den Schüler auf Modal betreiben (`STUDENT_HOSTING = "modal"` in `wrangler.jsonc`, `STUDENT_URL` als Secret). Modal schenkt im Starter-Plan jeden Monat Guthaben, ohne hinterlegte Karte wird nichts abgebucht. Der Guthaben-Wächter der App schaltet bei etwa 90 % auf den Lehrer um. Der Dienst dafür liegt in `modal/serve.py`.

## Alternative: feste Adresse

Läuft dein Modell auf einem Server mit eigener HTTPS-Adresse (z. B. hinter einem Cloudflare Tunnel mit eigener Domain), kannst du statt der Brücke `STUDENT_URL` als Secret setzen. Der Server muss dann selbst den Schlüssel prüfen (`--api-key` bei llama.cpp und vLLM).
