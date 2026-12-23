"""Lance la reconnaissance dans un processus séparé et suit sa progression."""

from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
import threading
from collections.abc import Callable
from pathlib import Path

from .. import config, errors

log = logging.getLogger("partition.omr")
BACKEND_DIR = Path(__file__).resolve().parents[2]


def _worker_command() -> list[str]:
    if getattr(sys, "frozen", False):  # application de bureau : l'exécutable se relance lui-même
        return [sys.executable, "--omr-worker"]
    return [sys.executable, "-m", "app.services.omr_worker"]


def recognize(
    image: Path,
    output: Path,
    on_progress: Callable[[float], None],
    cancelled: threading.Event,
) -> None:
    """Écrit le MusicXML de la page `image` dans `output`."""
    log_path = output.with_suffix(".log")
    with open(log_path, "wb") as stderr:
        process = subprocess.Popen(
            [*_worker_command(), image.name, output.name],
            # Noms relatifs : sous Windows, OpenCV n'ouvre pas un chemin contenant des accents.
            cwd=image.parent,
            env={**os.environ, "PYTHONPATH": str(BACKEND_DIR), "PYTHONIOENCODING": "utf-8"},
            stdout=subprocess.PIPE,
            stderr=stderr,
            text=True,
        )
    # La lecture de stdout bloque ; un surveillant arrête le processus si besoin.
    finished, timed_out = threading.Event(), threading.Event()

    def watch() -> None:
        waited = 0.0
        while not finished.wait(0.5):
            waited += 0.5
            if waited > config.OMR_TIMEOUT_S:
                timed_out.set()
            if timed_out.is_set() or cancelled.is_set():
                process.kill()
                return

    watcher = threading.Thread(target=watch, daemon=True)
    watcher.start()
    failure: dict = {}
    try:
        for line in process.stdout:
            message = json.loads(line)
            if "progress" in message:
                on_progress(message["progress"])
            else:
                failure = message
        process.wait()
    finally:
        finished.set()
        watcher.join()
        process.stdout.close()

    if cancelled.is_set():
        raise errors.Cancelled
    if timed_out.is_set():
        raise errors.omr_timeout()
    if process.returncode != 0 or not output.exists():
        tail = log_path.read_text(encoding="utf-8", errors="replace")[-3000:]
        log.error("oemer a échoué (code %s) :\n%s", process.returncode, tail)
        if failure.get("error") == "unsupported_layout":
            raise errors.unsupported_layout(failure["staves"])
        raise errors.omr_failed()
