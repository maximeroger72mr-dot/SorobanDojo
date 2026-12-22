"""Bout en bout avec le vrai moteur : `pytest -m omr` (oemer et ses modèles requis)."""

import threading
from collections import Counter

import cv2
import pytest

from app import config, errors
from app.services import omr
from app.services.converter import Options, convert
from tests.test_imaging import photograph
from tests.test_score import played

pytestmark = pytest.mark.omr


@pytest.mark.parametrize("kind", ["scan", "photo"])
def test_piano_page(kind, piano_page, piano_score, tmp_path):
    pytest.importorskip("oemer")
    page = piano_page if kind == "scan" else photograph(piano_page)
    upload = tmp_path / "upload"
    upload.write_bytes(cv2.imencode(".png", page[..., ::-1])[1].tobytes())
    convert([upload], tmp_path, Options(), lambda *_: None, threading.Event())

    piano_score.write("midi", fp=tmp_path / "expected.mid")
    expected = Counter((s, p) for s, p, _ in played(tmp_path / "expected.mid"))
    found = Counter((s, p) for s, p, _ in played(tmp_path / "score.mid"))
    common = (expected & found).total()
    assert 2 * common / (expected.total() + found.total()) >= 0.9


def test_timeout_stops_the_engine(piano_page, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "OMR_TIMEOUT_S", 1)
    image = tmp_path / "page.png"
    cv2.imwrite(str(image), piano_page)
    with pytest.raises(errors.ConversionError) as caught:
        omr.recognize(image, tmp_path / "o.musicxml", lambda _: None, threading.Event())
    assert caught.value.code == "omr_timeout"
