"""File d'attente en mémoire : une seule conversion à la fois (elle occupe tout le CPU)."""

from __future__ import annotations

import logging
import shutil
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

from . import config
from .errors import Cancelled, ConversionError
from .services import converter

log = logging.getLogger("partition.jobs")

# Avancement global : (début, fin) de chaque étape.
STEP_RANGES = {"preprocess": (0.0, 0.05), "omr": (0.05, 0.96), "midi": (0.96, 1.0)}


@dataclass
class Job:
    id: str
    directory: Path
    options: converter.Options
    uploads: list[Path]
    status: str = "queued"  # queued | running | done | failed | cancelled
    step: str = "queued"
    progress: float = 0.0
    error: dict | None = None
    result: dict | None = None
    finished_at: float | None = None
    cancelled: threading.Event = field(default_factory=threading.Event)

    def on_step(self, step: str, fraction: float) -> None:
        start, end = STEP_RANGES[step]
        self.step = step
        self.progress = round(start + (end - start) * fraction, 3)


class JobQueue:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="conversion")
        self.root = config.DATA_DIR / "jobs"
        # Les conversions vivent en mémoire : au démarrage, ces dossiers n'ont plus de propriétaire.
        shutil.rmtree(self.root, ignore_errors=True)
        self.root.mkdir(parents=True)

    def new_directory(self) -> tuple[str, Path]:
        job_id = uuid.uuid4().hex
        directory = self.root / job_id
        directory.mkdir()
        return job_id, directory

    def is_full(self) -> bool:
        with self._lock:
            waiting = sum(j.status in ("queued", "running") for j in self._jobs.values())
        return waiting >= config.MAX_QUEUED_JOBS

    def submit(self, job: Job) -> None:
        self._purge()
        with self._lock:
            self._jobs[job.id] = job
        self._executor.submit(self._run, job)

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def position(self, job: Job) -> int:
        """Nombre de conversions à terminer avant celle-ci."""
        with self._lock:
            ahead = 0
            for other in self._jobs.values():
                if other is job:
                    break
                ahead += other.status in ("queued", "running")
            return ahead

    def cancel(self, job: Job) -> None:
        job.cancelled.set()
        if job.status == "queued":
            job.status = "cancelled"

    def shutdown(self) -> None:
        with self._lock:
            jobs = list(self._jobs.values())
        for job in jobs:
            job.cancelled.set()
        self._executor.shutdown(wait=True, cancel_futures=True)

    def _run(self, job: Job) -> None:
        try:
            if job.cancelled.is_set():
                raise Cancelled
            job.status = "running"
            result, pages = converter.convert(
                job.uploads, job.directory, job.options, job.on_step, job.cancelled
            )
            job.result = {
                "title": job.options.title,
                "bpm": job.options.bpm,
                "time_signature": result.time_signature,
                "measures": result.measures,
                "notes": result.notes,
                "first_bar_beats": result.first_bar_beats,
                "pages": pages,
                "warnings": result.warnings,
            }
            job.progress = 1.0
            job.status = "done"
        except Cancelled:
            job.status = "cancelled"
        except ConversionError as exc:
            job.error = exc.as_dict()
            job.status = "failed"
        except Exception:
            log.exception("Conversion %s : erreur inattendue", job.id)
            job.error = ConversionError(
                "internal_error",
                "Une erreur inattendue a interrompu la conversion.",
                "Réessayez ; si elle se répète, consultez les journaux du serveur.",
            ).as_dict()
            job.status = "failed"
        finally:
            job.finished_at = time.time()
            for upload in job.uploads:
                upload.unlink(missing_ok=True)

    def _purge(self) -> None:
        limit = time.time() - config.JOB_TTL_S
        with self._lock:
            expired = [j for j in self._jobs.values() if j.finished_at and j.finished_at < limit]
            for job in expired:
                del self._jobs[job.id]
        for job in expired:
            shutil.rmtree(job.directory, ignore_errors=True)
