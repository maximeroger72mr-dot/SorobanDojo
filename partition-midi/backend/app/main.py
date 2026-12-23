"""API HTTP. La conversion est longue : on dépose les fichiers, puis on suit l'avancement."""

from __future__ import annotations

import logging
import mimetypes
import re
import shutil
import unicodedata
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config
from .jobs import Job, JobQueue
from .services.converter import Options
from .services.score import TIME_SIGNATURES, midi_with_tempo

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.queue = JobQueue()
    yield
    app.state.queue.shutdown()


app = FastAPI(title="Partition vers MIDI", version="1.0.0", lifespan=lifespan)
if config.CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ORIGINS,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["*"],
    )


class ErrorInfo(BaseModel):
    code: str
    message: str
    hint: str = ""
    page: int | None = None


class ResultInfo(BaseModel):
    title: str
    bpm: int
    time_signature: str
    measures: int
    notes: int
    first_bar_beats: float
    pages: int
    warnings: list[str]


class JobInfo(BaseModel):
    id: str
    status: Literal["queued", "running", "done", "failed", "cancelled"]
    step: Literal["queued", "preprocess", "omr", "midi"]
    progress: float
    queue_position: int
    error: ErrorInfo | None
    result: ResultInfo | None


def get_queue(request: Request) -> JobQueue:
    return request.app.state.queue


Queue = Annotated[JobQueue, Depends(get_queue)]


def get_job(job_id: str, queue: Queue) -> Job:
    job = queue.get(job_id)
    if job is None:
        raise HTTPException(404, "Conversion introuvable ou expirée.")
    return job


def get_finished_job(job: Annotated[Job, Depends(get_job)]) -> Job:
    if job.status != "done":
        raise HTTPException(409, "La conversion n'est pas terminée.")
    return job


def describe(job: Job, queue: JobQueue) -> JobInfo:
    return JobInfo(
        id=job.id,
        status=job.status,
        step=job.step,
        progress=job.progress,
        queue_position=queue.position(job) if job.status == "queued" else 0,
        error=job.error,
        result=job.result,
    )


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


# Fonctions « def » et non « async def » : FastAPI les exécute hors de la boucle d'évènements,
# les écritures sur disque ne bloquent donc personne.
@app.post("/api/conversions", status_code=202)
def create_conversion(
    queue: Queue,
    files: Annotated[list[UploadFile], File(description="Pages JPG, PNG ou PDF, dans l'ordre")],
    title: Annotated[str, Form(max_length=120)] = "",
    bpm: Annotated[int, Form(ge=20, le=300)] = 100,
    time_signature: Annotated[str, Form(description="Vide : déduit des mesures lues")] = "",
    black_and_white: Annotated[
        list[int] | None, Form(description="Numéros des pages à passer en noir et blanc")
    ] = None,
) -> JobInfo:
    if time_signature and time_signature not in TIME_SIGNATURES:
        raise HTTPException(422, f"Chiffrage non pris en charge : {', '.join(TIME_SIGNATURES)}.")
    if len(files) > config.MAX_PAGES:
        raise HTTPException(413, f"La limite est de {config.MAX_PAGES} pages par conversion.")
    if any((f.size or 0) > config.MAX_FILE_MB * 1024 * 1024 for f in files):
        raise HTTPException(413, f"Chaque fichier doit faire moins de {config.MAX_FILE_MB} Mo.")
    if any(not f.size for f in files):
        raise HTTPException(422, "Un des fichiers est vide.")
    if queue.is_full():
        raise HTTPException(503, "Trop de conversions en attente, réessayez dans quelques minutes.")

    job_id, directory = queue.new_directory()
    uploads = []
    for index, file in enumerate(files):
        path = directory / f"upload-{index}"
        with open(path, "wb") as target:
            shutil.copyfileobj(file.file, target)
        uploads.append(path)
    options = Options(
        # XML n'admet pas les caractères de contrôle.
        title="".join(c for c in title if c.isprintable()).strip() or "Partition",
        bpm=bpm,
        time_signature=time_signature or None,
        black_and_white=frozenset(black_and_white or ()),
    )
    job = Job(job_id, directory, options, uploads)
    queue.submit(job)
    return describe(job, queue)


@app.get("/api/conversions/{job_id}")
def read_conversion(job: Annotated[Job, Depends(get_job)], queue: Queue) -> JobInfo:
    return describe(job, queue)


@app.delete("/api/conversions/{job_id}", status_code=204)
def cancel_conversion(job: Annotated[Job, Depends(get_job)], queue: Queue) -> None:
    queue.cancel(job)


@app.get("/api/conversions/{job_id}/score.mid")
def download_midi(
    job: Annotated[Job, Depends(get_finished_job)],
    bpm: Annotated[float | None, Query(ge=20, le=300)] = None,
) -> Response:
    return Response(
        midi_with_tempo(job.directory / "score.mid", bpm or job.options.bpm),
        media_type="audio/midi",
        headers={"Content-Disposition": f'attachment; filename="{_slug(job)}.mid"'},
    )


@app.get("/api/conversions/{job_id}/score.musicxml")
def download_musicxml(job: Annotated[Job, Depends(get_finished_job)]) -> FileResponse:
    return FileResponse(
        job.directory / "score.musicxml",
        media_type="application/vnd.recordare.musicxml+xml",
        filename=f"{_slug(job)}.musicxml",
    )


@app.get("/api/conversions/{job_id}/pages/{number}.png")
def read_page(number: int, job: Annotated[Job, Depends(get_job)]) -> FileResponse:
    """Page telle que le moteur l'a reçue, après prétraitement."""
    path = job.directory / f"page-{number}.png"
    if not path.is_file():
        raise HTTPException(404, "Page introuvable.")
    return FileResponse(path, media_type="image/png")


if config.STATIC_DIR:
    # Sous Windows, ces types viennent du registre, qui est souvent faux ou incomplet.
    mimetypes.add_type("text/javascript", ".js")
    mimetypes.add_type("text/javascript", ".mjs")
    mimetypes.add_type("text/css", ".css")
    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True))


def _slug(job: Job) -> str:
    ascii_title = (
        unicodedata.normalize("NFKD", job.options.title).encode("ascii", "ignore").decode()
    )
    return re.sub(r"[^A-Za-z0-9]+", "-", ascii_title).strip("-").lower() or "partition"
