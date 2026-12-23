import io

import cv2
import numpy as np
import pytest
from PIL import Image

from app.errors import ConversionError
from app.services import imaging


def encode(rgb: np.ndarray, fmt: str = "PNG", **options) -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(rgb).save(buffer, fmt, **options)
    return buffer.getvalue()


def photograph(page: np.ndarray) -> np.ndarray:
    """Imite une photo : feuille de travers sur une table, ombre, flou léger et bruit."""
    rng = np.random.default_rng(1)
    h, w = page.shape[:2]
    out_w, out_h = 2100, 1500
    corners = np.float32([[230, 190], [1880, 130], [1990, 1330], [120, 1260]])
    matrix = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), corners)
    sheet = cv2.warpPerspective(page, matrix, (out_w, out_h), flags=cv2.INTER_AREA)
    mask = cv2.warpPerspective(np.full((h, w), 255, np.uint8), matrix, (out_w, out_h)) > 127
    photo = np.where(mask[..., None], sheet * 0.92, (95.0, 70.0, 50.0))
    y, x = np.mgrid[:out_h, :out_w]
    photo = photo * (0.55 + 0.45 * (0.6 * x / out_w + 0.4 * y / out_h))[..., None]
    photo = cv2.GaussianBlur(photo, (0, 0), 0.9) + rng.normal(0, 6, photo.shape)
    return photo.clip(0, 255).astype(np.uint8)


def code_of(rgb: np.ndarray) -> str:
    with pytest.raises(ConversionError) as caught:
        imaging.preprocess(rgb)
    return caught.value.code


def tilt(gray: np.ndarray) -> float:
    """Inclinaison des portées, en degrés, mesurée sur la première ligne de chaque côté."""
    ink = imaging.to_ink(gray)
    width = ink.shape[1]
    tops = []
    for start in (width // 6, 4 * width // 6):
        rows = ink[:, start : start + width // 10].mean(axis=1) > 0.6
        tops.append(np.flatnonzero(rows)[0])
    return float(np.degrees(np.arctan2(tops[1] - tops[0], width / 2)))


def test_clean_scan_is_accepted_without_warning(piano_page):
    assert imaging.preprocess(piano_page).warnings == []


def test_photo_is_flattened(piano_page):
    result = imaging.preprocess(photograph(piano_page))
    assert result.warnings == []
    assert abs(tilt(result.image)) < 0.3
    # Table retirée et ombre effacée : les bords sont clairs partout.
    border = np.concatenate([result.image[:10].ravel(), result.image[-10:].ravel()])
    assert np.median(border) > 230


def test_staves_get_the_same_scale_whatever_the_framing(piano_page):
    for page in (piano_page, piano_page[:500], np.kron(piano_page, np.ones((2, 2, 1), np.uint8))):
        image = imaging.preprocess(page).image
        assert abs(imaging.find_staves(imaging.to_ink(image))[1] - 17) < 1


def test_deskew(piano_page):
    h, w = piano_page.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), 6, 1)
    rotated = cv2.warpAffine(piano_page, matrix, (w, h), borderValue=(255, 255, 255))
    assert abs(tilt(imaging.preprocess(rotated).image)) < 0.3


def test_black_and_white_cleans_but_keeps_smooth_edges(piano_page):
    photo = photograph(piano_page)
    image = imaging.preprocess(photo, black_and_white=True).image
    assert (image == 255).mean() > 0.85
    assert ((image > 0) & (image < 255)).mean() > 0.005


def test_bad_images_are_explained(piano_page):
    photo = photograph(piano_page)
    assert code_of(cv2.GaussianBlur(photo, (0, 0), 6)) == "image_too_blurry"
    assert code_of(np.rot90(piano_page)) == "image_sideways"
    assert code_of(piano_page[::5, ::5]) == "image_too_small"
    assert code_of(np.full((1500, 1200, 3), 240, np.uint8)) == "no_staff_found"
    noise = np.random.default_rng(0).integers(0, 255, (1500, 1200, 3), dtype=np.uint8)
    assert code_of(noise) == "no_staff_found"


def test_load_pages(piano_page):
    assert imaging.load_pages(encode(piano_page))[0].shape == piano_page.shape
    pdf = io.BytesIO()
    sheet = Image.fromarray(piano_page)
    sheet.save(pdf, "PDF", save_all=True, append_images=[sheet])
    assert [p.shape[1] for p in imaging.load_pages(pdf.getvalue())] == [2000, 2000]


def test_exif_orientation_is_applied(piano_page):
    exif = Image.Exif()
    exif[0x0112] = 6
    height, width = piano_page.shape[:2]
    assert imaging.load_pages(encode(piano_page, "JPEG", exif=exif))[0].shape[:2] == (width, height)


@pytest.mark.parametrize("data", [b"bonjour", b"%PDF-1.7 tronque", b"\xff\xd8\xff\xe0abc"])
def test_unreadable_files(data):
    with pytest.raises(ConversionError) as caught:
        imaging.load_pages(data)
    assert caught.value.code == "unreadable_file"
