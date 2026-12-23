"""Processus séparé qui lance oemer sur UNE page.

    python -m app.services.omr_worker page.png page.musicxml

Un processus par page, parce qu'oemer garde tout son état dans des variables globales, que sa
mémoire est ainsi rendue au système, et qu'on peut l'interrompre. La sortie standard ne contient
que des lignes JSON : {"progress": 0.42} ou {"error": "code", ...}.
"""

from __future__ import annotations

import json
import os
import pickle
import sys
import traceback
import warnings
from argparse import Namespace

import cv2
import numpy as np

# Les « print » d'oemer partent vers stderr : stdout est réservé au protocole.
_protocol = sys.stdout
sys.stdout = sys.stderr
warnings.filterwarnings("ignore", category=UserWarning)

STEP = 192  # pas entre deux tuiles ; oemer utilise 128, deux fois plus lent pour le même résultat
BATCH = 8
# Part approximative du temps total : (début, fin) de chaque réseau.
PHASES = {"unet_big": (0.02, 0.35), "seg_net": (0.35, 0.90)}


def emit(**message) -> None:
    print(json.dumps(message), file=_protocol, flush=True)


def _positions(length: int, window: int) -> list[int]:
    return [*range(0, length - window, STEP), max(0, length - window)]


def fast_inference(model_path: str, img_path: str, **_ignored):
    """Remplace oemer.inference.inference : mêmes modèles, sans les tuiles vides."""
    import onnxruntime as rt

    with open(os.path.join(model_path, "metadata.pkl"), "rb") as handle:
        meta = pickle.load(handle)
    window, classes = meta["input_shape"][1], meta["output_shape"][-1]
    available = rt.get_available_providers()
    providers = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in available]
    session = rt.InferenceSession(os.path.join(model_path, "model.onnx"), providers=providers)

    # Pas de redimensionnement ici, contrairement à oemer : imaging.py a déjà mis à l'échelle.
    image = cv2.imread(img_path)
    height, width = image.shape[:2]
    # Une image très allongée peut être plus petite que la fenêtre du réseau.
    image = np.pad(
        image,
        ((0, max(0, window - height)), (0, max(0, window - width)), (0, 0)),
        constant_values=255,
    )
    tiles = [
        (y, x)
        for y in _positions(image.shape[0], window)
        for x in _positions(image.shape[1], window)
        if np.ptp(image[y : y + window, x : x + window]) > 40
    ]

    scores = np.zeros((*image.shape[:2], classes), np.float32)  # argmax d'une tuile sautée : fond
    start, end = PHASES[os.path.basename(model_path)]
    for i in range(0, len(tiles), BATCH):
        batch = tiles[i : i + BATCH]
        data = np.stack([image[y : y + window, x : x + window] for y, x in batch])
        for (y, x), out in zip(batch, session.run(meta["output_names"], {"input": data})[0]):
            scores[y : y + window, x : x + window] += out
        emit(progress=round(start + (end - start) * min(1, (i + BATCH) / len(tiles)), 3))
    # La somme suffit : diviser par le nombre de recouvrements ne change pas l'argmax.
    return scores[:height, :width].argmax(axis=-1), None


def run(img_path: str, out_path: str) -> None:
    # En premier : sous Windows, scikit-learn charge une vieille msvcp140.dll qui empêcherait
    # ensuite onnxruntime de démarrer.
    import onnxruntime  # noqa: F401
    from oemer import build_system, ete

    original_get_key = build_system.Measure.get_key

    def safe_get_key(self):
        # Plus de six altérations lues à la clé : oemer lèverait une ValueError fatale.
        try:
            return original_get_key(self)
        except ValueError:
            return build_system.Key(0)

    build_system.Measure.get_key = safe_get_key
    ete.inference = fast_inference
    ete.clear_data()
    ete.extract(
        Namespace(
            img_path=img_path,
            output_path=out_path,
            use_tf=False,
            save_cache=False,
            without_deskew=False,
        )
    )
    emit(progress=1.0)


def staves_per_system() -> int:
    from oemer import layers
    from oemer.utils import get_total_track_nums

    try:
        return get_total_track_nums() if len(layers.get_layer("staffs")) else 0
    except Exception:  # portées pas encore extraites au moment de l'échec
        return 0


def main(img_path: str, out_path: str) -> int:
    try:
        run(img_path, out_path)
        return 0
    except Exception:
        traceback.print_exc()
        staves = staves_per_system()
        if staves > 2:
            emit(error="unsupported_layout", staves=staves)
        else:
            emit(error="omr_failed")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
