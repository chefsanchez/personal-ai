# Personal AI 2.0 – Hinweise für Claude

- Antworte dem Nutzer auf **Deutsch**.
- Der freigegebene Plan steht in `docs/v2/PLAN.md`, die Schritte für den Nutzer in `docs/v2/SETUP-SCHRITTE.md`, der Klick-Prototyp in `docs/v2/prototyp/`.
- **Alles muss kostenlos bleiben:** Cloudflare Free Plan ohne Zahlungsmethode, Modal Starter ohne Karte, RunPod nur mit dem vorhandenen Guthaben (automatische Aufladung aus). Keine Dienste, Bibliotheken oder Einstellungen einführen, die laufende Kosten verursachen können.
- „Unser Modell“ läuft **auf Modal** (`modal/`, monatliches Gratis-Guthaben), mit **RunPod Serverless als Reserve** (vorhandenes Guthaben, `docs/RESERVE-RUNPOD.md`), danach der Lehrer. Der Nutzer will **nichts lokal hosten**; die Brücke zum eigenen Rechner (`src/worker/bridge/`, `server/connector.mjs`) bleibt nur als Option. Training (Phase 4) so bauen, dass es überall läuft (Aufträge abholen statt annehmen).
- Der alte Stand (v0.4) ist über den Git-Tag `v0.4-legacy` bzw. Commit `54dbd23` erreichbar.

## graphify (dauerhaft nutzen)

Dieses Projekt nutzt **graphify** dauerhaft als Code-Landkarte. Der Graph liegt in `graphify-out/` und wird mit eingecheckt.

- **Falls `graphify` fehlt** (frische Cloud-Sitzung): `pip install graphifyy==0.9.131` ausführen. Der Skill liegt im Repo unter `.claude/skills/graphify/`, die Hooks in `.claude/settings.json` werden ohne installiertes graphify still übersprungen.
- **Vor jeder Code-Suche zuerst den Graphen fragen**, sobald `graphify-out/graph.json` existiert, und diese Regel auch in jeden Subagenten-Prompt schreiben, der Code erkundet. Für genaue Fundstellen die knappen Befehle nutzen: `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (mit `--depth 3` für Aufrufer der Aufrufer), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, `graphify outline FILE`. `callers` prüft bereits mit rg gegen, also nicht noch einmal greppen. Für breite Fragen, wie ein Feature über Dateien verteilt ist: `graphify query "<Frage>"`. Für Beziehungen `graphify path "<A>" "<B>"`, für Konzepte `graphify explain "<Konzept>"`, für Markdown-Abschnitte `graphify section "<Überschrift>"`. Rohdateien nur für die Zeilen lesen, auf die diese Befehle zeigen.
- `graphify-out/GRAPH_REPORT.md` nur für einen breiten Architektur-Überblick lesen oder wenn query/path/explain nicht genug liefern.
- **Nach Code-Änderungen** `graphify update .` ausführen (nur AST, keine API-Kosten). Nach Umbauten, die Code löschen, `graphify update . --force`. **Vor jedem Commit** den Graphen aktualisieren und `graphify-out/` mit committen.
- Eine eingecheckte `graphify-out/graph.json` wird bei jedem Lauf komplett neu geschrieben; ein großer Diff daran ist normal und kein Grund, das Neubauen oder die Hooks wegzulassen.
