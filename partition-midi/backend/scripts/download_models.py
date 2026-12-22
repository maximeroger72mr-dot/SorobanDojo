"""Télécharge les deux réseaux d'oemer (110 Mo) à l'endroit où il les cherche, et les vérifie."""

import hashlib
import importlib.util
import urllib.request
from pathlib import Path

URL = "https://github.com/BreezeWhite/oemer/releases/download/checkpoints/"
MODELS = {
    "unet_big": (
        "1st_model.onnx",
        "37512e858731096439746f60b377c049f07055b4a23ec6eb9a178ce92cfba174",
    ),
    "seg_net": (
        "2nd_model.onnx",
        "ed2e1a86ea75712ee6cdc740e96f7a36753543cf9bb980227c071c9256d9d82e",
    ),
}


def digest(path: Path) -> str:
    with open(path, "rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def main() -> None:
    # find_spec : localise oemer sans l'importer.
    package = Path(importlib.util.find_spec("oemer").origin).parent
    for folder, (name, expected) in MODELS.items():
        target = package / "checkpoints" / folder / "model.onnx"
        if target.exists() and digest(target) == expected:
            print(f"{folder} : déjà présent")
            continue
        print(f"{folder} : téléchargement…", flush=True)
        partial = target.with_suffix(".part")
        urllib.request.urlretrieve(URL + name, partial)
        if digest(partial) != expected:
            partial.unlink()
            raise SystemExit(f"{name} : somme de contrôle incorrecte, téléchargement à refaire.")
        partial.replace(target)


if __name__ == "__main__":
    main()
