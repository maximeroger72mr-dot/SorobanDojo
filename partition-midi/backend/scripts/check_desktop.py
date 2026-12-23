"""Vérifie l'application empaquetée : la lance, convertit une vraie partition, contrôle le MIDI.

python scripts/check_desktop.py dist/Partition-MIDI.exe
"""

import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

BASE = "http://127.0.0.1:8799/"
IMAGE = Path(__file__).resolve().parent.parent / "tests" / "data" / "exemple.png"


def get(path: str) -> bytes:
    with urllib.request.urlopen(BASE + path, timeout=10) as response:
        return response.read()


def convert() -> dict:
    edge = "----partition"
    head = f'--{edge}\r\nContent-Disposition: form-data; name="files"; filename="p.png"\r\n\r\n'
    body = head.encode() + IMAGE.read_bytes() + f"\r\n--{edge}--\r\n".encode()
    request = urllib.request.Request(
        BASE + "api/conversions",
        body,
        {"Content-Type": f"multipart/form-data; boundary={edge}"},
    )
    job = json.load(urllib.request.urlopen(request))
    while job["status"] in ("queued", "running"):
        time.sleep(2)
        job = json.loads(get(f"api/conversions/{job['id']}"))
    return job


def main() -> None:
    # Accents volontaires : beaucoup de noms d'utilisateur Windows en contiennent.
    home = tempfile.mkdtemp(prefix="Éloïse ")
    env = {**os.environ, "LOCALAPPDATA": home, "PORT": "8799", "NO_BROWSER": "1"}
    app = subprocess.Popen([str(Path(sys.argv[1]).resolve())], env=env)
    try:
        start = time.time()
        while True:
            try:
                get("api/health")
                break
            except OSError:
                assert app.poll() is None, "l'application s'est arrêtée"
                assert time.time() - start < 240, "l'application ne démarre pas"
                time.sleep(1)
        print(f"démarrage : {time.time() - start:.0f} s")
        assert b'id="root"' in get("")
        start = time.time()
        job = convert()
        print(f"conversion : {time.time() - start:.0f} s", json.dumps(job))
        if job["status"] != "done":
            for log in Path(home).rglob("*.log"):
                print(log.read_text(encoding="utf-8", errors="replace")[-4000:])
            sys.exit(1)
        assert job["result"]["measures"] == 16
        assert 83 <= job["result"]["notes"] <= 89  # 86 notes imprimées
        assert get(f"api/conversions/{job['id']}/score.mid").startswith(b"MThd")
    finally:
        if os.name == "nt":  # l'exécutable est un lanceur : il faut arrêter aussi son enfant
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(app.pid)], check=False)
        else:
            app.terminate()
        app.wait(30)


if __name__ == "__main__":
    main()
