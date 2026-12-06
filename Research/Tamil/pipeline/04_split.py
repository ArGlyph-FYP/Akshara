# %% [markdown]
# # 04 Paragraph segmentation and export (Tamil)
# Split every page into its **two paragraphs**, in the **original ink colour**, put each one in the **same fixed
# frame**, and save them as `TA-001-1.png` / `TA-001-2.png`: the names the Registry's "Upload images" dialog reads
# (writer, then paragraph 1 = upper, 2 = lower). The cut method is the Sinhala notebook 04 one, unchanged.
#
# **How the cut is found (Sinhala 04)**
# 1. Line slope: the shear that makes the row profile of the ink sharpest (-4 to +4 deg).
# 2. Candidates: every dip in that profile where paragraph 1 would hold `SHARE` +- `WINDOW` of the page's ink.
# 3. Cut path: the lowest-ink path from left to right within +-4 mm of the gap (follows wavy lines).
# 4. Gap height: blank space between the ink above and below the cut (25th percentile over the columns).
# 5. Short-line rule: if the two best gaps are about equally tall and the writing between them stops before 75% of
#    the writing width, that line is paragraph 1's last line -> take the lower cut. Otherwise the share closest to
#    `SHARE`.
# - Whole strokes go to one paragraph (the side with most of their ink): no letter is sliced.
# - Writing is not moved inside a paragraph, not resized, not deskewed, not recoloured. Its horizontal position
#   relative to the box is kept (box centre = frame centre); each paragraph starts 5 mm below the frame top.
#
# **Tamil differences**
# - `SHARE`: paragraph 1 is 4 printed lines, the last one short ("...நனைந்திருந்தன."), paragraph 2 is 5 lines, so
#   paragraph 1 holds about 40% of the text (Sinhala: 46%). Measured on the first 15 pages (5 Dec 2026): 0.34-0.42,
#   median 0.38, so `SHARE = 0.38`. Every cut was checked by reading the text: paragraph 1 ends "...நனைந்திருந்தன.",
#   paragraph 2 starts "நூலக அலுவலர்..." on all 15 (13 by the tallest gap, TA_006 and TA_012 by the short-line rule).
# - The frame is the Registry's fixed frame, **5100 x 2550 px at 600 dpi** (same as Sinhala display_v2), not
#   recalculated from the pages, so Tamil and Sinhala images are shown the same size. A paragraph that doesn't fit
#   stops the run (it is never resized).
# - Files are named by writer code, not by random sample id: the Registry stores them under the writer code and
#   anonymises what raters see. 600 dpi is stored in each PNG (the Registry's upload check reads it).
#
# **Input:** `03_handwriting/` (`masks/`, `colour/`, `frames.csv`, `extraction_log.csv`).
# **Output:** `data/03_processed/display_v2/paragraphs/TA-xxx-1.png`, `-2.png`, `manifest.csv`;
# `data/02_intermediate/04_paragraphs/` (`split_log.csv`, `far_marks.csv`, `cuts.npz`, review sheets);
# `configs/display_v2.json`.

# %%
import json

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import cv2

from common import (REG_DIR, HW_DIR, RGB_DIR, MASK_DIR, PARA_DIR, DISPLAY, FINAL_DIR, CONFIG, code_of,
                    save_final_png, mkdirs)

REVIEW = PARA_DIR / "review"
mkdirs(PARA_DIR, REVIEW, FINAL_DIR, CONFIG.parent)
CUT_LOG = PARA_DIR / "split_log.csv"
CUTS_NPZ = PARA_DIR / "cuts.npz"
FAR_CSV = PARA_DIR / "far_marks.csv"
MANIFEST = DISPLAY / "manifest.csv"

ext = pd.read_csv(HW_DIR / "extraction_log.csv", index_col="id")
frames = pd.read_csv(HW_DIR / "frames.csv", index_col="layout")
frames["bc"] = (frames.x0 + frames.x1) / 2 - frames.cx0                        # box centre, canvas column
pages = ext.index[ext.status == "ok"]
print(len(pages), "extracted pages |", ext.pen_colour.value_counts().to_dict())

# %% Settings
SMALL = 4
SHARE = 0.38       # Tamil: paragraph 1's usual share of the page's ink (Sinhala 0.46); measured 0.34-0.42, median 0.38
WINDOW = 0.12      # candidates where paragraph 1 would hold 26-50% of the ink
BAND = 25
TIE = 0.9
SHORT = 0.75
CUT_SHARE = 0.2
FAR = 480
STRAY = 0.02
EDGE = 10
DUST_PX = 60
BLUE_CHROMA, BLUE_B = 15, -5

FRAME_W, FRAME_H = 5100, 2550   # the Registry's fixed frame (lib/final-image.ts FINAL_FRAME)
PAD = 120                       # paragraph top 5 mm below the frame top

# Set by hand after checking the review sheets:
# SPLIT_CHOICE: "upper" / "lower" (which of the two best cuts) or "share:<x>" (the candidate closest to share x).
# STRAY_DECISION: per page and paragraph, "drop" (dust / smudge) or "keep" (writing) for a far mark.
SPLIT_CHOICE = {}
STRAY_DECISION = {}

# %% The cut (Sinhala 04)


def smooth(p, sigma=2):
    k = np.exp(-0.5 * (np.arange(-3 * sigma, 3 * sigma + 1) / sigma) ** 2)
    return np.convolve(p, k / k.sum(), mode="same")


def line_slope(ink):
    h, w = ink.shape
    ys, xs = np.nonzero(ink > 0.5)
    best = (-1.0, 0.0)
    for deg in np.arange(-4, 4.01, 0.25):
        s = np.tan(np.radians(deg))
        v = np.bincount(np.round(ys - s * (xs - w / 2)).astype(int) + h, minlength=3 * h).var()
        if v > best[0]:
            best = (v, s)
    return best[1]


def seam(ink, centre, band=BAND):
    h, w = ink.shape
    cost_map = cv2.GaussianBlur(ink, (0, 0), 3) + 0.002
    offs = np.arange(-band, band + 1)
    rows = np.clip(np.round(centre[None, :] + offs[:, None]).astype(int), 0, h - 1)
    acc = cost_map[rows, np.arange(w)[None, :]].copy()
    back = np.zeros(rows.shape, int)
    for x in range(1, w):
        prev = acc[:, x - 1]
        opts = np.stack([np.r_[np.inf, prev[:-1]] + 0.01, prev, np.r_[prev[1:], np.inf] + 0.01])
        k = np.argmin(opts, axis=0)
        acc[:, x] += opts[k, np.arange(len(offs))]
        back[:, x] = np.arange(len(offs)) + k - 1
    i, path = int(np.argmin(acc[:, -1])), np.zeros(w, int)
    for x in range(w - 1, -1, -1):
        path[x] = rows[i, x]
        i = back[i, x]
    return path


def share_above(ink, path):
    return float(ink[np.arange(ink.shape[0])[:, None] < path[None, :]].sum() / ink.sum())


def clearance(ink_bin, path):
    h, w = ink_bin.shape
    rows = np.arange(h)[:, None]
    above, below = ink_bin & (rows < path[None, :]), ink_bin & (rows > path[None, :])
    ok = above.any(0) & below.any(0)
    if ok.sum() < 0.2 * w:
        return 0.0
    gap = np.argmax(below, axis=0) - (h - 1 - np.argmax(above[::-1], axis=0))
    return float(np.percentile(gap[ok], 25))


def candidates(ink):
    h, w = ink.shape
    s = line_slope(ink)
    ys, xs = np.nonzero(ink > 0.05)
    prof = smooth(np.bincount(np.round(ys - s * (xs - w / 2)).astype(int) + h, weights=ink[ys, xs], minlength=3 * h))
    cum = np.cumsum(prof) / prof.sum()
    nz = np.flatnonzero(prof > prof.max() * 0.01)
    lo, hi = nz[0], nz[-1]
    peak = np.median(prof[lo:hi][prof[lo:hi] > np.percentile(prof[lo:hi], 70)])
    ink_bin = ink > 0.3
    out = []
    for i in range(lo + 1, hi - 1):
        if not (prof[i] <= prof[i - 1] and prof[i] < prof[i + 1] and prof[i] < 0.5 * peak):
            continue
        if abs(cum[i] - SHARE) > WINDOW:
            continue
        path = seam(ink, (i - h) + s * (np.arange(w) - w / 2))
        sh = share_above(ink, path)
        if any(abs(sh - c["share"]) < 0.008 for c in out):
            continue
        out.append({"share": sh, "clear": clearance(ink_bin, path), "path": path})
    out.sort(key=lambda c: -c["clear"])
    return s, out


def between_ratio(ink, upper, lower):
    h, w = ink.shape
    rows = np.arange(h)[:, None]
    xs = np.nonzero((ink > 0.3) & (rows > upper[None, :]) & (rows < lower[None, :]))[1]
    allx = np.nonzero(ink > 0.3)[1]
    if len(xs) == 0:
        return 0.0
    left, right = np.percentile(allx, 1), np.percentile(allx, 99)
    return float((np.percentile(xs, 97) - left) / (right - left))


def choose_cut(ink, override=None):
    s, cands = candidates(ink)
    info = {"line_slope_deg": round(float(np.degrees(np.arctan(s))), 2), "n_candidates": len(cands)}
    if not cands:
        return None, {**info, "decision": "none"}, []
    best = cands[0]
    info.update(gap_px=best["clear"] * SMALL, decision="tallest gap")
    if len(cands) > 1:
        sec = cands[1]
        info["second_gap_px"] = sec["clear"] * SMALL
        upper, lower = sorted([best, sec], key=lambda c: c["share"])
        if override and not override.startswith("share:"):
            best, info["decision"] = (upper if override == "upper" else lower), f"override: {override}"
        elif sec["clear"] >= TIE * best["clear"]:
            r = between_ratio(ink, upper["path"], lower["path"])
            info["between_ratio"] = round(r, 2)
            if r < SHORT:
                best, info["decision"] = lower, "tie: short line between -> paragraph 1"
            else:
                best = min([upper, lower], key=lambda c: abs(c["share"] - SHARE))
                info["decision"] = f"tie: full line between -> share closest to {SHARE}"
        info["tie"] = sec["clear"] >= TIE * cands[0]["clear"]
    if override and override.startswith("share:"):
        x = float(override.split(":", 1)[1])
        best, info["decision"] = min(cands, key=lambda c: abs(c["share"] - x)), f"override: {override}"
    info["share_cut"] = round(best["share"], 3)
    shown = cands[:2] + ([best] if all(c is not best for c in cands[:2]) else [])
    return best["path"], info, shown


def load_small(sid):
    return cv2.imread(str(MASK_DIR / f"{sid}.png"), cv2.IMREAD_REDUCED_GRAYSCALE_4).astype(np.float32) / 255


# %% Strokes to paragraphs, paragraph extent, far marks (Sinhala 04)


def assign_strokes(mask, path_small):
    H, W = mask.shape
    cut = np.repeat(path_small * SMALL + SMALL // 2, SMALL)[:W]
    cut = np.r_[cut, np.full(W - len(cut), cut[-1])] if len(cut) < W else cut
    n, lab = cv2.connectedComponents((mask > 0).astype(np.uint8), connectivity=8)
    above = np.arange(H)[:, None] < cut[None, :]
    wts = mask.astype(np.float32)
    tot = np.bincount(lab.ravel(), weights=wts.ravel(), minlength=n)
    up = np.bincount(lab[above], weights=wts[above], minlength=n)
    frac = np.divide(up, tot, out=np.zeros(n), where=tot > 0)
    side_of = np.where(frac >= 0.5, 1, 2).astype(np.uint8); side_of[0] = 0
    cut_through = (tot > 200 * 255) & (np.minimum(frac, 1 - frac) > CUT_SHARE); cut_through[0] = False
    return side_of[lab], int(cut_through.sum())


def blue_share(colour_px):
    if len(colour_px) == 0:
        return float("nan")
    lab = cv2.cvtColor(colour_px[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0].astype(np.int16)
    a, b = lab[:, 1] - 128, lab[:, 2] - 128
    return float(((np.hypot(a, b) >= BLUE_CHROMA) & (b < BLUE_B)).mean())


def paragraph_extent(sid, mask, colour, side, k, pen):
    para = side == k
    prof = ((mask >= 128) & para).sum(axis=1).astype(float)
    rows = np.flatnonzero(prof)
    groups = np.split(rows, np.flatnonzero(np.diff(rows) > FAR) + 1)
    ink = np.array([prof[g].sum() for g in groups])
    main = int(ink.argmax())
    keep, far = [groups[main]], []
    for i, (g, v) in enumerate(zip(groups, ink)):
        if i == main:
            continue
        if v >= STRAY * ink.sum():
            keep.append(g)
            continue
        r0, r1 = max(int(g.min()) - EDGE, 0), min(int(g.max()) + EDGE, len(prof) - 1)
        sel = para[r0:r1 + 1] & (mask[r0:r1 + 1] > 0)
        solid = sel & (mask[r0:r1 + 1] >= 128)
        cols = np.flatnonzero(sel.any(axis=0))
        bshare = blue_share(colour[r0:r1 + 1][solid]) if pen == "blue" else float("nan")
        auto = "dust" if solid.sum() < DUST_PX or (pen == "blue" and bshare < 0.5) else "check"
        by_hand = STRAY_DECISION.get(sid, {}).get(k)
        verdict = by_hand or ("drop" if auto == "dust" else "keep")
        far.append({"id": sid, "paragraph": k, "r0": r0, "r1": r1, "c0": int(cols.min()), "c1": int(cols.max()),
                    "solid_px": int(solid.sum()), "peak": round(float(mask[r0:r1 + 1][sel].max()) / 255, 2),
                    "blue_share": round(bshare, 2), "auto": auto, "verdict": verdict,
                    "decided_by": "hand" if by_hand else "rule"})
        if verdict == "keep":
            keep.append(g)
    keep = np.concatenate(keep)
    top, bottom = max(int(keep.min()) - EDGE, 0), min(int(keep.max()) + EDGE, len(prof) - 1)
    body = para[top:bottom + 1] & (mask[top:bottom + 1] > 0)
    for f in far:
        if f["verdict"] == "drop" and f["r1"] >= top and f["r0"] <= bottom:
            body[max(f["r0"] - top, 0):f["r1"] - top + 1] = False
    cols = np.flatnonzero(body.any(axis=0))
    return {"top": top, "bottom": bottom, "left": int(cols.min()), "right": int(cols.max())}, far


# %% Cut every page
log, cuts, fars = {}, {}, []
for sid in pages:
    try:
        path, info, _ = choose_cut(load_small(sid), SPLIT_CHOICE.get(sid))
        if path is None:
            raise ValueError("no line gap near the expected share: set SPLIT_CHOICE by hand")
        mask = cv2.imread(str(MASK_DIR / f"{sid}.png"), cv2.IMREAD_GRAYSCALE)
        colour = cv2.imread(str(RGB_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)
        side, n_cut = assign_strokes(mask, path)
        w = mask.astype(np.float32)
        row = {**info, "layout": ext.loc[sid, "layout"], "pen_colour": ext.loc[sid, "pen_colour"],
               "override": SPLIT_CHOICE.get(sid, ""), "stray_decision": json.dumps(STRAY_DECISION.get(sid, {})),
               "strokes_cut": n_cut, "share_p1": round(float(w[side == 1].sum() / w[side > 0].sum()), 3)}
        for k in (1, 2):
            e, far = paragraph_extent(sid, mask, colour, side, k, ext.loc[sid, "pen_colour"])
            row.update({f"p{k}_{n}": v for n, v in e.items()})
            row[f"p{k}_far_kept"] = sum(f["verdict"] == "keep" for f in far)
            row[f"p{k}_far_dropped_px"] = sum(f["solid_px"] for f in far if f["verdict"] == "drop")
            fars += far
        log[sid] = {**row, "status": "ok"}
        cuts[sid] = path
    except Exception as e:
        log[sid] = {"layout": ext.loc[sid, "layout"], "status": f"error: {e}"}
split = pd.DataFrame.from_dict(log, orient="index").rename_axis("id").sort_index()
np.savez_compressed(CUTS_NPZ, **cuts)
far = pd.DataFrame(fars, columns=["id", "paragraph", "r0", "r1", "c0", "c1", "solid_px", "peak", "blue_share",
                                  "auto", "verdict", "decided_by"]).sort_values(["id", "paragraph", "r0"])
far.to_csv(FAR_CSV, index=False)

# %% Flags
ok = split.status == "ok"
for k in (1, 2):
    split[f"p{k}_height_px"] = split[f"p{k}_bottom"] - split[f"p{k}_top"] + 1
rules = {
    "split_tie":         split.decision.fillna("").str.startswith("tie"),
    "split_override":    split.override.fillna("") != "",
    "share_unusual":     (split.share_p1 - SHARE).abs() > 0.06,
    "strokes_cut":       split.strokes_cut.fillna(0) > 0,
    "far_marks_check":   split.index.isin(far[(far.verdict == "keep") & (far.decided_by == "rule")].id),
    "far_marks_dropped": (split.p1_far_dropped_px.fillna(0) + split.p2_far_dropped_px.fillna(0)) > 0,
    "error":             ~ok,
}
split["qc_flags"] = pd.DataFrame(rules, index=split.index).apply(lambda r: ", ".join(k for k, v in r.items() if v), axis=1)
split.to_csv(CUT_LOG)
print(pd.DataFrame(rules, index=split.index).sum().to_string(), "\n")
print(split[["layout", "decision", "share_p1", "gap_px", "p1_height_px", "p2_height_px", "strokes_cut", "qc_flags"]].to_string())
print(f"\nparagraph 1 share: median {split.share_p1.median():.3f}, range {split.share_p1.min():.3f}-{split.share_p1.max():.3f}")
print("far marks:", len(far), "|", far.groupby(["auto", "verdict"]).size().to_dict() if len(far) else {})

# %% Review: every page with its cut (paragraph 1 grey, paragraph 2 blue, cut red) and the two best candidates


def page_thumb(sid, scale=8):
    mask = cv2.imread(str(MASK_DIR / f"{sid}.png"), cv2.IMREAD_GRAYSCALE)
    side, _ = assign_strokes(mask, cuts[sid])
    a = cv2.resize(mask, None, fx=1 / scale, fy=1 / scale, interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    s = cv2.resize(side, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_NEAREST)
    img = np.full(a.shape + (3,), 255, np.float32)
    for k, col in [(1, (60, 60, 60)), (2, (0, 90, 200))]:
        for ch in range(3):
            img[..., ch][s == k] = 255 - a[s == k] * (255 - col[ch])
    xs = np.arange(0, len(cuts[sid]), 2)
    cv2.polylines(img, [np.stack([xs * SMALL / scale, cuts[sid][xs] * SMALL / scale], 1).astype(np.int32)], False, (220, 0, 0), 1)
    return img.astype(np.uint8)


ids = list(split.index[ok])
cols = 8
fig, axes = plt.subplots(int(np.ceil(len(ids) / cols)), cols, figsize=(cols * 2.2, 2.4 * np.ceil(len(ids) / cols)))
for a in np.ravel(axes):
    a.axis("off")
for a, sid in zip(np.ravel(axes), ids):
    a.imshow(page_thumb(sid))
    a.set_title(sid, fontsize=8, color="red" if split.loc[sid, "qc_flags"] else "black")
fig.suptitle("Paragraph split: grey = paragraph 1, blue = paragraph 2, red = cut (red title = flagged)")
plt.tight_layout()
fig.savefig(REVIEW / "split_contact_sheet.png", dpi=90)
plt.close(fig)


def show_cuts(sid, cands, chosen, ax):
    m = cv2.imread(str(MASK_DIR / f"{sid}.png"), cv2.IMREAD_REDUCED_GRAYSCALE_4).astype(np.float32)
    img = cv2.cvtColor(np.round(255 - m * (215 / 255)).astype(np.uint8), cv2.COLOR_GRAY2RGB)
    lines = list(zip(sorted(cands[:2], key=lambda c: c["share"]), [(0, 90, 255), (0, 160, 0)])) + [(c, (200, 0, 200)) for c in cands[2:]]
    for c, col in lines:
        thick = 5 if np.array_equal(c["path"], chosen) else 2
        cv2.polylines(img, [np.stack([np.arange(len(c["path"])), c["path"]], 1).astype(np.int32)], False, col, thick)
    ax.imshow(img); ax.axis("off")


for s0 in range(0, len(ids), 6):                  # few pages: every cut gets a zoom (blue = upper, green = lower, thick = chosen)
    chunk = ids[s0:s0 + 6]
    fig, axes = plt.subplots(3, 2, figsize=(16, 9))
    for a in axes.ravel():
        a.axis("off")
    for a, sid in zip(axes.ravel(), chunk):
        small = load_small(sid)
        path, info, top2 = choose_cut(small, SPLIT_CHOICE.get(sid))
        show_cuts(sid, top2, path, a)
        lo = int(min(c["path"].min() for c in top2)) - 60
        hi = int(max(c["path"].max() for c in top2)) + 60
        a.set_ylim(min(hi, small.shape[0]), max(lo, 0))
        a.set_title(f"{sid}: {info['decision']} (share {info['share_cut']})", fontsize=9)
    fig.suptitle("The thick cut must run between paragraph 1's last line and paragraph 2's first line")
    plt.tight_layout()
    fig.savefig(REVIEW / f"cuts_{chunk[0]}_{chunk[-1]}.png", dpi=80)
    plt.close(fig)

# %% Fixed frame and the final images
bc = split.layout.map(frames.bc)
reach = pd.concat([bc - split.p1_left, split.p1_right - bc, bc - split.p2_left, split.p2_right - bc], axis=1)[ok]
heights = split.loc[ok, ["p1_height_px", "p2_height_px"]]
need_w = 2 * float(np.ceil(reach.max().max())) + 2 * PAD
need_h = float(heights.max().max()) + 2 * PAD
print(f"frame {FRAME_W} x {FRAME_H} px | widest reach from the box centre {reach.max().max():.0f} px "
      f"({reach.max(axis=1).idxmax()}): needs {need_w:.0f} px | tallest paragraph {heights.max().max()} px "
      f"({heights.stack().idxmax()}): needs {need_h:.0f} px")

display = {
    "version": "display_v2",
    "colour": "original ink colour: registered scan divided by the local paper colour (paper -> white); no tone, contrast or colour change",
    "background": "white wherever step 03's soft mask is 0 (paper, box lines, printed text, dust)",
    "extraction": "Tamil 03_extract (Sinhala 03 v2 method): box lines and print removed, writing outside the box kept "
                  "(canvas: 260 px left/right, 300 px below, up to 14 px under the passage above)",
    "frame_px": [FRAME_W, FRAME_H],
    "placement": f"box centre at the frame centre; paragraph top {PAD} px below the frame top; no resizing",
    "unchanged": "stroke shape, width, colour, slant, size, line spacing, crossings-out, position relative to the box",
    "names": "TA-xxx-1.png (paragraph 1, upper) and TA-xxx-2.png (paragraph 2, lower); 600 dpi stored",
}
CONFIG.write_text(json.dumps(display, indent=2, ensure_ascii=False), encoding="utf-8")

dropped = far[far.verdict == "drop"]
written, problems = [], []
for sid in ids:
    mask = cv2.imread(str(MASK_DIR / f"{sid}.png"), cv2.IMREAD_GRAYSCALE)
    colour = cv2.imread(str(RGB_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)
    side, _ = assign_strokes(mask, cuts[sid])
    xoff = FRAME_W // 2 - int(round(frames.loc[split.loc[sid, "layout"], "bc"]))
    for k in (1, 2):
        top, bottom = split.loc[sid, f"p{k}_top"], split.loc[sid, f"p{k}_bottom"]
        para = colour[top:bottom + 1].copy()
        blank = (side[top:bottom + 1] != k) & (mask[top:bottom + 1] > 0)
        for f in dropped[(dropped.id == sid) & (dropped.paragraph == k)].itertuples():
            r0, r1 = max(f.r0 - top, 0), min(f.r1 - top, len(para) - 1)
            if r0 <= r1:
                blank[r0:r1 + 1] |= side[top + r0:top + r1 + 1] == k
        para[blank] = 255
        c0, c1 = max(0, -xoff), min(para.shape[1], FRAME_W - xoff)
        lost = int((para[:, :c0] != 255).any(axis=2).sum() + (para[:, c1:] != 255).any(axis=2).sum())
        if lost or PAD + len(para) > FRAME_H:
            problems.append(f"{sid} p{k}: {lost} ink px outside the frame width, height {len(para)} px")
            continue
        canvas = np.full((FRAME_H, FRAME_W, 3), 255, np.uint8)
        canvas[PAD:PAD + len(para), xoff + c0:xoff + c1] = para[:, c0:c1]
        name = f"{code_of(sid)}-{k}.png"
        save_final_png(FINAL_DIR / name, canvas)
        written.append({"file": name, "code": code_of(sid), "paragraph": k, "layout": split.loc[sid, "layout"]})
assert not problems, "paragraphs that don't fit the fixed frame (never resized): " + "; ".join(problems)
pd.DataFrame(written).to_csv(MANIFEST, index=False)
print(len(written), "paragraph images in", FINAL_DIR)

# %% Final check: one size, 600 dpi, two images per page, and a sheet of all of them as raters will see them
from PIL import Image  # noqa: E402

sizes, dpis = set(), set()
for w in written:
    with Image.open(FINAL_DIR / w["file"]) as im:
        sizes.add(im.size)
        dpis.add(tuple(round(v) for v in im.info.get("dpi", (0, 0))))
print("sizes:", sizes, "| dpi:", dpis, "| pages with 2 images:",
      int((pd.DataFrame(written).groupby("code").size() == 2).sum()), "of", len(ids))

thumbs = [(w["file"], cv2.imread(str(FINAL_DIR / w["file"]), cv2.IMREAD_REDUCED_COLOR_8)) for w in written]
cols = 4
fig, axes = plt.subplots(int(np.ceil(len(thumbs) / cols)), cols, figsize=(cols * 4.2, 2.3 * np.ceil(len(thumbs) / cols)))
for a in np.ravel(axes):
    a.axis("off")
for a, (name, im) in zip(np.ravel(axes), thumbs):
    a.imshow(cv2.cvtColor(im, cv2.COLOR_BGR2RGB))
    a.add_patch(plt.Rectangle((0, 0), im.shape[1] - 1, im.shape[0] - 1, fill=False, ec="#bbb", lw=0.6))
    a.set_title(name, fontsize=8)
plt.tight_layout()
fig.savefig(REVIEW / "final_images.png", dpi=90)
plt.close(fig)
print("review sheets in", REVIEW)
