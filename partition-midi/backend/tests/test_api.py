import io
import shutil
import threading
import time

import mido
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import config, errors
from app.services import omr


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def fake_omr(piano_score, tmp_path, monkeypatch):
    """Remplace le moteur : renvoie la partition attendue."""
    answer = tmp_path / "answer.musicxml"
    piano_score.write("musicxml", fp=answer)

    def recognize(image, output, on_progress, cancelled):
        on_progress(0.5)
        shutil.copy(answer, output)

    monkeypatch.setattr(omr, "recognize", recognize)


@pytest.fixture
def png(piano_page) -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(piano_page).save(buffer, "PNG")
    return buffer.getvalue()


def submit(client, *contents, **form):
    files = [("files", (f"{i}.png", content)) for i, content in enumerate(contents)]
    return client.post("/api/conversions", files=files, data=form)


def finish(client, job_id, timeout=30):
    limit = time.time() + timeout
    while time.time() < limit:
        job = client.get(f"/api/conversions/{job_id}").json()
        if job["status"] not in ("queued", "running"):
            return job
        time.sleep(0.05)
    raise AssertionError("conversion trop longue")


def test_full_conversion(client, fake_omr, png):
    response = submit(client, png, png, title="Été à la mer", bpm=80, black_and_white=[2])
    assert response.status_code == 202
    job = finish(client, response.json()["id"])
    assert job["status"] == "done", job
    assert job["result"]["pages"] == 2
    assert job["result"]["measures"] == 16
    assert job["result"]["time_signature"] == "4/4"

    base = f"/api/conversions/{job['id']}"
    midi = client.get(base + "/score.mid", params={"bpm": 60})
    assert 'filename="ete-a-la-mer.mid"' in midi.headers["content-disposition"]
    parsed = mido.MidiFile(file=io.BytesIO(midi.content))
    assert parsed.length == pytest.approx(64, abs=1)
    assert client.get(base + "/score.musicxml").status_code == 200
    assert client.get(base + "/pages/2.png").status_code == 200
    assert client.get(base + "/pages/3.png").status_code == 404


def test_error_names_the_page(client, fake_omr, png):
    blank = io.BytesIO()
    Image.new("RGB", (1200, 1500), "white").save(blank, "PNG")
    job = finish(client, submit(client, png, blank.getvalue()).json()["id"])
    assert job["status"] == "failed"
    assert (job["error"]["code"], job["error"]["page"]) == ("no_staff_found", 2)
    assert client.get(f"/api/conversions/{job['id']}/score.mid").status_code == 409


def test_unreadable_upload(client):
    job = finish(client, submit(client, b"pas une image").json()["id"])
    assert job["error"]["code"] == "unreadable_file"


def test_rejected_requests(client, png, monkeypatch):
    assert submit(client, png, time_signature="7/13").status_code == 422
    assert submit(client, b"").status_code == 422
    assert submit(client, *[png] * (config.MAX_PAGES + 1)).status_code == 413
    monkeypatch.setattr(config, "MAX_FILE_MB", 0)
    assert submit(client, png).status_code == 413
    assert client.get("/api/conversions/inconnu").status_code == 404


def test_cancel(client, png, monkeypatch):
    started = threading.Event()

    def slow(image, output, on_progress, cancelled):
        started.set()
        assert cancelled.wait(10)
        raise errors.Cancelled

    monkeypatch.setattr(omr, "recognize", slow)
    running = submit(client, png).json()["id"]
    assert started.wait(10)
    waiting = submit(client, png).json()
    assert waiting["queue_position"] == 1
    assert client.delete(f"/api/conversions/{waiting['id']}").status_code == 204
    assert client.get(f"/api/conversions/{waiting['id']}").json()["status"] == "cancelled"
    client.delete(f"/api/conversions/{running}")
    assert finish(client, running)["status"] == "cancelled"
