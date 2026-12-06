# %% [markdown]
# # 02 Page registration (Tamil)
# Line every scan up with a reference page of **its own layout** (A, B or C from step 01), so the same pixel means the
# same place on the printed form for every page of a layout (the Sinhala notebook 02 method).
# - **Rotation + shift**, plus the tiny size correction the fit finds (scanner differences, at most 0.5%).
# - **Never** align a page to another layout's reference: B is printed ~14% smaller than A, so that would resize the
#   handwriting.
# - Matching uses only the **printed part above the writing box** (header + passage); the handwriting is never used
#   and never changed: one transform for the whole page.
#
# **Tamil differences:** pages come in three pixel sizes (4960x7014, 4962x7013, 5100x7020); every registered page
# gets its reference's size. The handwritten form number ("SI - 001") is on the third header line at the right, so
# that corner is left out of the matching.
#
# **Input:** `01_raw/`, `inspection.csv`. **Output:** `02_registered/TA_xxx.png` + `registration_log.csv`,
# overlays in `02_registered/review/` (reference red, page cyan: grey/black where they match).

# %%
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import cv2
from PIL import Image

from common import RAW_DIR, INSP_DIR, REG_DIR, SMALL, load_gray, rotate, mkdirs

REVIEW = REG_DIR / "review"
mkdirs(REG_DIR, REVIEW)
LOG_CSV = REG_DIR / "registration_log.csv"
insp = pd.read_csv(INSP_DIR / "inspection.csv", index_col="id")
CODE_CORNER = (0.62, 0.16)   # x from, y to (page fractions): the handwritten form number

# %% One reference page per layout: the straightest one, its remaining tilt measured in 0.02 deg steps and removed
REF_OVERRIDE = {}            # e.g. {"A": "TA_007"} to choose a reference by hand


def fine_skew(gray, box_top, angles=np.arange(-0.5, 0.501, 0.02)):
    h, w = gray.shape
    region = gray[int(h * 0.10):int(h * (box_top - 0.01)), int(w * 0.05):int(w * 0.95)]
    scores = [(rotate(region, a) < 128).sum(axis=1).var() for a in angles]
    return float(angles[int(np.argmax(scores))])


def printed_mask(gray, box_top):
    h, w = gray.shape
    m = np.zeros_like(gray)
    m[:int(h * (box_top - 0.01)), :] = 255
    m[:int(h * CODE_CORNER[1]), int(w * CODE_CORNER[0]):] = 0
    return m


orb = cv2.ORB_create(5000)
matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
pages = insp[insp.layout != "unknown"]
refs = {}
for L, grp in pages.groupby("layout"):
    sid = REF_OVERRIDE.get(L) or grp.skew_deg.abs().idxmin()
    box_top = float(insp.loc[sid, "box_top"])
    g = load_gray(RAW_DIR, sid, SMALL)
    tilt = fine_skew(g, box_top)
    gray = rotate(g, tilt)
    with Image.open(RAW_DIR / f"{sid}.png") as im:
        size = (im.width, im.height)                 # every registered page of this layout gets this size
    refs[L] = {"id": sid, "box_top": box_top, "tilt": tilt, "gray": gray, "size": size,
               "feats": orb.detectAndCompute(gray, printed_mask(gray, box_top))}
    print(f"layout {L}: {len(grp)} pages | reference {sid} ({size[0]}x{size[1]}) | box top {box_top:.3f} | "
          f"own tilt corrected {tilt:+.2f} deg")

# %% Transform for one page: ORB keypoints in the printed part, RANSAC, rotation + scale + shift


def find_transform(sid):
    L = insp.loc[sid, "layout"]
    k1, d1 = refs[L]["feats"]
    g = load_gray(RAW_DIR, sid, SMALL)
    k2, d2 = orb.detectAndCompute(g, printed_mask(g, insp.loc[sid, "box_top"]))
    matches = matcher.match(d2, d1)
    src = np.float32([k2[m.queryIdx].pt for m in matches])
    dst = np.float32([k1[m.trainIdx].pt for m in matches])
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=3)
    inl = inl.ravel().astype(bool)
    scale = float(np.hypot(M[0, 0], M[1, 0]))
    pred = src[inl] @ M[:, :2].T + M[:, 2]
    resid = float(np.median(np.linalg.norm(pred - dst[inl], axis=1))) * SMALL
    M_full = M.copy()
    M_full[:, 2] *= SMALL
    return M_full, {"layout": L, "ref": refs[L]["id"], "inliers": int(inl.sum()), "matches": len(matches),
                    "scale_fit": round(scale, 4), "angle_deg": round(float(np.degrees(np.arctan2(M[1, 0], M[0, 0]))), 3),
                    "dx_px": round(float(M_full[0, 2]), 1), "dy_px": round(float(M_full[1, 2]), 1),
                    "resid_px": round(resid, 2)}


def warp_full(sid, M):
    img = cv2.imread(str(RAW_DIR / f"{sid}.png"), cv2.IMREAD_COLOR)
    return cv2.warpAffine(img, M, refs[insp.loc[sid, "layout"]]["size"], flags=cv2.INTER_CUBIC,
                          borderValue=(255, 255, 255))


# %% Register all pages (skips pages already done against the same reference; REDO = True redoes all)
REDO = False
log = pd.read_csv(LOG_CSV, index_col="id").to_dict("index") if LOG_CSV.exists() and not REDO else {}
for sid in pages.index:
    out = REG_DIR / f"{sid}.png"
    if out.exists() and log.get(sid, {}).get("ref") == refs[insp.loc[sid, "layout"]]["id"] and not REDO:
        continue
    try:
        M, info = find_transform(sid)
        cv2.imwrite(str(out), warp_full(sid, M), [cv2.IMWRITE_PNG_COMPRESSION, 3])
        log[sid] = {**info, "status": "ok"}
    except Exception as e:  # one page failing doesn't stop the run
        log[sid] = {"layout": insp.loc[sid, "layout"], "status": f"error: {e}"}
reg = pd.DataFrame.from_dict(log, orient="index").rename_axis("id").sort_index()

# %% Independent check: are the box's top and bottom lines where the reference has them? (not used for matching)
#    24 px = 1 mm; ~2 px is the floor of this check.


def box_bottom_frac(small):
    h, w = small.shape
    dark = (small[:, int(w * 0.15):int(w * 0.85)] < 200).mean(axis=1)
    lo, hi = int(h * 0.80), int(h * 0.97)
    return (lo + int(np.argmax(dark[lo:hi]))) / h


def strip_dy(ref_small, page_small, y_frac, half=0.012):
    h, w = ref_small.shape
    y0, y1 = int(h * (y_frac - half)), int(h * (y_frac + half))
    a = (255 - ref_small[y0:y1, int(w * 0.02):int(w * 0.98)]).astype(np.float32)
    b = (255 - page_small[y0:y1, int(w * 0.02):int(w * 0.98)]).astype(np.float32)
    win = cv2.createHanningWindow((a.shape[1], a.shape[0]), cv2.CV_32F)
    (_, dy), _ = cv2.phaseCorrelate(a, b, win)
    return round(float(dy) * SMALL, 1)


for L, r in refs.items():
    r["reg"] = load_gray(REG_DIR, r["id"], SMALL)
    r["box_bottom"] = box_bottom_frac(r["reg"])
    print(f"layout {L}: writing box {r['box_top']:.3f} to {r['box_bottom']:.3f} of page height")
for sid in reg.index[reg.status == "ok"]:
    r, g = refs[reg.loc[sid, "layout"]], load_gray(REG_DIR, sid, SMALL)
    reg.loc[sid, "top_dy_px"] = strip_dy(r["reg"], g, r["box_top"])
    reg.loc[sid, "bottom_dy_px"] = strip_dy(r["reg"], g, r["box_bottom"])
reg["box_err_px"] = reg[["top_dy_px", "bottom_dy_px"]].abs().max(axis=1)

rules = {
    "scale_off":   (reg.scale_fit - 1).abs() > 0.005,     # wrong layout or bad match
    "few_inliers": reg.inliers < 300,
    "resid_high":  reg.resid_px > 6,
    "box_off":     reg.box_err_px > 24,
    "error":       reg.status != "ok",
}
reg["qc_flags"] = pd.DataFrame(rules).apply(lambda r: ", ".join(k for k, v in r.items() if v), axis=1)
reg.to_csv(LOG_CSV)
print(reg[["layout", "ref", "inliers", "scale_fit", "angle_deg", "resid_px", "top_dy_px", "bottom_dy_px", "qc_flags"]].to_string())

# %% Overlays at the header and the box corners
for sid in reg.index[reg.status == "ok"]:
    r = refs[reg.loc[sid, "layout"]]
    page = load_gray(REG_DIR, sid, SMALL)
    rgb = np.dstack([r["reg"], page, page])
    h, w = page.shape
    boxes = [(0.03, 0.08, 0.55, 0.20), (0.0, r["box_top"] - 0.03, 0.25, r["box_top"] + 0.05),
             (0.75, r["box_bottom"] - 0.05, 1.0, r["box_bottom"] + 0.03)]
    fig, ax = plt.subplots(1, 3, figsize=(16, 4))
    for a, (x0, y0, x1, y1) in zip(ax, boxes):
        a.imshow(rgb[int(h * y0):int(h * y1), int(w * x0):int(w * x1)])
        a.axis("off")
    ax[0].set_title(f"{sid} (layout {reg.loc[sid, 'layout']}): printed header")
    ax[1].set_title("box top-left"); ax[2].set_title("box bottom-right")
    plt.tight_layout()
    fig.savefig(REVIEW / f"overlay_{sid}.png", dpi=70)
    plt.close(fig)
print("overlays in", REVIEW)
