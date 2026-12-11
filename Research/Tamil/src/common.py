"""Paths and small helpers shared by the Tamil preprocessing notebooks (notebooks/01_preprocessing: 01 inspection ->
02 registration -> 03 extraction -> 04 segmentation -> 06 quality control).

Each notebook's first cell puts this folder on the import path. Figures are saved to the step's `review/` folder,
never only shown, so a run with no display (`jupyter nbconvert --execute`) leaves everything needed for the checks.

The method is the Sinhala one (Research/Sinhala/notebooks/01_preprocessing, display_v2). What differs for the Tamil
form is written next to the setting that changes.
"""
from pathlib import Path
import re

import cv2
import numpy as np
from PIL import Image

TAMIL     = Path(__file__).resolve().parents[1]
DATA      = TAMIL / "data"                                  # git-ignored: scans and everything made from them
RAW_DIR   = DATA / "01_raw"                                 # TA_001.png ...: read-only
INTER     = DATA / "02_intermediate"
INSP_DIR  = INTER / "01_inspection"
REG_DIR   = INTER / "02_registered"
HW_DIR    = INTER / "03_handwriting"
RGB_DIR   = HW_DIR / "colour"                               # original-colour handwriting on white
MASK_DIR  = HW_DIR / "masks"                                # soft ink mask, 255 = ink
PARA_DIR  = INTER / "04_paragraphs"                         # cut log, cut paths, far marks, review sheets
DISPLAY   = DATA / "03_processed" / "display_v2"
FINAL_DIR = DISPLAY / "paragraphs"                          # TA-001-1.png ...: what is uploaded to the Registry
CONFIG    = TAMIL / "configs" / "display_v2.json"

DPI   = 600
SMALL = 4                                                   # page-level checks run on 4x smaller copies

ID_RE = re.compile(r"TA_(\d{3})")


def page_ids() -> list[str]:
    """TA_001, TA_002, ... as found in 01_raw."""
    return sorted(p.stem for p in RAW_DIR.glob("TA_*.png") if ID_RE.fullmatch(p.stem))


def code_of(sid: str) -> str:
    """TA_007 -> TA-007 (the Registry's writer code)."""
    return "TA-" + ID_RE.fullmatch(sid).group(1)


def load_gray(folder: Path, sid: str, scale: int = 1) -> np.ndarray:
    g = cv2.imread(str(folder / f"{sid}.png"), cv2.IMREAD_GRAYSCALE)
    return cv2.resize(g, None, fx=1 / scale, fy=1 / scale, interpolation=cv2.INTER_AREA) if scale > 1 else g


def crop_frac(a: np.ndarray, box) -> np.ndarray:
    h, w = a.shape[:2]
    x0, y0, x1, y1 = box
    return a[int(h * y0):int(h * y1), int(w * x0):int(w * x1)]


def rotate(gray: np.ndarray, angle: float, nearest: bool = False) -> np.ndarray:
    """Rotate about the centre by `angle` degrees (counter-clockwise), white fill."""
    h, w = gray.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    flag = cv2.INTER_NEAREST if nearest else cv2.INTER_LINEAR
    return cv2.warpAffine(gray, M, (w, h), flags=flag, borderValue=255)


def save_final_png(path: Path, bgr: np.ndarray) -> None:
    """Final paragraph image: RGB PNG with 600 dpi stored (pHYs), which the Registry's upload check reads."""
    Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)).save(path, dpi=(DPI, DPI), compress_level=3)


def mkdirs(*dirs: Path) -> None:
    for d in dirs:
        d.mkdir(parents=True, exist_ok=True)
