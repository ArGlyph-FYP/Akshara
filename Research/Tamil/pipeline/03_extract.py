# %% [markdown]
# # 03 Handwriting extraction (Tamil)
# Keep **all** of the handwriting **in its original colour**; remove everything printed: the box lines, the instruction
# line above the box and the footer below it. Writing that runs past the box is kept. This is the Sinhala notebook 03
# (display_v2) method, unchanged: read that notebook for why each rule is as it is. Functions marked "(Sinhala 03)"
# are copied from it as they are.
#
# **Rules (display_v2)**
# - One fixed **canvas** per layout (box + 260 px left/right, + 300 px below, up to just under the passage above).
# - **Colour image:** the registered scan divided by the local paper colour (paper -> white; hue, darkness, stroke
#   edges stay as scanned). Pixels that are not handwriting are set to white.
# - **Soft mask:** 0 = paper, 255 = full ink, in-between kept. No hard threshold, no thinning or thickening.
# - Print outside the box is removed with a **print template** per layout (what is dark on most of its pages), aligned
#   to each page; on blue-pen pages blue pixels on the print are kept (handwriting over it).
# - Box lines are erased except where a stroke crosses them (the "bridge") and, on blue-pen pages, blue pixels.
# - Uncertain places are **flagged, not fixed**.
#
# **Tamil differences**
# - The passage has no frame, so the canvas starts 14 px below the passage's last printed line (Sinhala: below the
#   passage box border). The instruction line ("உங்கள் கையெழுத்தில்...") is inside the canvas and removed by the template.
# - Layouts with few pages: a pixel counts as printed when it is dark on >= 40% of the layout's pages, but on at least
#   2 pages (layout C has only 2), so one page's handwriting is never taken for print.
# - The thin paper shows the print on the back faintly inside the box. Measured on TA_001 (5 Dec 2026): 99.9% of
#   it is lighter than 0.08 darkness, i.e. below `LO`, the paper noise level, so the soft mask leaves it out; the
#   rest is caught as dust or flagged. Check it on the contact sheets.
# - The scanner's colour fringe makes the edges of the black print bluish, so on blue-pen pages bits of the
#   instruction line and footer survived as "blue writing". A blob outside the box that isn't connected to the
#   writing inside it and lies mostly on the print is dropped (`PRINT_FRINGE`, counted in `print_fringe_blobs`).
#   The same happens on the dotted box lines: a blob lying (almost) entirely on a line band is dropped
#   (`LINE_FRINGE`, `line_fringe_blobs` / `line_fringe_px`). A stroke crossing a line continues off the band, so it
#   stays; a pen dot sitting exactly on a line would go, so pages with many `line_fringe_px` are worth a look.
#
# **Input:** `02_registered/` + `registration_log.csv`, `inspection.csv`.
# **Output:** `03_handwriting/colour/TA_xxx.png`, `masks/TA_xxx.png`, `extraction_log.csv`, `frames.csv`,
# `print_template_<layout>.png`, `review/` (contact sheet, scan-vs-extraction for every page, flag zooms).

# %%
import json
import sys

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import cv2
from scipy import ndimage

from common import INSP_DIR, REG_DIR, HW_DIR, RGB_DIR, MASK_DIR, load_gray, mkdirs

REVIEW = HW_DIR / "review"
mkdirs(RGB_DIR, MASK_DIR, REVIEW)
LOG_CSV = HW_DIR / "extraction_log.csv"
insp = pd.read_csv(INSP_DIR / "inspection.csv", index_col="id")
reg = pd.read_csv(REG_DIR / "registration_log.csv", index_col="id")
pages = insp.join(reg[["ref", "status"]])
print(len(pages), "pages |", pages.layout.value_counts().to_dict(), "| registered ok:", (pages.status == "ok").sum())

# %% Settings (Sinhala 03 values; distances in full-resolution px, 600 dpi: 24 px = 1 mm)
SIDES = ("top", "bottom", "left", "right")
AXIS = {"top": "h", "bottom": "h", "left": "v", "right": "v"}
INWARD = {"top": 1, "bottom": -1, "left": 1, "right": -1}

SEARCH = {"top": 20, "bottom": 20, "left": 30, "right": 30}   # Tamil: the footer starts ~30 px below the bottom
                                                               # line (Sinhala 46+), so +-40 locked onto the footer
HALF = 7
LO = 0.08
SPECK_PX = 30
TOUCH = 24
FAINT = 0.5
FLAG_PX = 100

BRIDGE_REACH = 6
BRIDGE_WIDTH = 5
BRIDGE_PIECE = 48
BRIDGE_MIN = 20
BRIDGE_EDGE = 2

EXPAND = {"left": 260, "right": 260, "bottom": 300}
TOP_CLEAR = 14       # canvas starts 14 px below the passage's last printed line (Tamil: no passage frame)
EDGE_GUARD = 12
EDGE_PX = 20

PRINT_GRAY = 180
PRINT_SHARE = 0.4
PRINT_MIN_PAGES = 2  # Tamil: ... and dark on at least 2 pages
PRINT_LOW = 0.15
PRINT_SHIFT = 24
PRINT_GROW = 3
PRINT_FRINGE = 0.5   # Tamil: a lone blob outside the box with >= 50% of its pixels on the print is the print's colour fringe
LINE_FRINGE = 0.9    # Tamil: a blob with >= 90% of its pixels on a box-line band (+4 px) is the line's colour fringe

BLUE_CHROMA = 15
BLUE_B = -5

# %% Box lines (Sinhala 03)


def chunk_peaks(D, expect, search, span, step):
    out = []
    for s in range(span[0], span[1] - step + 1, step):
        c = s + step / 2
        p = expect(c)
        lo = int(round(p - search))
        prof = D[lo:lo + 2 * search + 1, s:s + step].mean(axis=1)
        prof = np.convolve(prof, np.ones(5) / 5, mode="same")
        out.append((c, lo, prof))
    return out


def fit_line(D, expect, search, span):
    pk = chunk_peaks(D, expect, search, span, 200)
    t = np.array([c for c, _, _ in pk]); pos = np.array([lo + p.argmax() for _, lo, p in pk])
    strength = np.array([p.max() for _, _, p in pk])
    keep = np.ones(len(t), bool)
    for _ in range(3):
        b, a = np.polyfit(t[keep], pos[keep], 1)
        res = np.abs(pos - (a + b * t))
        keep = res <= max(3.0, 2.5 * np.median(res[keep]))
    return {"a": float(a), "b": float(b), "strength": float(np.median(strength[keep])), "inliers": float(keep.mean())}


def trace_line(D, fit, span, n, search=20, step=100):
    line = lambda c: fit["a"] + fit["b"] * c
    t, cen = [], []
    for c, lo, prof in chunk_peaks(D, line, search, span, step):
        peaks = [i for i in range(1, len(prof) - 1)
                 if prof[i] >= prof[i - 1] and prof[i] >= prof[i + 1] and prof[i] >= 0.5 * fit["strength"]]
        best = min(peaks, key=lambda i: abs(lo + i - line(c))) if peaks else line(c) - lo
        t.append(c); cen.append(lo + best)
    t, cen = np.array(t), np.array(cen, float)
    jump = np.abs(np.diff(cen, prepend=cen[0])) + np.abs(np.diff(cen, append=cen[-1]))
    idx = np.clip(np.searchsorted(t, np.arange(n)), 0, len(t) - 1)
    centre = np.interp(np.arange(n), t, cen)
    return {"centre": centre, "half": HALF + jump[idx], "max_jump": float(np.abs(np.diff(cen)).max())}


def find_box(gray, prior, search):
    D = (255 - gray).astype(np.float32)
    H, W = gray.shape
    exp = {s: (lambda c, p=prior[s]: p["a"] + p["b"] * c) if isinstance(prior[s], dict)
              else (lambda c, p=prior[s]: p) for s in SIDES}
    x0, x1 = exp["left"](H / 2), exp["right"](H / 2)
    y0, y1 = exp["top"](W / 2), exp["bottom"](W / 2)
    span = {"h": (int(x0) + 60, int(x1) - 60), "v": (int(y0) + 60, int(y1) - 60)}
    box = {}
    for s in SIDES:
        Ds = D if AXIS[s] == "h" else D.T
        srch = search[s] if isinstance(search, dict) else search
        fit = fit_line(Ds, exp[s], srch, span[AXIS[s]])
        box[s] = {**fit, **trace_line(Ds, fit, span[AXIS[s]], W if AXIS[s] == "h" else H)}
    return box


def box_bottom_frac(small):
    h, w = small.shape
    dark = (small[:, int(w * 0.15):int(w * 0.85)] < 200).mean(axis=1)
    lo, hi = int(h * 0.75), int(h * 0.97)
    return (lo + int(np.argmax(dark[lo:hi]))) / h


def passage_bottom(gray, top, x0, x1):
    """Tamil: last row of the printed passage. Going up from the box: the gap, the instruction line, another gap,
    then the passage's last line. Rows are merged over 0.5 mm so the gaps inside a line of text don't count
    (1 mm closed the narrow gap above the instruction line on layout C)."""
    r0 = int(top) - 900
    dark = (gray[r0:int(top) - 15, x0 + 50:x1 - 50] < 160).mean(axis=1) > 0.002
    merged = cv2.dilate(dark.astype(np.uint8)[:, None], np.ones((13, 1), np.uint8)).ravel() > 0
    i = len(merged) - 1
    for want in (False, True, False):           # gap above the box, instruction line, gap above it
        while i >= 0 and merged[i] != want:
            i -= 1
        while i >= 0 and merged[i] == want:
            i -= 1
    while i >= 0 and not dark[i]:               # merged band -> the last really dark row of the passage
        i -= 1
    return r0 + i


# %% Reference geometry per layout: frame (box line centres) and canvas
refs = {}
for L, grp in pages.groupby("layout"):
    if L == "unknown":
        continue
    sid = grp.ref.iloc[0]
    g = load_gray(REG_DIR, sid)
    H, W = g.shape
    top, bottom = insp.loc[sid, "box_top"] * H, box_bottom_frac(load_gray(REG_DIR, sid, 4)) * H
    cols = (255 - g[int(top) + 100:int(bottom) - 100]).mean(axis=0)
    left = int(W * 0.02) + int(np.argmax(cols[int(W * 0.02):int(W * 0.25)]))
    right = int(W * 0.75) + int(np.argmax(cols[int(W * 0.75):int(W * 0.98)]))
    box = find_box(g, {"top": top, "bottom": bottom, "left": left, "right": right}, 30)
    at = lambda s, c: box[s]["a"] + box[s]["b"] * c
    frame = tuple(int(round(v)) for v in ((at("left", top) + at("left", bottom)) / 2, at("top", W / 2),
                                          (at("right", top) + at("right", bottom)) / 2, at("bottom", W / 2)))
    x0, y0, x1, y1 = frame
    canvas = (max(EDGE_GUARD, x0 - EXPAND["left"]), passage_bottom(g, y0, x0, x1) + TOP_CLEAR,
              min(W - EDGE_GUARD, x1 + EXPAND["right"]), min(H - EDGE_GUARD, y1 + EXPAND["bottom"]))
    refs[L] = {"id": sid, "box": box, "frame": frame, "canvas": canvas, "n": len(grp)}
    print(f"layout {L}: ref {sid} | frame x {x0}-{x1}, y {y0}-{y1} ({x1 - x0}x{y1 - y0} px) | canvas "
          f"{canvas[2] - canvas[0]}x{canvas[3] - canvas[1]} px; beyond the box: top {y0 - canvas[1]}, "
          f"bottom {canvas[3] - y1}, left {x0 - canvas[0]}, right {canvas[2] - x1} px")

frames = pd.DataFrame({L: {**dict(zip(["x0", "y0", "x1", "y1"], r["frame"])),
                           **dict(zip(["cx0", "cy0", "cx1", "cy1"], r["canvas"])), "ref": r["id"]}
                       for L, r in refs.items()}).T.rename_axis("layout")
frames.to_csv(HW_DIR / "frames.csv")

# %% Print template, ink colour, soft mask (Sinhala 03; template threshold: Tamil rule for small layouts)
REDO_TEMPLATE = False


def print_template(L):
    path = HW_DIR / f"print_template_{L}.png"
    if path.exists() and not REDO_TEMPLATE:
        return cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    ids = pages.index[(pages.layout == L) & (pages.status == "ok")]
    count = None
    for sid in ids:
        dark = (load_gray(REG_DIR, sid) < PRINT_GRAY).astype(np.uint16)
        count = dark if count is None else count + dark
    share = (255 - np.round(255 * count / len(ids))).astype(np.uint8)
    cv2.imwrite(str(path), share, [cv2.IMWRITE_PNG_COMPRESSION, 3])
    return share


def printed_pixels(t, n_pages):
    share = (255 - t.astype(np.float32)) / 255
    strong_at = max(PRINT_SHARE, min(1.0, PRINT_MIN_PAGES / n_pages)) - 1e-6
    low = (cv2.GaussianBlur(share, (0, 0), 1.5) >= PRINT_LOW).astype(np.uint8)
    n, lab = cv2.connectedComponents(low, connectivity=8)
    strong = np.zeros(n, bool); strong[np.unique(lab[share >= strong_at])] = True; strong[0] = False
    return strong[lab]


templates = {}
for L, r in refs.items():
    templates[L] = np.pad(printed_pixels(print_template(L), r["n"]), PRINT_SHIFT)
    print(f"layout {L}: template from {r['n']} pages, {templates[L].mean() * 100:.2f}% of the page printed")


def align_print(gray_pad, printed, r0, r1, c0, c1):
    S = PRINT_SHIFT
    tmpl = printed[r0 + S:r1 + S, c0 + S:c1 + S].astype(np.float32)
    if r1 - r0 < 8 or tmpl.sum() < 50:
        return 0, 0, 0.0
    search = (gray_pad[r0:r1 + 2 * S, c0:c1 + 2 * S] < PRINT_GRAY).astype(np.float32)
    res = cv2.matchTemplate(search, tmpl, cv2.TM_CCOEFF_NORMED)
    iy, ix = np.unravel_index(int(np.argmax(res)), res.shape)
    return int(iy - S), int(ix - S), float(res.max())


def print_mask(gray, L, box, canvas):
    S = PRINT_SHIFT
    cx0, cy0, cx1, cy1 = canvas
    printed = templates[L]
    gray_pad = np.pad(gray, S, constant_values=255)
    top_line = int(box["top"]["centre"][cx0:cx1].min() - HALF - 6)
    bot_line = int(box["bottom"]["centre"][cx0:cx1].max() + HALF + 6)
    out = np.zeros((cy1 - cy0, cx1 - cx0), bool)
    info = {}
    for name, (r0, r1) in {"top": (cy0, top_line), "bottom": (bot_line, cy1)}.items():
        dy, dx, score = align_print(gray_pad, printed, r0, r1, cx0, cx1)
        out[r0 - cy0:r1 - cy0] = printed[r0 - dy + S:r1 - dy + S, cx0 - dx + S:cx1 - dx + S]
        info.update({f"print_{name}_dy": dy, f"print_{name}_dx": dx, f"print_{name}_score": round(score, 2)})
    out = cv2.dilate(out.astype(np.uint8), np.ones((2 * PRINT_GROW + 1,) * 2, np.uint8)) > 0
    return out, info


def background(bgr, k=21, f=8):
    small = cv2.resize(bgr, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.medianBlur(small, k), (bgr.shape[1], bgr.shape[0]), interpolation=cv2.INTER_LINEAR)


def paper_corrected(bgr):
    return np.minimum(bgr.astype(np.float32) / np.maximum(background(bgr).astype(np.float32), 1), 1.0)


def colour_measures(flat8):
    lab = cv2.cvtColor(flat8, cv2.COLOR_BGR2LAB)
    a = lab[..., 1].astype(np.int16) - 128
    b = lab[..., 2].astype(np.int16) - 128
    return a, b, np.hypot(a, b).astype(np.float32)


def pen_colour(a, b, solid):
    ma, mb = float(np.median(a[solid])), float(np.median(b[solid]))
    chroma = float(np.hypot(ma, mb))
    return ("black" if chroma < BLUE_CHROMA else "blue"), round(chroma, 1)


# %% Line erasing with the stroke "bridge" (Sinhala 03)


def line_coords(line, axis, shape, off):
    h, w = shape; oy, ox = off
    if axis == "h":
        c, hw = line["centre"][ox:ox + w], line["half"][ox:ox + w]
        return np.arange(oy, oy + h, dtype=np.float32)[:, None] - c[None, :], np.broadcast_to(hw[None, :], shape)
    c, hw = line["centre"][oy:oy + h], line["half"][oy:oy + h]
    return np.arange(ox, ox + w, dtype=np.float32)[None, :] - c[:, None], np.broadcast_to(hw[:, None], shape)


def line_extent(box, axis, shape, off):
    h, w = shape; oy, ox = off
    m = np.zeros(shape, bool)
    if axis == "h":
        lo = int(box["left"]["centre"][oy:oy + h].min()) - ox - 2 * HALF
        hi = int(box["right"]["centre"][oy:oy + h].max()) - ox + 2 * HALF
        m[:, max(lo, 0):max(hi + 1, 0)] = True
    else:
        lo = int(box["top"]["centre"][ox:ox + w].min()) - oy - 2 * HALF
        hi = int(box["bottom"]["centre"][ox:ox + w].max()) - oy + 2 * HALF
        m[max(lo, 0):max(hi + 1, 0), :] = True
    return m


def bridge_pairs(side_a, side_b, band, axis):
    out = np.zeros(band.shape, np.uint8)
    ax = 1 if axis == "h" else 0
    pieces = []
    for m in (side_a, side_b):
        n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
        p0, ln = (st[:, cv2.CC_STAT_LEFT], st[:, cv2.CC_STAT_WIDTH]) if ax == 1 else (st[:, cv2.CC_STAT_TOP], st[:, cv2.CC_STAT_HEIGHT])
        pieces.append((lab, [(i, p0[i], p0[i] + ln[i] - 1) for i in range(1, n)
                             if ln[i] <= BRIDGE_PIECE and st[i, cv2.CC_STAT_AREA] >= BRIDGE_MIN]))
    (lab_a, pa), (lab_b, pb) = pieces
    if not pa or not pb:
        return out > 0
    ov = np.array([[min(e1, e2) - max(s1, s2) for (_, s2, e2) in pb] for (_, s1, e1) in pa], float)
    maxgap = -(2 * BRIDGE_REACH + BRIDGE_WIDTH)
    best_a, best_b = ov.argmax(axis=1), ov.argmax(axis=0)
    for i, j in zip(*np.nonzero(ov >= maxgap)):
        if not (ov[i, j] >= 0 or best_a[i] == j or best_b[j] == i):
            continue
        (_, sa, ea), (_, sb, eb) = pa[i], pb[j]
        gap = max(0, -int(ov[i, j]))
        lo, hi = (sb, eb) if ea - sa > eb - sb else (sa, ea)
        lo, hi = lo - BRIDGE_WIDTH - gap, hi + BRIDGE_WIDTH + gap
        ys, xs = np.nonzero((lab_a == pa[i][0]) | (lab_b == pb[j][0]))
        t = xs if ax == 1 else ys
        sel = (t >= lo) & (t <= hi)
        if sel.sum() < 3:
            continue
        hull = cv2.convexHull(np.stack([xs[sel], ys[sel]], 1).astype(np.int32))
        cv2.fillConvexPoly(out, hull, 1)
    return (out > 0) & band


def erase_line(alpha, dist, hw, axis, extent, keep_px=None):
    ink = (alpha > 0.3) & extent
    ax = 0 if axis == "h" else 1
    a_side = (ink & (dist < -hw) & (dist >= -hw - 4)).any(axis=ax)
    b_side = (ink & (dist > hw) & (dist <= hw + 4)).any(axis=ax)
    cross = cv2.dilate((a_side & b_side).astype(np.uint8).reshape(1, -1), np.ones((1, 9), np.uint8)).ravel() > 0
    band = (np.abs(dist) <= hw) & extent
    if not band.any():
        return int(cross.sum())
    rows, cols = np.flatnonzero(band.any(axis=1)), np.flatnonzero(band.any(axis=0))
    pad = 2 * int(np.ceil(hw[band].max())) + 13
    r0, r1 = max(rows[0] - pad, 0), rows[-1] + pad + 1
    c0, c1 = max(cols[0] - pad, 0), cols[-1] + pad + 1
    ik, dd, hd, bd = ink[r0:r1, c0:c1], dist[r0:r1, c0:c1], hw[r0:r1, c0:c1], band[r0:r1, c0:c1]
    side_a = ik & (dd < -hd) & (dd >= -hd - BRIDGE_REACH)
    side_b = ik & (dd > hd) & (dd <= hd + BRIDGE_REACH)
    sd = (side_a | side_b).astype(np.uint8)
    core = np.zeros(bd.shape, bool)
    for h in np.unique(hw[band]):
        n = 2 * int(np.ceil(h)) + 13
        k = np.ones((n, BRIDGE_WIDTH) if axis == "h" else (BRIDGE_WIDTH, n), np.uint8)
        core |= (cv2.morphologyEx(sd, cv2.MORPH_CLOSE, k) > 0) & bd & (hd == h)
    br = (core | bridge_pairs(side_a, side_b, bd, axis)).astype(np.uint8)
    br = cv2.dilate(br, np.ones((2 * BRIDGE_EDGE + 1,) * 2, np.uint8)) > 0
    bridge = np.zeros(band.shape, bool)
    bridge[r0:r1, c0:c1] = br & bd
    erase = band & ~bridge
    if keep_px is not None:
        erase &= ~keep_px
    alpha[erase] = 0
    return int(cross.sum())


# Set by hand after checking the review sheets (page fractions for PRIVACY, canvas px for the others).
PRIVACY = {}      # e.g. {"TA_004": [(0.64, 0.86, 0.96, 1.00)]}: a name or signature to blank
KEEP_BAND = {}    # boxes where the line band is not erased (a stroke lying along the line)
KEEP_BLOBS = {}   # boxes whose blobs are kept although a clean-up rule would drop them


def boxes_mask(boxes, shape):
    m = np.zeros(shape, bool)
    for x0, y0, x1, y1 in boxes:
        m[max(y0, 0):max(y1, 0), max(x0, 0):max(x1, 0)] = True
    return m


# %% Extract one page (Sinhala 03 `extract`)


def extract(sid):
    L = pages.loc[sid, "layout"]; ref = refs[L]
    bgr = cv2.imread(str(REG_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)
    H, W = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    box = find_box(gray, ref["box"], SEARCH)

    cx0, cy0, cx1, cy1 = ref["canvas"]
    off = (cy0, cx0)
    ratio = paper_corrected(bgr[cy0:cy1, cx0:cx1])
    flat8 = np.round(ratio * 255).astype(np.uint8)
    d = 1.0 - ratio.min(axis=2)
    del ratio
    shape = d.shape

    geo = {s: line_coords(box[s], AXIS[s], shape, off) for s in SIDES}
    ext = {s: line_extent(box, AXIS[s], shape, off) for s in SIDES}
    inside = np.ones(shape, bool); outside = np.zeros(shape, bool)
    for s in SIDES:
        inw = geo[s][0] * INWARD[s]
        inside &= inw > geo[s][1]
        outside |= inw < -geo[s][1]

    core = float(np.percentile(d[inside & (d > 0.3)], 90)) if (inside & (d > 0.3)).any() else 1.0
    alpha = np.clip((d - LO) / (core - LO), 0, 1).astype(np.float32)
    del d
    ca, cb, chroma = colour_measures(flat8)
    pen, pen_chroma = pen_colour(ca, cb, inside & (alpha >= 0.9))
    blue = (chroma >= BLUE_CHROMA) & (cb < BLUE_B) if pen == "blue" else None
    del ca, cb, chroma
    info = {"layout": L, "ink_core": round(core, 3), "pen_colour": pen, "ink_chroma": pen_chroma}

    printed, pinfo = print_mask(gray, L, box, ref["canvas"])
    printed &= outside
    info.update(pinfo)
    alpha[printed & ~blue if blue is not None else printed] = 0

    keep = blue
    if sid in KEEP_BAND:
        hand = boxes_mask(KEEP_BAND[sid], shape)
        keep = hand if keep is None else keep | hand
    for s in SIDES:
        info[f"cross_{s}"] = erase_line(alpha, *geo[s], AXIS[s], ext[s], keep)
    info["line_kept_by_hand"] = sid in KEEP_BAND

    n, lab, st, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), connectivity=8)
    area = st[:, cv2.CC_STAT_AREA]
    idx = np.arange(n)
    peak = np.asarray(ndimage.maximum(alpha, lab, idx), np.float32)
    dust = idx[(area < SPECK_PX) & (idx > 0)]
    near = np.zeros(shape, bool)
    for s in SIDES:
        near |= (np.abs(geo[s][0]) <= geo[s][1] + TOUCH) & ext[s]
    near_lab = np.zeros(n, bool); near_lab[np.unique(lab[near])] = True
    faint = idx[near_lab & (peak < FAINT) & (idx > 0)]
    has_in = np.zeros(n, bool); has_in[np.unique(lab[inside])] = True
    has_out = np.zeros(n, bool); has_out[np.unique(lab[outside])] = True
    alone = has_out & ~has_in & (area >= SPECK_PX) & (idx > 0)
    bad = alone & (peak < FAINT)
    # Tamil: the scanner's colour fringe makes the edges of black print bluish, and blue pixels on the print are kept
    # (they could be handwriting). A blob outside the box, not connected to the writing in it, that lies mostly on
    # the printed text (+4 px) is that fringe: dropped like other leftovers (counted in out_dropped_px).
    on_print = cv2.dilate(printed.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    n_on = np.bincount(lab[on_print], minlength=n)
    fringe = alone & (n_on >= PRINT_FRINGE * area)
    info["print_fringe_blobs"] = int(fringe.sum())
    bad |= fringe
    # Tamil: the same fringe on the box lines (blue pixels on a line are kept on blue-pen pages). A blob lying
    # (almost) entirely on a line band (+4 px) is that fringe; a stroke crossing the line always continues off it.
    zone = np.zeros(shape, bool)
    for s in SIDES:
        zone |= (np.abs(geo[s][0]) <= geo[s][1] + 4) & ext[s]
    n_zone = np.bincount(lab[zone], minlength=n)
    on_line = (n_zone >= LINE_FRINGE * area) & (idx > 0)
    if blue is not None:
        solid = alpha >= 0.5
        n_solid = np.bincount(lab[solid], minlength=n)
        n_blue = np.bincount(lab[solid & blue], minlength=n)
        bad |= alone & (n_blue < 0.5 * np.maximum(n_solid, 1))
    keep_lab = np.zeros(n, bool)
    if sid in KEEP_BLOBS:
        keep_lab[np.unique(lab[boxes_mask(KEEP_BLOBS[sid], shape)])] = True
        keep_lab[0] = False
    info["blobs_kept_by_hand"] = int((keep_lab & (bad | np.isin(idx, faint) | np.isin(idx, dust))).sum())
    dust, faint, bad = dust[~keep_lab[dust]], faint[~keep_lab[faint]], bad & ~keep_lab
    on_line &= ~keep_lab
    info["line_fringe_blobs"], info["line_fringe_px"] = int(on_line.sum()), int(area[on_line].sum())
    drop = np.concatenate([dust, faint, idx[bad], idx[on_line]])
    info["out_dropped_px"] = int(area[idx[bad & ~np.isin(idx, faint)]].sum())
    alpha[np.isin(lab, drop)] = 0
    info["specks"], info["faint_by_line"], info["out_dropped_blobs"] = len(dust), len(faint), int(bad.sum())
    del lab

    for fx0, fy0, fx1, fy1 in PRIVACY.get(sid, []):
        alpha[max(0, int(fy0 * H) - cy0):max(0, int(fy1 * H) - cy0), max(0, int(fx0 * W) - cx0):max(0, int(fx1 * W) - cx0)] = 0
    info["privacy_mask"] = sid in PRIVACY

    ink = alpha > 0.5
    for s in SIDES:
        dist, hw = geo[s]
        inw = dist * INWARD[s]
        perp = [t for t in SIDES if AXIS[t] != AXIS[s]]
        along = ext[s] & (geo[perp[0]][0] * INWARD[perp[0]] > TOUCH + HALF) & (geo[perp[1]][0] * INWARD[perp[1]] > TOUCH + HALF)
        info[f"touch_{s}"] = int((ink & along & (inw > hw) & (inw <= hw + TOUCH)).sum())
        info[f"out_{s}"] = int((ink & (inw < -hw)).sum())
    edge = np.ones(shape, bool); edge[3:-3, 3:-3] = False
    info["edge_px"] = int((ink & edge).sum())
    near_print = cv2.dilate(printed.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    info["print_contact_px"] = int((ink & near_print).sum())
    for s in SIDES:
        mid = (ref["frame"][0] + ref["frame"][2]) // 2 if AXIS[s] == "h" else (ref["frame"][1] + ref["frame"][3]) // 2
        info[f"{s}_shift_px"] = round(float(box[s]["centre"][mid] - ref["box"][s]["centre"][mid]), 1)
        info[f"{s}_inliers"] = round(box[s]["inliers"], 2)
        info[f"{s}_strength"] = round(box[s]["strength"] / ref["box"][s]["strength"], 2)
        info[f"{s}_jump_px"] = box[s]["max_jump"]
    x0, y0, x1, y1 = ref["frame"]
    info["ink_%"] = round(100 * float(ink[y0 - cy0:y1 - cy0, x0 - cx0:x1 - cx0].mean()), 2)

    mask = (alpha * 255 + 0.5).astype(np.uint8)
    colour = np.where((mask > 0)[..., None], flat8, np.uint8(255))
    return mask, colour, info


# %% Extract all pages (skips pages already done; REDO = True, or `python 03_extract.py --redo`, after changing a setting)
REDO = "--redo" in sys.argv
log = pd.read_csv(LOG_CSV, index_col="id").to_dict("index") if LOG_CSV.exists() and not REDO else {}
manual = lambda sid: json.dumps([KEEP_BAND.get(sid, []), KEEP_BLOBS.get(sid, []), PRIVACY.get(sid, [])])
for sid in pages.index[pages.status == "ok"]:
    out_rgb, out_mask = RGB_DIR / f"{sid}.png", MASK_DIR / f"{sid}.png"
    if out_rgb.exists() and out_mask.exists() and log.get(sid, {}).get("manual") == manual(sid) and not REDO:
        continue
    try:
        mask, colour, info = extract(sid)
        cv2.imwrite(str(out_mask), mask, [cv2.IMWRITE_PNG_COMPRESSION, 3])
        cv2.imwrite(str(out_rgb), colour, [cv2.IMWRITE_PNG_COMPRESSION, 3])
        log[sid] = {**info, "manual": manual(sid), "status": "ok"}
    except Exception as e:
        log[sid] = {"layout": pages.loc[sid, "layout"], "status": f"error: {e}"}
    print(sid, log[sid]["status"])
ext = pd.DataFrame.from_dict(log, orient="index").rename_axis("id").sort_index()

# %% Flags (Sinhala 03 table)


def sides(row, prefix):
    return ", ".join(s for s in SIDES if row[f"{prefix}_{s}"] >= FLAG_PX)


ext["touches"] = ext.apply(sides, axis=1, prefix="touch")
ext["outside"] = ext.apply(sides, axis=1, prefix="out")
shift = ext[[f"{s}_shift_px" for s in SIDES]].abs().max(axis=1)
jump = ext[[f"{s}_jump_px" for s in SIDES]].max(axis=1)
strength = ext[[f"{s}_strength" for s in SIDES]].min(axis=1)
inliers = ext[[f"{s}_inliers" for s in SIDES]].min(axis=1)
p_shift = ext[[f"print_{p}_{a}" for p in ("top", "bottom") for a in ("dx", "dy")]].abs().max(axis=1)
p_score = ext[["print_top_score", "print_bottom_score"]].min(axis=1)
crosses = ext[[f"cross_{s}" for s in SIDES]].sum(axis=1)
rules = {
    "ink_touches_box":   ext.touches != "",
    "ink_outside_box":   ext.outside != "",
    "reaches_edge":      ext.edge_px >= EDGE_PX,
    "meets_print":       ext.print_contact_px >= FLAG_PX,
    "black_on_line":     (ext.pen_colour == "black") & (crosses > 0),
    "out_dropped":       ext.out_dropped_px >= FLAG_PX,
    "print_misaligned":  (p_shift >= PRINT_SHIFT) | (p_score < 0.3),
    "scan_slip":         jump > 4,
    "line_moved":        shift > 24,
    "line_weak":         (strength < 0.6) | (inliers < 0.6),
    "faint_ink":         ext.ink_core < 0.75,
    "privacy_mask":      ext.privacy_mask.astype(bool),
    "line_kept_by_hand": ext.line_kept_by_hand.fillna(False).astype(bool),
    "blob_kept_by_hand": ext.blobs_kept_by_hand.fillna(0) > 0,
    "error":             ext.status != "ok",
}
ext["qc_flags"] = pd.DataFrame(rules).apply(lambda r: ", ".join(k for k, v in r.items() if v), axis=1)
ext.to_csv(LOG_CSV)
print(pd.DataFrame(rules).sum().to_string(), "\n")
print("pen colour:", ext.pen_colour.value_counts().to_dict())
print(ext[["layout", "pen_colour", "ink_%", "touches", "outside", "edge_px", "print_contact_px", "out_dropped_px",
           "qc_flags"]].to_string())

# %% Review: contact sheet + scan vs extraction for every page (few pages: look at all of them)


def load_canvas(sid):
    cx0, cy0, cx1, cy1 = refs[pages.loc[sid, "layout"]]["canvas"]
    return cv2.imread(str(REG_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)[cy0:cy1, cx0:cx1]


ids = list(ext.index[ext.status == "ok"])
cols = 8
fig, axes = plt.subplots(int(np.ceil(len(ids) / cols)), cols, figsize=(cols * 2, 2.2 * np.ceil(len(ids) / cols)))
for a in np.ravel(axes):
    a.axis("off")
for a, sid in zip(np.ravel(axes), ids):
    a.imshow(cv2.cvtColor(cv2.imread(str(RGB_DIR / f"{sid}.png"), cv2.IMREAD_REDUCED_COLOR_8), cv2.COLOR_BGR2RGB))
    a.set_title(f"{sid} {ext.loc[sid, 'layout']}", fontsize=8, color="red" if ext.loc[sid, "qc_flags"] else "black")
fig.suptitle("Extracted handwriting (red = flagged)")
plt.tight_layout()
fig.savefig(REVIEW / "contact_sheet.png", dpi=100)
plt.close(fig)

for sid in ids:
    raw = cv2.resize(load_canvas(sid), None, fx=1 / 3, fy=1 / 3, interpolation=cv2.INTER_AREA)
    out = cv2.imread(str(RGB_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)
    out = cv2.resize(out, (raw.shape[1], raw.shape[0]), interpolation=cv2.INTER_AREA)
    sep = np.full((raw.shape[0], 20, 3), 128, np.uint8)
    cv2.imwrite(str(REVIEW / f"compare_{sid}.jpg"), np.hstack([raw, sep, out]), [cv2.IMWRITE_JPEG_QUALITY, 88])
print("review sheets in", REVIEW)
