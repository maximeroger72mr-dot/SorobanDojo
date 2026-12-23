"""Application de bureau : un seul programme qui sert l'interface et l'API, et ouvre le navigateur.

Empaqueté par PyInstaller (voir desktop.spec). Rien n'est envoyé sur Internet.
"""

import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent


def pick_port() -> int:
    """8765 si possible (adresse stable), sinon un port libre."""
    for port in (8765, 0):
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return probe.getsockname()[1]
    raise SystemExit("Aucun port disponible.")


def open_when_ready(url: str) -> None:
    for _ in range(240):
        try:
            urllib.request.urlopen(url + "api/health", timeout=2).close()
            break
        except OSError:
            time.sleep(0.5)
    else:
        return
    print(f"\n  Prêt : {url}\n\n  Fermez cette fenêtre pour quitter l'application.\n", flush=True)
    if not os.environ.get("NO_BROWSER"):
        webbrowser.open(url)


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    print("\n  Partition vers MIDI\n  Démarrage…", flush=True)
    port = int(os.environ.get("PORT") or pick_port())
    # Un dossier par port : deux fenêtres ouvertes n'effacent pas leurs conversions respectives.
    root = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".cache") / "PartitionMidi"
    os.environ.setdefault("DATA_DIR", str(root / str(port)))
    os.environ.setdefault("STATIC_DIR", str(HERE / "frontend"))

    import uvicorn

    from app.main import app

    threading.Thread(
        target=open_when_ready, args=(f"http://127.0.0.1:{port}/",), daemon=True
    ).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--omr-worker"]:
        from app.services import omr_worker

        sys.exit(omr_worker.main(sys.argv[2], sys.argv[3]))
    main()
