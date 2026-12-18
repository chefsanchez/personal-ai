"""Unser Modell auf Modal – der Standardweg.

Ist das Gratis-Guthaben des Monats aufgebraucht, springt die RunPod-Reserve ein
(docs/RESERVE-RUNPOD.md). Optional geht statt Modal ein eigener Rechner (docs/EIGENER-SERVER.md).

Kostenschutz (30 $ Gratis-Guthaben + höchstens 11 $ selbst bezahlt pro Monat):
- Spend Limit von 11 $ in Modal unter „Usage & Billing“: harte Grenze
- höchstens 1 Container, schläft nach 5 Minuten ohne Anfragen ein
- harte Laufzeitgrenze pro Anfrage
- zusätzlich stoppt der Worker selbst kurz vor dem Monatsbudget (src/worker/ai/budget.ts)

Einrichten:
    pip install modal
    modal setup                       # Anmeldung im Browser, keine Karte nötig
    modal secret create personal-ai-student STUDENT_KEY=<derselbe Wert wie im Worker>
    modal run modal/serve.py          # lädt die Gewichte einmal ins Volume
    modal deploy modal/serve.py

Danach im Worker (STUDENT_HOSTING steht in wrangler.jsonc schon auf "modal"):
    wrangler secret put STUDENT_URL   # die von Modal angezeigte https-Adresse
"""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import modal

# Alles hier ist bewusst an einer Stelle einstellbar.
BASE_MODEL = os.environ.get("PA_BASE_MODEL", "Qwen/Qwen3.6-27B-FP8")
SERVED_NAME = os.environ.get("PA_SERVED_NAME", "qwen3.6-27b")  # = STUDENT_BASE_MODEL im Worker
GPU = os.environ.get("PA_GPU", "L40S")  # 48 GB, reicht für 27B in FP8
MAX_MODEL_LEN = int(os.environ.get("PA_MAX_MODEL_LEN", "32768"))
IDLE_SECONDS = int(os.environ.get("PA_IDLE_SECONDS", "300"))  # = STUDENT_IDLE_SECONDS im Worker
VLLM_IMAGE = os.environ.get("PA_VLLM_IMAGE", "vllm/vllm-openai:v0.35.0")  # offizielles vLLM-Abbild
PORT = 8000

MODELS_DIR = "/models"
ADAPTERS_DIR = "/adapters"

image = (
    modal.Image.from_registry(VLLM_IMAGE)
    .entrypoint([])
    .env(
        {
            "HF_HOME": MODELS_DIR,
            # Neue Versionen ohne Neustart laden (Phase 4: Training).
            "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "True",
        }
    )
)

models = modal.Volume.from_name("personal-ai-models", create_if_missing=True)
adapters = modal.Volume.from_name("personal-ai-adapters", create_if_missing=True)
vllm_cache = modal.Volume.from_name("personal-ai-vllm-cache", create_if_missing=True)

app = modal.App("personal-ai-student")


def adapter_modules(root: Path) -> list[str]:
    """Jeder Ordner mit adapter_config.json wird als LoRA-Version angeboten (Name = Ordnername)."""
    if not root.is_dir():
        return []
    found = []
    for entry in sorted(root.iterdir()):
        if (entry / "adapter_config.json").is_file():
            found.append(json.dumps({"name": entry.name, "path": str(entry), "base_model_name": BASE_MODEL}))
    return found


def vllm_command() -> list[str]:
    # Der Schlüssel kommt über VLLM_API_KEY (Umgebung), nicht über die Befehlszeile.
    cmd = [
        "vllm",
        "serve",
        BASE_MODEL,
        "--served-model-name",
        SERVED_NAME,
        "--host",
        "0.0.0.0",
        "--port",
        str(PORT),
        "--max-model-len",
        str(MAX_MODEL_LEN),
        "--enable-prefix-caching",
        "--enable-lora",
        "--max-lora-rank",
        "64",
        "--max-loras",
        "2",
    ]
    modules = adapter_modules(Path(ADAPTERS_DIR))
    if modules:
        cmd += ["--lora-modules", *modules]
    return cmd


@app.function(
    image=image,
    gpu=GPU,
    volumes={MODELS_DIR: models, ADAPTERS_DIR: adapters, "/root/.cache/vllm": vllm_cache},
    secrets=[modal.Secret.from_name("personal-ai-student")],
    min_containers=0,
    max_containers=1,
    scaledown_window=IDLE_SECONDS,
    timeout=10 * 60,
)
@modal.concurrent(max_inputs=16)
@modal.web_server(port=PORT, startup_timeout=15 * 60)
def serve() -> None:
    key = os.environ.get("STUDENT_KEY", "")
    if len(key) < 24:
        raise RuntimeError("STUDENT_KEY fehlt oder ist zu kurz (mindestens 24 Zeichen).")
    subprocess.Popen(vllm_command(), env={**os.environ, "VLLM_API_KEY": key})


@app.function(image=image, volumes={MODELS_DIR: models}, timeout=60 * 60)
def download() -> None:
    """Lädt die Gewichte einmal ins Volume, damit Kaltstarts nicht jedes Mal herunterladen."""
    from huggingface_hub import snapshot_download

    snapshot_download(BASE_MODEL, ignore_patterns=["*.pt", "*.bin"])
    models.commit()


@app.local_entrypoint()
def main() -> None:
    download.remote()
    print("Gewichte liegen im Volume. Jetzt: modal deploy modal/serve.py")
