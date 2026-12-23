"""Service de conversion : enchaîne prétraitement, reconnaissance et construction du MIDI."""

from __future__ import annotations

import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import cv2

from .. import config
from ..errors import Cancelled, ConversionError
from . import imaging, omr, score


@dataclass
class Options:
    title: str = "Partition"
    bpm: int = 100
    time_signature: str | None = None
    black_and_white: frozenset[int] = frozenset()  # numéros des pages concernées


def convert(
    uploads: list[Path],
    workdir: Path,
    options: Options,
    on_step: Callable[[str, float], None],
    cancelled: threading.Event,
) -> tuple[score.ScoreResult, int]:
    """Écrit `score.mid`, `score.musicxml` et les pages nettoyées dans `workdir`.

    Renvoie le résultat et le nombre de pages.
    """
    on_step("preprocess", 0.0)
    images, warnings = [], []
    for upload in uploads:
        for rgb in imaging.load_pages(upload.read_bytes()):
            number = len(images) + 1
            if number > config.MAX_PAGES:
                raise ConversionError(
                    "too_many_pages",
                    f"La limite est de {config.MAX_PAGES} pages par conversion.",
                    "Convertissez la partition en plusieurs fois.",
                )
            if cancelled.is_set():
                raise Cancelled
            with _page_context(number):
                prepared = imaging.preprocess(rgb, number in options.black_and_white)
            path = workdir / f"page-{number}.png"
            # Pas cv2.imwrite : sous Windows, il échoue si le chemin contient des accents.
            path.write_bytes(cv2.imencode(".png", prepared.image)[1].tobytes())
            images.append(path)
            warnings += [(number, text) for text in prepared.warnings]

    xmls = []
    for index, image in enumerate(images):
        output = image.with_suffix(".raw.musicxml")

        def progress(value: float, index: int = index) -> None:
            on_step("omr", (index + value) / len(images))

        progress(0)
        with _page_context(index + 1):
            omr.recognize(image, output, progress, cancelled)
        xmls.append(output)

    on_step("midi", 0.0)
    result = score.build_score(
        xmls,
        workdir / "score.mid",
        workdir / "score.musicxml",
        options.title,
        options.bpm,
        options.time_signature,
    )
    prefix = len(images) > 1
    result.warnings = [f"Page {n} : {t}" if prefix else t for n, t in warnings] + result.warnings
    return result, len(images)


class _page_context:
    """Ajoute le numéro de page aux erreurs levées dans le bloc."""

    def __init__(self, number: int):
        self.number = number

    def __enter__(self):
        return self

    def __exit__(self, _type, exc, _tb):
        if isinstance(exc, ConversionError):
            exc.page = self.number
        return False
