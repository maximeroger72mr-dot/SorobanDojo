"""Réglages, tous modifiables par variable d'environnement."""

import os
import tempfile
from pathlib import Path


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


DATA_DIR = Path(os.environ.get("DATA_DIR", Path(tempfile.gettempdir()) / "partition-midi"))

MAX_FILE_MB = _int("MAX_FILE_MB", 25)
MAX_PAGES = _int("MAX_PAGES", 10)
MAX_QUEUED_JOBS = _int("MAX_QUEUED_JOBS", 20)
MAX_IMAGE_PIXELS = _int("MAX_IMAGE_PIXELS", 80_000_000)

# Temps maximal accordé à la reconnaissance d'UNE page.
OMR_TIMEOUT_S = _int("OMR_TIMEOUT_S", 900)
# Durée de conservation d'une conversion terminée.
JOB_TTL_S = _int("JOB_TTL_S", 6 * 3600)

# Dossier du frontend compilé, à servir en plus de l'API (application de bureau). Avec Docker, c'est
# nginx qui s'en charge.
STATIC_DIR = os.environ.get("STATIC_DIR", "")

# Seulement pour un frontend servi depuis une autre origine (inutile avec docker compose).
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
