# %% [markdown]
# # 01 Data inspection (Tamil)
# Count the scans, read dpi and size, measure page tilt, find the writing box, rough ink amount and pen colour.
# Nothing is changed. Same measures as the Sinhala notebook 01.
#
# **Tamil form:** the passage has no frame around it, so the only long horizontal line in the upper half of the page
# is the writing box's top border. Some pages sit up to ~3% lower on the scanner glass, so the search range is wider
# than in Sinhala.
#
# **Layouts** (found on the first 15 scans, 5 Dec 2026). Like Sinhala A/B/C, a page is only ever aligned to a page of
# its own layout: aligning across layouts would resize the handwriting.
#
# | Layout | Box top | Box width | What it is | Pages |
# |---|---|---|---|---|
# | A | ~0.36 | ~0.82 of the page | the form at full size | TA_001, 002, 004-009, 014 |
# | B | ~0.34 | ~0.70 | the same form printed ~14% smaller (scale fit 1.16 against A) | TA_003, 010, 011, 012 |
# | C | ~0.30 | ~0.82 | another version: passage lines break at other words, taller box, one-line footer | TA_013, 015 |
#
# **Input:** `data/01_raw/TA_xxx.png` (+ `trace_index.csv`: original file name and the number written on the form).
# **Output:** `data/02_intermediate/01_inspection/inspection.csv`, `review/contact_sheet.png`.

# %%
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import cv2
from PIL import Image

from common import RAW_DIR, INSP_DIR, page_ids, crop_frac, rotate, mkdirs

REVIEW = INSP_DIR / "review"
mkdirs(INSP_DIR, REVIEW)
ids = page_ids()
nums = [int(s[3:]) for s in ids]
print(f"{len(ids)} scans | missing numbers: {sorted(set(range(1, max(nums) + 1)) - set(nums))}")

# %% File header: size and dpi (PIL reads the header only)
rows = []
for sid in ids:
    with Image.open(RAW_DIR / f"{sid}.png") as im:
        dpi = im.info.get("dpi", (None, None))[0]
        rows.append({"id": sid, "width": im.width, "height": im.height, "mode": im.mode,
                     "dpi": round(dpi) if dpi else None, "mb": round((RAW_DIR / f"{sid}.png").stat().st_size / 1e6, 1)})
facts = pd.DataFrame(rows).set_index("id")

# %% Measures per page
PRINT_BOX = (0.05, 0.16, 0.95, 0.32)   # the printed passage (two paragraphs, 4 + 5 lines)
BOX_RANGE = (0.28, 0.48)               # where the writing box's top border can be (page fraction)


def skew_deg(gray, angles=np.arange(-3, 3.01, 0.25)):
    """Page tilt: the rotation that makes the printed passage rows sharpest."""
    region = crop_frac(gray, PRINT_BOX)
    scores = [(rotate(region, a, nearest=True) < 128).sum(axis=1).var() for a in angles]
    return float(angles[int(np.argmax(scores))])


def writing_box_top(gray, skew):
    """Top border of the writing box: the first near-continuous line (>= 80% dark across) in BOX_RANGE."""
    g = rotate(gray, skew, nearest=True)
    h, w = g.shape
    dark = (g[:, int(w * 0.15):int(w * 0.85)] < 200).astype(np.uint8)
    dark = cv2.dilate(dark, np.ones((3, 1), np.uint8))
    ys = np.where(dark.mean(axis=1) > 0.8)[0] / h
    ys = ys[(ys > BOX_RANGE[0]) & (ys < BOX_RANGE[1])]
    return round(float(ys.min()), 3) if len(ys) else None


def box_sides(gray, skew, top):
    """Left and right border of the writing box: the darkest column near each side, in the box's rows."""
    g = rotate(gray, skew, nearest=True)
    h, w = g.shape
    cols = (255 - g[int(h * (top + 0.05)):int(h * (top + 0.40))]).astype(np.float32).mean(axis=0)
    left = int(w * 0.02) + int(np.argmax(cols[int(w * 0.02):int(w * 0.25)]))
    right = int(w * 0.75) + int(np.argmax(cols[int(w * 0.75):int(w * 0.98)]))
    return round(left / w, 3), round(right / w, 3)


def layout(top, width):
    if top is None or width is None:
        return "unknown"
    if width < 0.76:
        return "B"                                   # printed ~14% smaller
    return "C" if top < 0.33 else "A"


def measure(sid):
    bgr = cv2.imread(str(RAW_DIR / f"{sid}.png"), cv2.IMREAD_REDUCED_COLOR_4)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    skew = skew_deg(gray)
    top = writing_box_top(gray, skew)
    left, right = box_sides(gray, skew, top) if top is not None else (None, None)
    width = round(right - left, 3) if top is not None else None
    area = (0.12, (top or 0.36) + 0.01, 0.88, (top or 0.36) + 0.48)   # inside the box
    w_bgr = crop_frac(bgr.astype(np.int16), area)
    ink = crop_frac(gray, area) < 160
    b_minus_r = (w_bgr[..., 0] - w_bgr[..., 2])[ink]
    vals = {"skew_deg": skew, "box_top": top, "box_left": left, "box_right": right, "box_width": width,
            "layout": layout(top, width),
            "ink_%": round(100 * ink.mean(), 2),
            "ink_b_minus_r": float(np.median(b_minus_r)) if ink.any() else np.nan}
    return vals, cv2.cvtColor(cv2.resize(bgr, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)


measures, thumbs = [], {}
for sid in ids:
    vals, thumbs[sid] = measure(sid)
    measures.append({"id": sid, **vals})
df = facts.join(pd.DataFrame(measures).set_index("id"))
df["ink_colour"] = np.where(df.ink_b_minus_r > 25, "blue", "black")

# %% Flags
rules = {
    "not_600dpi": df.dpi != 600,
    "odd_size":   (df.width != df.width.mode()[0]) | (df.height != df.height.mode()[0]),
    "skew_>1deg": df.skew_deg.abs() > 1,
    "layout?":    df.layout == "unknown",
}
df["qc_flags"] = pd.DataFrame(rules).apply(lambda r: ", ".join(k for k, v in r.items() if v), axis=1)
df.to_csv(INSP_DIR / "inspection.csv")
print(df[["width", "height", "dpi", "skew_deg", "box_top", "box_left", "box_right", "box_width", "layout", "ink_%",
          "ink_colour", "qc_flags"]].to_string())
print(df.layout.value_counts().to_dict())

# %% Contact sheet
cols = 8
fig, axes = plt.subplots(int(np.ceil(len(ids) / cols)), cols, figsize=(cols * 2, 2.9 * np.ceil(len(ids) / cols)))
for a in np.ravel(axes):
    a.axis("off")
for a, sid in zip(np.ravel(axes), ids):
    a.imshow(thumbs[sid])
    a.set_title(f"{sid} {df.loc[sid, 'layout']}", fontsize=8, color="red" if df.loc[sid, "qc_flags"] else "black")
plt.tight_layout()
fig.savefig(REVIEW / "contact_sheet.png", dpi=100)
plt.close(fig)
print("saved", REVIEW / "contact_sheet.png")
