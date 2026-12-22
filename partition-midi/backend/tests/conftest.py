"""Partitions de synthèse, gravées par Verovio : on connaît donc la réponse exacte."""

import io

import numpy as np
import pytest
from music21 import clef, converter, key, layout, stream
from PIL import Image

RIGHT = "4/4 g4 a b c' d'2 b4 g a8 b c'4 a4 f# g2. r4 b4 b c' d' d' c' b a g8 a b4 a4. g8 g1"
LEFT = "4/4 GG2 D G BB C D GG2. r4 GG2 D G BB C D GG1"


def staff(notes: str, sign: clef.Clef, part: stream.Part) -> stream.Part:
    source = converter.parse("tinynotation: " + notes)
    source = source.parts[0] if source.hasPartLikeStreams() else source
    for measure in source.getElementsByClass(stream.Measure):
        for old in list(measure.getElementsByClass(clef.Clef)):
            measure.remove(old)
        part.insert(measure.offset, measure)
    first = part.getElementsByClass(stream.Measure)[0]
    first.insert(0, sign)
    first.insert(0, key.KeySignature(1))
    return part


@pytest.fixture(scope="session")
def piano_score() -> stream.Score:
    parts = [
        staff(RIGHT, clef.TrebleClef(), stream.PartStaff()),
        staff(LEFT, clef.BassClef(), stream.PartStaff()),
    ]
    score = stream.Score(parts)
    score.insert(0, layout.StaffGroup(parts, symbol="brace"))
    return score


@pytest.fixture(scope="session")
def piano_page(piano_score, tmp_path_factory) -> np.ndarray:
    import cairosvg
    import verovio

    path = tmp_path_factory.mktemp("score") / "score.musicxml"
    piano_score.write("musicxml", fp=path)
    toolkit = verovio.toolkit()
    toolkit.setOptions(
        {"pageWidth": 2100, "pageHeight": 1500, "scale": 60, "header": "none", "footer": "none"}
    )
    toolkit.loadFile(str(path))
    png = cairosvg.svg2png(
        bytestring=toolkit.renderToSVG(1).encode(), background_color="white", output_width=1700
    )
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB"))
