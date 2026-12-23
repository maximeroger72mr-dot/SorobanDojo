"""Lecture des fichiers et prétraitement OpenCV avant la reconnaissance.

Étapes : perspective -> redressement -> éclairage -> débruitage -> contrôle.

L'image binarisée sert à trouver l'inclinaison et les portées, mais ce n'est pas elle que reçoit le
moteur : ses réseaux ont appris sur des photos. Mesuré sur une partition de référence, un seuillage
franc fait chuter les notes bien placées de 100 % à moins de 10 %.
"""

from __future__ import annotations

import io
import math
from dataclasses import dataclass, field

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image, ImageOps, UnidentifiedImageError

from .. import config, errors

Image.MAX_IMAGE_PIXELS = config.MAX_IMAGE_PIXELS

# Écart entre deux lignes de portée (pixels) dans l'image donnée au moteur. oemer ramène toutes les
# pages à la même surface, si bien qu'un recadrage grossit les notes au point de les rendre
# illisibles (77 notes lues sur 86, contre 86 à cette échelle).
TARGET_SPACING = 17
MAX_OMR_PIXELS = 9_000_000

WORK_PIXELS = 6_000_000
PDF_WIDTH_PX = 2000
MIN_WIDTH, MIN_HEIGHT = 500, 150


@dataclass
class Prepared:
    image: np.ndarray  # niveaux de gris, uint8
    warnings: list[str] = field(default_factory=list)


# --------------------------------------------------------------------------- lecture


def load_pages(data: bytes) -> list[np.ndarray]:
    """Décode un JPG, un PNG ou un PDF en une ou plusieurs images RVB."""
    if b"%PDF-" in data[:1024]:
        return _load_pdf(data)
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG")) as img:
            # PIL ne fait qu'avertir jusqu'à deux fois la limite : on refuse avant de décoder.
            if img.width * img.height > config.MAX_IMAGE_PIXELS:
                raise errors.too_large()
            img = ImageOps.exif_transpose(img).convert("RGBA")
            flat = Image.new("RGBA", img.size, "white")
            flat.alpha_composite(img)
            return [np.asarray(flat.convert("RGB"))]
    except Image.DecompressionBombError as exc:
        raise errors.too_large() from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise errors.unreadable_file() from exc


def _load_pdf(data: bytes) -> list[np.ndarray]:
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError as exc:
        raise errors.unreadable_file() from exc
    try:
        if len(pdf) > config.MAX_PAGES:
            raise errors.ConversionError(
                "too_many_pages",
                f"Ce PDF compte {len(pdf)} pages ; la limite est de {config.MAX_PAGES}.",
                "Choisissez les pages à convertir.",
            )
        pages = []
        for page in pdf:
            width, height = page.get_size()
            scale = PDF_WIDTH_PX / width
            if width * height * scale * scale > config.MAX_IMAGE_PIXELS:
                raise errors.too_large()
            pages.append(np.asarray(page.render(scale=scale).to_pil().convert("RGB")))
        return pages
    except pdfium.PdfiumError as exc:
        raise errors.unreadable_file() from exc
    finally:
        pdf.close()


# --------------------------------------------------------------------- prétraitement


def preprocess(rgb: np.ndarray, black_and_white: bool = False) -> Prepared:
    height, width = rgb.shape[:2]
    if width < MIN_WIDTH or height < MIN_HEIGHT:
        raise errors.too_small()

    gray = cv2.cvtColor(_limit_size(rgb), cv2.COLOR_RGB2GRAY)
    gray = correct_perspective(gray)
    gray = flatten_lighting(gray)
    gray = deskew(gray)
    gray = denoise(gray)

    ink = to_ink(gray)
    coverage, spacing = find_staves(ink)
    if coverage < 0.15:
        if find_staves(np.rot90(ink))[0] >= 0.3:
            raise errors.sideways()
        blurry = ink.mean() > 0.002 and sharpness(gray) < 0.12  # sinon, page presque blanche
        raise errors.too_blurry() if blurry else errors.no_staff()

    warnings = []
    # Distance entre deux lignes d'une portée : en dessous, les têtes de notes fusionnent.
    if spacing < 7:
        warnings.append(
            "Les portées sont petites sur l'image : une photo plus rapprochée serait mieux lue."
        )
    if sharpness(gray) < 0.12:
        warnings.append("L'image manque de netteté : des notes peuvent être mal lues.")

    gray = scale_for_engine(gray, spacing)
    return Prepared(to_black_and_white(gray) if black_and_white else gray, warnings)


def _limit_size(img: np.ndarray) -> np.ndarray:
    height, width = img.shape[:2]
    ratio = math.sqrt(WORK_PIXELS / (height * width))
    if ratio >= 1:
        return img
    return cv2.resize(img, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)


def correct_perspective(gray: np.ndarray) -> np.ndarray:
    """Remet la feuille à plat si ses quatre bords se détachent du fond."""
    quad = _find_sheet(gray)
    if quad is None:
        return gray
    tl, tr, br, bl = quad
    width = round(max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl)))
    height = round(max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr)))
    target = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
    matrix = cv2.getPerspectiveTransform(quad.astype(np.float32), target)
    flat = cv2.warpPerspective(gray, matrix, (width, height), flags=cv2.INTER_CUBIC)
    # Le bord de la feuille laisse un liseré sombre qui ressemblerait à une barre de mesure.
    margin = max(2, round(0.006 * min(width, height)))
    return flat[margin:-margin, margin:-margin]


def _find_sheet(gray: np.ndarray) -> np.ndarray | None:
    ratio = 800 / max(gray.shape)
    small = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    # La fermeture efface l'encre : il ne reste que la feuille claire et le fond.
    small = cv2.morphologyEx(small, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    small = cv2.GaussianBlur(small, (7, 7), 0)
    level, mask = cv2.threshold(small, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    if not (mask == 0).any() or small[mask > 0].mean() - small[mask == 0].mean() < 40:
        return None  # pas de fond distinct : scan, capture d'écran ou photo déjà recadrée

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    sheet = max(contours, key=cv2.contourArea)
    area = cv2.contourArea(sheet)
    if not 0.25 < area / small.size < 0.97:
        return None
    hull = cv2.convexHull(sheet)
    for tolerance in (0.02, 0.03, 0.05):
        quad = cv2.approxPolyDP(hull, tolerance * cv2.arcLength(hull, True), True)
        if len(quad) == 4:
            break
    else:
        return None
    quad = quad.reshape(4, 2).astype(np.float64)
    # Un quadrilatère qui colle mal à la forme (main, ombre, page cornée) ferait plus de mal.
    if area / cv2.contourArea(quad.astype(np.float32)) < 0.93:
        return None

    total, delta = quad.sum(axis=1), quad[:, 1] - quad[:, 0]
    order = [total.argmin(), delta.argmin(), total.argmax(), delta.argmax()]
    if len(set(order)) < 4:
        return None
    quad = quad[order]
    for i in range(4):
        a, b = quad[i - 1] - quad[i], quad[(i + 1) % 4] - quad[i]
        if abs(np.dot(a, b)) / (np.linalg.norm(a) * np.linalg.norm(b)) > 0.45:  # < 63° ou > 117°
            return None
    return quad / ratio


def flatten_lighting(gray: np.ndarray) -> np.ndarray:
    """Divise par le fond estimé : supprime ombres et dégradés, papier ramené au blanc."""
    size = max(31, round(min(gray.shape) / 40)) | 1
    paper = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, np.ones((size, size), np.uint8))
    paper = cv2.GaussianBlur(paper, (0, 0), size / 2)
    flat = cv2.divide(gray, np.maximum(paper, 1), scale=255)
    # Étire les niveaux pour que l'encre soit franchement noire.
    dark = min(float(np.percentile(flat, 0.5)), 160.0)
    return np.clip((flat.astype(np.float32) - dark) * 255 / (250 - dark), 0, 255).astype(np.uint8)


def deskew(gray: np.ndarray) -> np.ndarray:
    """Remet les portées à l'horizontale (inclinaisons jusqu'à 20°)."""
    ink = to_ink(gray).astype(np.uint8) * 255
    lines = cv2.HoughLinesP(
        ink, 1, np.pi / 1800, 200, minLineLength=gray.shape[1] // 6, maxLineGap=8
    )
    if lines is None:
        return gray
    x1, y1, x2, y2 = lines.reshape(-1, 4).astype(np.float64).T
    angles = np.degrees(np.arctan2(y2 - y1, x2 - x1))
    lengths = np.hypot(x2 - x1, y2 - y1)
    keep = np.abs(angles) < 20
    if not keep.any():
        return gray
    angles, lengths = angles[keep], lengths[keep]
    order = np.argsort(angles)
    cumulated = np.cumsum(lengths[order])
    angle = angles[order][np.searchsorted(cumulated, cumulated[-1] / 2)]
    if abs(angle) < 0.15:
        return gray
    height, width = gray.shape
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1)
    cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
    new_w, new_h = round(height * sin + width * cos), round(height * cos + width * sin)
    matrix[:, 2] += (new_w - width) / 2, (new_h - height) / 2
    return cv2.warpAffine(gray, matrix, (new_w, new_h), flags=cv2.INTER_CUBIC, borderValue=255)


def denoise(gray: np.ndarray) -> np.ndarray:
    """Débruite seulement s'il y a du bruit : sinon on amincirait les lignes pour rien."""
    residue = cv2.absdiff(gray, cv2.medianBlur(gray, 3))[to_ink(gray) == 0]
    noise = float(residue[residue < 60].mean()) if residue.size else 0.0
    if noise < 1.5:
        return gray
    return cv2.fastNlMeansDenoising(gray, None, h=min(6 + 2 * noise, 20), searchWindowSize=15)


def scale_for_engine(gray: np.ndarray, spacing: float) -> np.ndarray:
    ratio = min(TARGET_SPACING / spacing, math.sqrt(MAX_OMR_PIXELS / gray.size))
    method = cv2.INTER_AREA if ratio < 1 else cv2.INTER_CUBIC
    return cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=method)


def to_black_and_white(gray: np.ndarray) -> np.ndarray:
    """Fond blanc uni et encre renforcée, bords lissés conservés.

    Les gris moyens ne sont pas foncés : sinon l'intérieur des blanches se bouche et le moteur les
    lit comme des noires.
    """
    return np.clip((gray.astype(np.float32) - 30) * 255 / 185, 0, 255).astype(np.uint8)


def to_ink(gray: np.ndarray) -> np.ndarray:
    """Binarisation : True là où il y a de l'encre."""
    block = max(31, round(min(gray.shape) / 30)) | 1
    return (
        cv2.adaptiveThreshold(
            gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block, 15
        )
        > 0
    )


# ------------------------------------------------------------------------- contrôle


def find_staves(ink: np.ndarray) -> tuple[float, float]:
    """Cherche des groupes de cinq lignes régulières.

    La page est découpée en bandes verticales, pour tolérer des portées courbées.
    Renvoie la part des bandes où une portée est visible et l'interligne médian (pixels).
    """
    strips = np.array_split(ink, max(8, ink.shape[1] // 60), axis=1)
    hits, spacings = 0, []
    for strip in strips:
        dark = np.concatenate([[False], strip.mean(axis=1) > 0.6, [False]]).astype(np.int8)
        edges = np.diff(dark)
        starts, ends = np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)
        centers, thickness = (starts + ends) / 2, ends - starts
        found = False
        for i in range(len(centers) - 4):
            gaps = np.diff(centers[i : i + 5])
            mean = gaps.mean()
            if (
                mean >= 4
                and np.abs(gaps - mean).max() <= max(1.5, 0.2 * mean)
                and thickness[i : i + 5].max() < 0.6 * mean
            ):
                found = True
                spacings.append(mean)
        hits += found
    return hits / len(strips), float(np.median(spacings)) if spacings else 0.0


def sharpness(gray: np.ndarray) -> float:
    """Raideur des contours, de 0 (flou) à 1 (trait net), indépendante de la quantité d'encre."""
    gradient = np.abs(np.diff(gray.astype(np.int16), axis=0))
    strong = gradient[gradient > 8]
    return float(np.percentile(strong, 95)) / 255 if strong.size > 100 else 0.0
