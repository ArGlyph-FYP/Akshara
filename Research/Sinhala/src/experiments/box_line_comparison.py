"""Isolated, deletion-only experiments for the Sinhala form borders.

Run from any directory. Inputs are read-only; outputs must be inside
data/02_intermediate/experiments/. No notebook is executed and no dataset image
is replaced. The notebook's line detector and baseline eraser are loaded as AST
function definitions, never by running its top-level cells.
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import html
import json
import time
from pathlib import Path

import cv2
import numpy as np
import pandas as pd
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage


ROOT = Path(__file__).resolve().parents[2]
INTER = ROOT / "data/02_intermediate"
DEFAULT_OUT = INTER / "experiments/box_lines_2026-12-06"
SIDES = ("top", "bottom", "left", "right")
METHODS = ("current", "profile", "directional", "erase_band")
LABELS = {
    "current": "Current output",
    "profile": "Profile + colour",
    "directional": "Profile + strict bridges",
    "erase_band": "Erase band (stress control)",
}
CONFIG = {
    "strip_radius_px": 72,
    "profile_normal_radius_px": 28,
    "profile_darkness_margin": 0.14,
    "profile_max_line_q95": 0.78,
    "profile_edge_radius_px": 1.5,
    "bridge_reach_px": 22,
    "bridge_angle_tolerance_deg": 32,
    "bridge_prediction_tolerance_px": 6,
    "bridge_soft_edge_px": 1.5,
    "baseline_foreground_alpha": 0.30,
    "seed": 20261206,
}


def fingerprint(path: Path) -> dict:
    stat = path.stat()
    return {"path": str(path.relative_to(ROOT)), "bytes": stat.st_size,
            "mtime_ns": stat.st_mtime_ns}


def write_json(path: Path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


def load_baseline():
    notebook = ROOT / "notebooks/01_preprocessing/03_handwriting_extraction.ipynb"
    nb = json.loads(notebook.read_text(encoding="utf-8"))
    namespace = {"np": np, "cv2": cv2, "ndimage": ndimage, "Path": Path,
                 "REG_DIR": INTER / "02_registered"}
    selected = []
    for cell in nb["cells"]:
        if cell["cell_type"] != "code":
            continue
        tree = ast.parse("".join(cell["source"]))
        for node in tree.body:
            if isinstance(node, ast.FunctionDef):
                selected.append(node)
            elif isinstance(node, ast.Assign):
                try:
                    value = ast.literal_eval(node.value)
                except (ValueError, TypeError):
                    continue
                for target in node.targets:
                    if isinstance(target, ast.Name) and target.id.isupper():
                        namespace[target.id] = value
    exec(compile(ast.Module(body=selected, type_ignores=[]), str(notebook), "exec"), namespace)
    return namespace, hashlib.sha256(notebook.read_bytes()).hexdigest()


def reference_geometry(api, pages, frames):
    """Reproduce only the reference calculation; assert against saved frames."""
    refs = {}
    for layout, grp in pages.groupby("layout"):
        sid = grp.ref.iloc[0]
        gray = api["load_gray"](sid)
        height, width = gray.shape
        top = grp.box_top.median() * height
        bottom = api["box_bottom_frac"](api["load_gray"](sid, 4)) * height
        cols = (255 - gray[int(top) + 100:int(bottom) - 100]).mean(axis=0)
        left = int(width * .02) + int(np.argmax(cols[int(width * .02):int(width * .15)]))
        right = int(width * .85) + int(np.argmax(cols[int(width * .85):int(width * .98)]))
        box = api["find_box"](gray, dict(top=top, bottom=bottom, left=left, right=right), 30)
        at = lambda s, c: box[s]["a"] + box[s]["b"] * c
        frame = tuple(int(round(v)) for v in (
            (at("left", top) + at("left", bottom)) / 2, at("top", width / 2),
            (at("right", top) + at("right", bottom)) / 2, at("bottom", width / 2)))
        assert frame == tuple(frames.loc[layout, ["x0", "y0", "x1", "y1"]].astype(int)), (layout, frame)
        refs[layout] = box
    return refs


def choose_benchmark(ext):
    crossing = ext[[f"cross_{s}" for s in SIDES]].sum(axis=1) > 0
    black = ext.pen_colour == "black"
    hard = ext[crossing | black].copy()
    hard["reason"] = ["crossing" if crossing.loc[sid] else "additional black pen" for sid in hard.index]
    controls = []
    for _, grp in ext[~ext.index.isin(hard.index)].groupby("layout"):
        pick = grp.loc[grp.qc_flags == ""].head(2).copy()
        pick["reason"] = "clean control"
        controls.append(pick)
    return pd.concat([hard, *controls]).sort_index()


def colour_model(colour, mask, frame, pen):
    """Learn a blue direction from unambiguous ink inside this page's box."""
    if pen != "blue":
        return None
    x0, y0, x1, y1 = frame
    rgb = colour[y0 + 80:y1 - 80:3, x0 + 80:x1 - 80:3]
    ink = mask[y0 + 80:y1 - 80:3, x0 + 80:x1 - 80:3] > 180
    lab = cv2.cvtColor(rgb, cv2.COLOR_BGR2LAB)[..., 1:].astype(np.float32) - 128
    chroma = np.linalg.norm(lab, axis=2)
    good = ink & (chroma >= 15) & (lab[..., 1] < -5)
    if good.sum() < 20:
        return {"direction": np.array([0., -1.]), "threshold": 8.}
    sample = lab[good]
    median = np.median(sample, axis=0)
    unit = median / max(float(np.linalg.norm(median)), 1.)
    threshold = float(np.clip(np.percentile(sample @ unit, 10) * .25, 6, 14))
    return {"direction": unit, "threshold": threshold}


def colour_support(flat_bgr, model):
    if model is None:
        return np.zeros(flat_bgr.shape[:2], bool)
    ab = cv2.cvtColor(flat_bgr, cv2.COLOR_BGR2LAB)[..., 1:].astype(np.float32) - 128
    length = np.linalg.norm(ab, axis=2)
    proj = ab @ model["direction"]
    adaptive = (proj >= model["threshold"]) & (proj >= .60 * np.maximum(length, 1))
    original_rule = (length >= 15) & (ab[..., 1] < -5)
    return adaptive | original_rule


def take_strip(array, side, box, canvas, radius):
    """Nearest-pixel analysis coordinates; outputs are never resampled images."""
    cx0, cy0, cx1, cy1 = canvas
    horizontal = side in ("top", "bottom")
    if horizontal:
        lo = max(cx0, int(box["left"]["centre"][cy0:cy1].min()) - 14)
        hi = min(cx1, int(box["right"]["centre"][cy0:cy1].max()) + 15)
    else:
        lo = max(cy0, int(box["top"]["centre"][cx0:cx1].min()) - 14)
        hi = min(cy1, int(box["bottom"]["centre"][cx0:cx1].max()) + 15)
    along = np.arange(lo, hi)
    centre = box[side]["centre"][along]
    normal = np.arange(-radius, radius + 1)[:, None]
    if horizontal:
        rows = np.rint(centre)[None, :].astype(int) + normal - cy0
        cols = np.broadcast_to(along[None, :] - cx0, rows.shape)
    else:
        cols = np.rint(centre)[None, :].astype(int) + normal - cx0
        rows = np.broadcast_to(along[None, :] - cy0, cols.shape)
    valid = (rows >= 0) & (rows < cy1 - cy0) & (cols >= 0) & (cols < cx1 - cx0)
    rr = np.clip(rows, 0, cy1 - cy0 - 1)
    cc = np.clip(cols, 0, cx1 - cx0 - 1)
    result = array[rr, cc].copy()
    result[~valid] = 255 if array.ndim == 3 else 0
    # Fractional line centres matter when reproducing the exact original band.
    dist = normal + (np.rint(centre) - centre)[None, :]
    half = box[side]["half"][along][None, :]
    return result, dist, half, rows, cols, valid, lo


def line_profile(flat, alpha, dist, half):
    """A per-page border template estimated from mostly unobstructed slices.

    This is a local statistical profile, not subtraction of the blank PDF and
    not recovery of hidden ink. Sparse handwriting cannot dominate its quantiles.
    """
    darkness = 1. - flat.min(axis=2).astype(np.float32) / 255.
    core_band = np.abs(dist) <= half
    vicinity = (np.abs(dist) > half + 3) & (np.abs(dist) < half + 24)
    busy = (alpha * vicinity).sum(axis=0) > 4
    usable = ~busy
    if usable.sum() < 100:
        usable[:] = True
    profile = np.quantile(darkness[:, usable], .70, axis=1)
    # Estimate the robust high tail of actual toner/dither from clean slices.
    sample = darkness[core_band & usable[None, :]]
    q95 = float(np.quantile(sample, .95)) if sample.size else 1.
    active = (profile > .08) & (np.abs(dist[:, 0]) <= CONFIG["profile_normal_radius_px"])
    radius = int(max(abs(np.flatnonzero(active) - len(profile) // 2), default=0))
    return darkness, q95, radius, profile


def strict_bridges(alpha, dist, half):
    """Match near-border pieces only when extrapolated directions agree.

    The corridor is a keep/delete decision on existing pixels. It paints no ink.
    Tangential/one-sided strokes can be missed: this candidate is a comparison,
    never an automatic replacement for the conservative current output.
    """
    h, w = alpha.shape
    ink = alpha > .30
    pieces = []
    for sign in (-1, 1):
        vv = dist * sign
        near = ink & (vv > half + 1) & (vv <= half + 7)
        n, labels, stats, _ = cv2.connectedComponentsWithStats(near.astype(np.uint8), connectivity=8)
        context = ink & (vv > half + 1) & (vv <= half + CONFIG["bridge_reach_px"])
        _, context_labels = cv2.connectedComponents(context.astype(np.uint8), connectivity=8)
        found = []
        for label in range(1, n):
            x, y, ww, hh, area = stats[label]
            if area < 12 or ww > 52:
                continue
            rr, cc = np.nonzero(labels == label)
            ids = np.unique(context_labels[rr, cc]); ids = ids[ids > 0]
            rlo, rhi = max(0, y - 28), min(h, y + hh + 28)
            clo, chi = max(0, x - 22), min(w, x + ww + 22)
            selected = np.isin(context_labels[rlo:rhi, clo:chi], ids) & context[rlo:rhi, clo:chi]
            ys, xs = np.nonzero(selected); ys += rlo; xs += clo
            v = dist[ys, xs]
            if len(v) < 18 or np.ptp(v) < 5:
                continue
            slope, intercept = np.polyfit(v, xs, 1)
            residual = xs - (intercept + slope * v)
            # One robust refit reduces contamination by a second loop branch.
            keep = np.abs(residual - np.median(residual)) <= max(3, np.quantile(np.abs(residual), .75))
            if keep.sum() >= 18 and np.ptp(v[keep]) >= 5:
                slope, intercept = np.polyfit(v[keep], xs[keep], 1)
                residual = xs[keep] - (intercept + slope * v[keep])
            width = float(np.clip(np.quantile(np.abs(residual), .85) + .75, 1.5, 16))
            if abs(slope) <= 2.5:
                found.append((float(intercept), float(slope), width))
        pieces.append(found)
    corridor = np.zeros((h, w), bool)
    aa, bb = pieces
    if not aa or not bb:
        return corridor, 0
    costs = np.full((len(aa), len(bb)), np.inf)
    for i, (a, sa, wa) in enumerate(aa):
        for j, (b, sb, wb) in enumerate(bb):
            angle = abs(np.degrees(np.arctan(sa) - np.arctan(sb)))
            if (angle <= CONFIG["bridge_angle_tolerance_deg"] and
                    abs(a - b) <= max(CONFIG["bridge_prediction_tolerance_px"], wa + wb) and
                    max(wa, wb) / min(wa, wb) <= 3):
                costs[i, j] = abs(a - b) + angle / 8
    pairs = 0
    uu = np.arange(w)[None, :]
    for i, j in enumerate(costs.argmin(axis=1)):
        if not np.isfinite(costs[i, j]) or costs[:, j].argmin() != i:
            continue
        a, sa, wa = aa[i]; b, sb, wb = bb[j]
        slope = (sa + sb) / 2
        centre = (a + b) / 2 + slope * dist
        width = min(wa, wb) + CONFIG["bridge_soft_edge_px"]
        corridor |= np.abs(uu - centre) <= width
        pairs += 1
    return corridor & (np.abs(dist) <= half), pairs


def candidate_masks(alpha, flat, dist, half, model, baseline_alpha=None):
    """All candidates refine the SAME existing baseline, by deletion only."""
    current = alpha if baseline_alpha is None else baseline_alpha
    band = np.abs(dist) <= half
    blue = colour_support(flat, model)
    darkness, line_q95, measured_radius, profile = line_profile(flat, alpha, dist, half)
    # Contrast can distinguish black pen from a lighter grey border, but not
    # black pen from solid black toner. Preserve the baseline when ambiguous.
    threshold = min(.98, line_q95 + CONFIG["profile_darkness_margin"])
    distinctive = ((darkness >= threshold) | blue) & (current > 0)
    distance = ndimage.distance_transform_edt(~distinctive)
    supported = distinctive | (distance <= CONFIG["profile_edge_radius_px"])
    can_separate = line_q95 < CONFIG["profile_max_line_q95"]
    profile_keep = np.ones(alpha.shape, bool)
    if can_separate:
        profile_keep[band] = (supported | blue)[band]
    bridges, pairs = strict_bridges(alpha, dist, half)
    directional_keep = profile_keep.copy()
    # Even on an opaque frame, test stricter crossing geometry. Coloured pixels
    # are always protected. Tangential neutral overlaps remain a known risk.
    directional_keep[band] = ((supported if can_separate else False) | blue | bridges)[band]
    masks = {
        "current": current.copy(),
        "profile": np.where(profile_keep, current, 0).astype(np.float32),
        "directional": np.where(directional_keep, current, 0).astype(np.float32),
        "erase_band": np.where(band, 0, current).astype(np.float32),
    }
    for method, result in masks.items():
        assert np.all(result <= current + 1e-6), method
        assert np.array_equal(result[~band], current[~band]), method
    for method in ("profile", "directional"):
        assert np.array_equal(masks[method][blue], current[blue]), method
    return masks, {"line_q95": line_q95, "measured_profile_radius_px": measured_radius,
                   "contrast_separable": bool(can_separate), "matched_stroke_pairs": pairs,
                   "blue_support_px": int((blue & band & (current > 0)).sum())}


def font(size):
    for path in ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def panel(path, title, images, labels, zoom=2):
    """All crop panels use an identical pixel scale, with no aspect distortion."""
    images = [cv2.cvtColor(im, cv2.COLOR_BGR2RGB) for im in images]
    h, w = images[0].shape[:2]
    scale = min(zoom, 330 / w, 410 / h)
    tw, th = max(1, round(w * scale)), max(1, round(h * scale))
    canvas = Image.new("RGB", ((tw + 12) * len(images), th + 68), "#edf1f4")
    draw = ImageDraw.Draw(canvas)
    draw.text((8, 4), title, fill="#142b3a", font=font(15))
    for col, (im, label) in enumerate(zip(images, labels)):
        draw.text((col * (tw + 12) + 6, 32), label, fill="#142b3a", font=font(12))
        resized = Image.fromarray(im).resize((tw, th), Image.Resampling.NEAREST)
        canvas.paste(resized, (col * (tw + 12) + 6, 58))
    canvas.save(path)


def crop_regions(mask, dist, half):
    """Every current retained border contact; include near-contact strokes too."""
    near = (mask > .3) & (np.abs(dist) < half + 18)
    active = near.sum(axis=0) >= 2
    active = ndimage.binary_dilation(active, iterations=12)
    labels, count = ndimage.label(active)
    regions = []
    for label in range(1, count + 1):
        xs = np.flatnonzero(labels == label)
        if xs.size:
            # Long tangential strokes get overlapping windows rather than
            # shrinking the lettering to fit a thumbnail.
            lo, hi = max(0, xs[0] - 50), min(mask.shape[1], xs[-1] + 51)
            for start in range(lo, hi, 230):
                regions.append((start, min(start + 300, hi)))
    return regions


def real_benchmark(api, refs, frames, ext, benchmark, out, input_files):
    metrics, cards, templates = [], [], {}
    strips_dir = out / "real/crops"; strips_dir.mkdir(parents=True, exist_ok=True)
    changes_dir = out / "real/deletion_maps"; changes_dir.mkdir(parents=True, exist_ok=True)
    before = {sid: fingerprint(INTER / "03_handwriting/colour" / f"{sid}.png") for sid in benchmark.index}
    for number, (sid, row) in enumerate(benchmark.iterrows(), 1):
        started = time.monotonic()
        paths = [INTER / "02_registered" / f"{sid}.png",
                 INTER / "03_handwriting/colour" / f"{sid}.png",
                 INTER / "03_handwriting/masks" / f"{sid}.png"]
        input_files.extend(paths)
        raw = cv2.imread(str(paths[0]))
        colour = cv2.imread(str(paths[1]))
        mask = cv2.imread(str(paths[2]), cv2.IMREAD_GRAYSCALE)
        frame_row = frames.loc[row.layout]
        canvas = tuple(frame_row[["cx0", "cy0", "cx1", "cy1"]].astype(int))
        cx0, cy0, cx1, cy1 = canvas
        frame = tuple((frame_row[["x0", "y0", "x1", "y1"]].astype(int).values - np.array([cx0, cy0, cx0, cy0])).tolist())
        gray = cv2.cvtColor(raw, cv2.COLOR_BGR2GRAY)
        box = api["find_box"](gray, refs[row.layout], api["SEARCH"])
        raw = raw[cy0:cy1, cx0:cx1].copy()
        paper = api["background"](raw)
        model = colour_model(colour, mask, frame, row.pen_colour)
        deletion = {method: np.zeros(mask.shape, np.uint8) for method in METHODS[1:]}
        page_cards = []
        for side in SIDES:
            radius = CONFIG["strip_radius_px"]
            original, dist, half, rr, cc, valid, lo = take_strip(raw, side, box, canvas, radius)
            bg, *_ = take_strip(paper, side, box, canvas, radius)
            flat = np.round(np.minimum(original.astype(np.float32) / np.maximum(bg, 1), 1) * 255).astype(np.uint8)
            existing, *_ = take_strip(colour, side, box, canvas, radius)
            current8, *_ = take_strip(mask, side, box, canvas, radius)
            alpha = current8.astype(np.float32) / 255
            results, info = candidate_masks(alpha, flat, dist, half, model)
            band = (np.abs(dist) <= half) & valid
            if row.layout not in templates and side == "left":
                # Keep real scanned dither/toner in the synthetic line patches.
                busy = ((alpha > .3) & (np.abs(dist) > half + 3)).sum(axis=0)
                candidates = [x for x in range(60, alpha.shape[1] - 444, 80)
                              if busy[x:x + 384].sum() == 0]
                if candidates:
                    pos = candidates[len(candidates) // 2]
                    template = flat[radius - 20:radius + 21, pos:pos + 384].copy()
                    # Outside the known line, use white; never import handwriting.
                    dd = dist[radius - 20:radius + 21, pos:pos + 384]
                    hh = half[:, pos:pos + 384]
                    template[np.abs(dd) > hh] = 255
                    templates[row.layout] = template
            for method in METHODS:
                deleted = (alpha > 0) & (results[method] == 0) & band
                if method != "current":
                    deletion[method][rr[deleted], cc[deleted]] = 255
                metrics.append({"id": sid, "layout": row.layout, "pen_colour": row.pen_colour,
                                "side": side, "method": method, "reason": row.reason,
                                "current_band_pixels": int(((alpha > .3) & band).sum()),
                                "retained_band_pixels": int(((results[method] > .3) & band).sum()),
                                "deleted_display_pixels": int(deleted.sum()),
                                "deleted_alpha_mass": float(alpha[deleted].sum()),
                                # This is a proxy, not ground-truth handwriting loss.
                                "deleted_blue_pixels": int((deleted & colour_support(flat, model)).sum()),
                                **info})
            for idx, (a, b) in enumerate(crop_regions(alpha, dist, half), 1):
                ims = [original[:, a:b], existing[:, a:b]]
                for method in ("profile", "directional"):
                    candidate = existing[:, a:b].copy()
                    candidate[(alpha[:, a:b] > 0) & (results[method][:, a:b] == 0)] = 255
                    ims.append(candidate)
                delta = existing[:, a:b].copy()
                removed = (alpha[:, a:b] > 0) & (results["profile"][:, a:b] == 0)
                delta[removed] = (20, 20, 235)  # BGR red = deleted by profile
                ims.append(delta)
                if side in ("left", "right"):
                    ims = [im.transpose(1, 0, 2).copy() for im in ims]
                name = f"{sid}_{side}_{idx:02d}.png"
                panel(strips_dir / name, f"{sid} | {row.layout} | {row.pen_colour} | {side}", ims,
                      ["Registered scan", "Current", "Profile + colour", "Strict bridges", "Red: profile deletes"])
                card = {"id": sid, "side": side, "pen": row.pen_colour, "layout": row.layout,
                        "path": f"real/crops/{name}", "profile_deleted": int(removed.sum()),
                        "directional_deleted": int(((alpha[:, a:b] > 0) & (results["directional"][:, a:b] == 0)).sum())}
                cards.append(card); page_cards.append(card)
        for method, deleted in deletion.items():
            cv2.imwrite(str(changes_dir / f"{sid}_{method}.png"), deleted)
            if method != "erase_band":
                target_dir = out / "real" / method
                target_dir.mkdir(parents=True, exist_ok=True)
                candidate = colour.copy()
                candidate[deleted > 0] = 255
                assert np.array_equal(candidate[deleted == 0], colour[deleted == 0])
                cv2.imwrite(str(target_dir / f"{sid}.png"), candidate,
                            [cv2.IMWRITE_PNG_COMPRESSION, 3])
        assert before[sid] == fingerprint(paths[1]), sid
        print(f"REAL {number}/{len(benchmark)} {sid}: {len(page_cards)} contact crops, {time.monotonic()-started:.1f}s", flush=True)
        del raw, gray, colour, mask, paper
    return pd.DataFrame(metrics), cards, templates


def clean_tiles(colour, mask, frame):
    x0, y0, x1, y1 = frame
    tiles = []
    for y in range(y0 + 180, y1 - 384 - 120, 220):
        for x in range(x0 + 150, x1 - 384 - 100, 300):
            ink = mask[y:y + 384, x:x + 384] > 76
            share = ink.mean()
            if .035 < share < .23:
                # Require a useful amount of pen near the middle of the crop.
                centre = ink[100:284, 80:304].sum()
                tiles.append((int(centre), x, y))
    tiles.sort(reverse=True)
    selected = []
    for _, x, y in tiles:
        if not selected or all(abs(x - a) + abs(y - b) > 500 for a, b in selected):
            selected.append((x, y))
        if len(selected) == 2:
            break
    return [(colour[y:y + 384, x:x + 384].copy(), (x, y)) for x, y in selected]


def synthetic_benchmark(api, frames, ext, benchmark, templates, out, input_files):
    """Paired targets from intact interior crops; held-out by writer.

    The synthetic baseline is the notebook's erase_line primitive followed by
    these candidate refinements. It is not the full extraction/QC pipeline.
    Scanned border profiles and opaque/multiply compositions test different
    overlap conditions. Fully opaque hidden colour cannot be recovered by a
    deletion-only method; colour reconstruction is deliberately not attempted.
    """
    rng = np.random.default_rng(CONFIG["seed"])
    selected = []
    pool = ext[~ext.index.isin(benchmark.index)]
    for (layout, pen), group in pool.groupby(["layout", "pen_colour"]):
        ids = group.index.to_numpy().copy(); rng.shuffle(ids)
        selected.extend(ids[:6])
    # All black writers are in the real benchmark. Reuse their untouched
    # INTERIOR crops for synthetic tests; no real contact labels are used.
    black_ids = ext.index[ext.pen_colour == "black"].to_numpy().copy()
    rng.shuffle(black_ids); selected.extend(black_ids[:8])
    selected = list(dict.fromkeys(selected))
    split_map = {}
    for pen in ("blue", "black"):
        ids = sorted(sid for sid in selected if ext.loc[sid, "pen_colour"] == pen)
        for j, sid in enumerate(ids):
            split_map[sid] = "development" if j % 2 == 0 else "held_out"
    rows, cards = [], []
    directory = out / "synthetic/crops"; directory.mkdir(parents=True, exist_ok=True)
    target_directory = out / "synthetic/targets"; target_directory.mkdir(parents=True, exist_ok=True)
    for wi, sid in enumerate(selected, 1):
        row = ext.loc[sid]; fr = frames.loc[row.layout]
        paths = [INTER / "03_handwriting/colour" / f"{sid}.png", INTER / "03_handwriting/masks" / f"{sid}.png"]
        input_files.extend(paths)
        colour = cv2.imread(str(paths[0])); mask = cv2.imread(str(paths[1]), 0)
        offsets = np.array([fr.cx0, fr.cy0, fr.cx0, fr.cy0], int)
        frame = tuple((fr[["x0", "y0", "x1", "y1"]].astype(int).values - offsets).tolist())
        model = colour_model(colour, mask, frame, row.pen_colour)
        for tile_number, (target, origin) in enumerate(clean_tiles(colour, mask, frame), 1):
            target_name = f"{sid}_{tile_number}.png"
            cv2.imwrite(str(target_directory / target_name), target)
            for orientation in ("horizontal", "vertical"):
                clean = target if orientation == "horizontal" else target.transpose(1, 0, 2).copy()
                gt_dark = 1. - clean.min(axis=2).astype(np.float32) / 255
                gt_alpha = np.clip((gt_dark - api["LO"]) / (float(row.ink_core) - api["LO"]), 0, 1)
                projection = (gt_alpha > .3).sum(axis=1)
                yline = 90 + int(np.argmax(projection[90:294]))
                for template_layout, template in sorted(templates.items()):
                    for blend in ("multiply", "opaque"):
                        line = np.full(clean.shape, 255, np.uint8)
                        line[yline - 20:yline + 21] = template
                        if blend == "multiply":
                            dirty = np.round(clean.astype(np.float32) * line / 255).astype(np.uint8)
                        else:
                            # This min-composite includes opaque dark-toner
                            # saturation, where hidden stroke colour is unknown.
                            dirty = np.minimum(clean, line)
                        dist = np.broadcast_to((np.arange(384) - yline)[:, None], (384, 384)).astype(float)
                        half = np.full((1, 384), 9.)
                        dirty_dark = 1. - dirty.min(axis=2).astype(np.float32) / 255
                        alpha = np.clip((dirty_dark - api["LO"]) / (float(row.ink_core) - api["LO"]), 0, 1)
                        baseline = alpha.copy()
                        lab = cv2.cvtColor(dirty, cv2.COLOR_BGR2LAB)[..., 1:].astype(float) - 128
                        blue = ((np.linalg.norm(lab, axis=2) >= 15) & (lab[..., 1] < -5)) if row.pen_colour == "blue" else None
                        api["erase_line"](baseline, dist, np.broadcast_to(half, dist.shape), "h", np.ones((384, 384), bool), blue)
                        results, info = candidate_masks(alpha, dirty, dist, half, model, baseline)
                        gt = gt_alpha > .30
                        line_only = (line.min(axis=2) < 220) & (gt_alpha == 0)
                        overlap = gt & (line.min(axis=2) < 220)
                        band = np.abs(dist) <= half
                        cid = f"{sid}_{tile_number}_{orientation}_{template_layout}_{blend}"
                        for method, result in results.items():
                            visible = result > 0
                            lost = gt & ~visible
                            rows.append({"case": cid, "writer": sid, "split": split_map[sid],
                                         "pen_colour": row.pen_colour, "source_layout": row.layout,
                                         "template_layout": template_layout, "orientation": orientation,
                                         "blend": blend, "method": method,
                                         "target_ink_pixels": int(gt.sum()),
                                         "target_ink_in_band": int((gt & band).sum()),
                                         "lost_handwriting_pixels": int(lost.sum()),
                                         "lost_handwriting_in_band": int((lost & band).sum()),
                                         "line_only_pixels": int(line_only.sum()),
                                         "remaining_line_pixels": int((line_only & visible).sum()),
                                         "overlap_target_pixels": int(overlap.sum()),
                                         "lost_overlap_pixels": int((overlap & ~visible).sum()),
                                         "newly_lost_vs_current": int((gt & (baseline > 0) & ~visible).sum()),
                                         **info})
                        # Save a representative fixed subset; metrics include
                        # every case, independent of which pictures are shown.
                        if tile_number == 1 and template_layout in ("A", "C") and blend == "opaque":
                            ims = [clean, dirty]
                            for method in ("current", "profile", "directional"):
                                image = dirty.copy(); image[results[method] == 0] = 255
                                ims.append(image)
                            if orientation == "vertical":
                                ims = [im.transpose(1, 0, 2).copy() for im in ims]
                            name = f"{cid}.png"
                            panel(directory / name, f"{sid} | {split_map[sid]} | {row.pen_colour} | {orientation} | border {template_layout}",
                                  ims, ["Known target", "Added scanned line", "Current eraser", "Profile + colour", "Strict bridges"], zoom=1)
                            cards.append({"id": sid, "pen": row.pen_colour, "path": f"synthetic/crops/{name}",
                                          "split": split_map[sid], "case": cid})
        print(f"SYNTHETIC {wi}/{len(selected)} {sid}: {len(rows)//len(METHODS)} cases so far", flush=True)
    return pd.DataFrame(rows), cards, split_map


def metric_summary(real, synth):
    summary = {"real": {}, "synthetic": {}}
    for method, group in real.groupby("method"):
        summary["real"][method] = {
            "deleted_display_pixels": int(group.deleted_display_pixels.sum()),
            "retained_band_pixels": int(group.retained_band_pixels.sum()),
            "deleted_blue_pixels": int(group.deleted_blue_pixels.sum()),
            "changed_pages": int(group.loc[group.deleted_display_pixels > 0, "id"].nunique()),
        }
    for (split, method), group in synth.groupby(["split", "method"]):
        total_ink = int(group.target_ink_in_band.sum())
        line = int(group.line_only_pixels.sum())
        summary["synthetic"].setdefault(split, {})[method] = {
            "cases": len(group), "writers": group.writer.nunique(),
            "line_residue_pct": 100 * float(group.remaining_line_pixels.sum()) / max(line, 1),
            "handwriting_loss_in_band_pct": 100 * float(group.lost_handwriting_in_band.sum()) / max(total_ink, 1),
            "additional_handwriting_loss_in_band_pct": 100 * float(group.newly_lost_vs_current.sum()) / max(total_ink, 1),
            "newly_lost_vs_current": int(group.newly_lost_vs_current.sum()),
            "line_only_pixels": line, "target_ink_in_band": total_ink,
        }
    held = synth[synth.split == "held_out"]
    current = held[held.method == "current"].remaining_line_pixels.sum()
    for method in METHODS:
        group = held[held.method == method]
        remaining = group.remaining_line_pixels.sum()
        summary["synthetic"]["held_out"][method]["residue_reduction_vs_current_pct"] = 100 * float(current - remaining) / max(int(current), 1)
    return summary


def make_report(out, summary, benchmark, real_cards, synthetic_cards, provenance):
    rows = []
    for method in METHODS:
        values = summary["synthetic"].get("held_out", {}).get(method, {})
        real = summary["real"][method]
        rows.append(f"<tr><td>{LABELS[method]}</td><td>{values.get('line_residue_pct',0):.2f}%</td>"
                    f"<td>{values.get('handwriting_loss_in_band_pct',0):.2f}%</td>"
                    f"<td>{values.get('additional_handwriting_loss_in_band_pct',0):.3f}%</td>"
                    f"<td>{real['deleted_display_pixels']:,}</td><td>{real['changed_pages']}</td></tr>")
    real_cards = sorted(real_cards, key=lambda c: (c["id"] not in {"SIN_133", "SIN_009", "SIN_014", "SIN_025", "SIN_120", "SIN_007"},
                                                  -c["profile_deleted"], c["id"], c["side"]))
    def cards(items, synthetic=False):
        result = []
        for c in items:
            extra = c.get("split", "") if synthetic else f"{c['side']} | profile deletes {c['profile_deleted']} pixels"
            result.append(f'<figure class="card" data-id="{c["id"]}" data-pen="{c["pen"]}"><figcaption>'
                          f'{c["id"]} | {c["pen"]} | {html.escape(extra)}</figcaption>'
                          f'<a href="{c["path"]}"><img loading="lazy" src="{c["path"]}" alt="Comparison for {c["id"]}"></a></figure>')
        return "\n".join(result)
    text = f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Akshara: box-line removal experiment</title><style>
body{{font:16px/1.55 system-ui,sans-serif;color:#173043;background:#f3f6f8;margin:0}}main{{max-width:1600px;margin:auto;padding:30px}}
h1{{font-size:30px;margin-bottom:8px}}h2{{margin-top:34px}}p{{max-width:1050px}}.note{{background:#fff5dc;border-left:5px solid #bf8500;padding:15px}}
table{{border-collapse:collapse;background:white;width:100%}}th,td{{text-align:left;padding:12px;border-bottom:1px solid #d9e1e7}}th{{background:#dfeaf1}}
.card{{margin:20px 0;padding:12px;background:white;border:1px solid #dce3e9;border-radius:8px}}figcaption{{margin-bottom:8px;font-weight:600}}img{{max-width:100%;height:auto}}
button,input{{font:inherit;padding:8px 12px;margin:4px}}.toolbar{{position:sticky;top:0;background:#f3f6f8;padding:8px;z-index:1;border-bottom:1px solid #d9e1e7}}
small{{color:#456}}code{{background:#e3eaf0;padding:2px 4px}}details{{background:white;padding:16px;margin:16px 0}}a{{color:#075b91}}
</style><main><h1>Box-line removal: isolated comparison</h1>
<p>34 real pages, all current detected crossings and all black-pen writers, with six clean controls. Existing extraction and paragraph files were read only.</p>
<div class="note"><strong>Experimental outputs; not accepted rating images.</strong> Real-page deletion counts are not handwriting-loss measurements. At an original overlap we do not know the hidden clean handwriting. Synthetic pairs supply known targets, but only approximate real printing and scanning.</div>
<p><strong>Finding:</strong> the profile method cleans some lighter border fragments (notably SIN_133) and largely abstains on opaque borders. It causes a small, nonzero amount of additional handwriting loss in the synthetic tests. Strict bridges create visible gaps and are rejected as a replacement. No candidate has passed final dataset QC.</p>
<h2>Held-out synthetic results</h2><p>Lower is better in both percentage columns. Percentages are pooled pixel counts in or around the added line, not an average dominated by blank page area. Synthetic baseline: the current notebook's line-erasure function, without manual overrides or downstream cleanup.</p>
<table><thead><tr><th>Method</th><th>Line-only pixels remaining</th><th>Handwriting lost inside band</th><th>Additional loss vs current</th><th>Real display pixels deleted</th><th>Real pages changed</th></tr></thead><tbody>{''.join(rows)}</tbody></table>
<p>Handwriting-loss percentages refer only to known target ink inside the narrow synthetic line bands, not all handwriting on a page. The baseline's loss here does not estimate loss in the production dataset, which also uses manual overrides and other processing.</p>
<h2>Methods and limits</h2><ul>
<li><strong>Current:</strong> actual saved extraction on real pages; existing eraser on synthetic pairs.</li>
<li><strong>Profile + colour:</strong> estimates toner/dither darkness from unobstructed slices. Removes baseline pixels consistent with a lighter border and lacking nearby darker/chromatic ink. Abstains when the border is too dark. Keeps existing per-page blue support.</li>
<li><strong>Profile + strict bridges:</strong> also demands paired stroke pieces with compatible directions, extrapolated positions and widths. Can lose curves or strokes following the frame.</li>
<li><strong>Erase band:</strong> intentionally aggressive stress control. Removes genuine handwriting too.</li>
</ul><p>Every candidate only deletes existing pixels within the current detected border band. Remaining pixels keep their original RGB values; no handwriting is painted, recoloured, resized or thickened. New methods have no page-specific manual exceptions.</p>
<p>The local border profile is estimated from scans. It is not direct blank-PDF subtraction; matching blank scans for all three layouts are not available in this experiment. No CNN or restoration model was trained.</p>
<h2>Real contact crops</h2><p>Same scale in every column. Click a comparison for its full image. Red pixels in the final column are deleted by the profile method, not confirmed print.</p>
<div class="toolbar"><label>Find page <input id="find" placeholder="SIN_133" aria-label="Find page"></label><button data-pen="all">All pens</button><button data-pen="blue">Blue</button><button data-pen="black">Black</button><span id="count"></span></div>
<section id="real">{cards(real_cards)}</section>
<h2>Synthetic pairs</h2><p>Targets are unboxed interior handwriting crops. Added lines are real scanned border strips from layouts A/B/C, tested horizontally and vertically with multiplicative and opaque/minimum composites. Writers are split into development and held-out groups; no parameters are fitted to the held-out group. These results assess the eraser/refinement stage, not complete registration or paragraph segmentation.</p>
<details><summary>Show {len(synthetic_cards)} representative synthetic comparisons</summary>{cards(synthetic_cards, True)}</details>
<h2>Reproduction and data</h2><p><code>python Research/Sinhala/src/experiments/box_line_comparison.py</code></p>
<p><a href="metrics_real.json">Per-page/side measurements</a> | <a href="metrics_synthetic.json">All synthetic measurements</a> | <a href="summary.json">Summary</a> | <a href="provenance.json">Configuration and provenance</a></p>
<details><summary>Benchmark pages</summary><pre>{html.escape(benchmark[['layout','pen_colour','reason']].to_string())}</pre></details>
<small>Generated locally. Handwriting examples and participant mappings remain in ignored data/. Timing and input-integrity checks are in provenance.json.</small>
</main><script>
let pen='all';const field=document.getElementById('find');function apply(){{let count=0;document.querySelectorAll('#real .card').forEach(c=>{{const ok=c.dataset.id.toLowerCase().includes(field.value.trim().toLowerCase())&&(pen==='all'||c.dataset.pen===pen);c.hidden=!ok;if(ok)count++;}});document.getElementById('count').textContent=count+' contact crops';}}field.addEventListener('input',apply);document.querySelectorAll('button[data-pen]').forEach(b=>b.addEventListener('click',()=>{{pen=b.dataset.pen;apply();}}));apply();
</script></html>"""
    (out / "index.html").write_text(text, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--real-only", action="store_true")
    parser.add_argument("--limit-real", type=int, help="Smoke test only: first N benchmark pages")
    args = parser.parse_args()
    out = args.out.resolve()
    allowed = (INTER / "experiments").resolve()
    if not out.is_relative_to(allowed) or out == allowed:
        raise SystemExit(f"Output must be a child of {allowed}")
    out.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    source_bytes = Path(__file__).read_bytes()
    (out / "evaluated_source.py").write_bytes(source_bytes)
    api, notebook_hash = load_baseline()
    insp_path = INTER / "01_inspection/inspection.csv"
    reg_path = INTER / "02_registered/registration_log.csv"
    ext_path = INTER / "03_handwriting/extraction_log.csv"
    frames_path = INTER / "03_handwriting/frames.csv"
    inp = [insp_path, reg_path, ext_path, frames_path]
    protected = [fingerprint(p) for p in inp]
    # Capture every production extraction / paragraph file before the experiment.
    protected_paths = [*sorted((INTER / "03_handwriting/colour").glob("*.png")),
                       *sorted((INTER / "03_handwriting/masks").glob("*.png")),
                       *sorted((ROOT / "data/03_processed/display_v2/paragraphs").glob("*.png"))]
    protected_before = [fingerprint(p) for p in protected_paths]
    ext = pd.read_csv(ext_path, index_col="id").fillna("")
    pages = pd.read_csv(insp_path, index_col="id").join(pd.read_csv(reg_path, index_col="id")[["ref", "status"]])
    frames = pd.read_csv(frames_path, index_col="layout")
    refs = reference_geometry(api, pages, frames)
    benchmark = choose_benchmark(ext)
    if args.limit_real:
        benchmark = benchmark.head(args.limit_real)
    write_json(out / "benchmark.json", benchmark.reset_index()[["id", "layout", "pen_colour", "reason"]].to_dict("records"))
    real, real_cards, templates = real_benchmark(api, refs, frames, ext, benchmark, out, inp)
    write_json(out / "metrics_real.json", real.to_dict("records"))
    write_json(out / "review_cards_real.json", real_cards)
    for layout, template in templates.items():
        cv2.imwrite(str(out / f"scanned_border_{layout}.png"), template)
    if args.real_only:
        print("Real-only run complete:", out, flush=True)
        return
    assert set(templates) == {"A", "B", "C"}, f"Missing templates: {set(templates)}"
    synth, synthetic_cards, split_map = synthetic_benchmark(api, frames, ext, benchmark, templates, out, inp)
    write_json(out / "metrics_synthetic.json", synth.to_dict("records"))
    write_json(out / "review_cards_synthetic.json", synthetic_cards)
    summary = metric_summary(real, synth)
    write_json(out / "summary.json", summary)
    assert protected_before == [fingerprint(p) for p in protected_paths], "Production images changed"
    assert protected == [fingerprint(p) for p in [insp_path, reg_path, ext_path, frames_path]], "Production logs changed"
    provenance = {"config": CONFIG, "source_script_sha256": hashlib.sha256(source_bytes).hexdigest(),
                  "evaluated_source_snapshot": "evaluated_source.py",
                  "source_notebook_sha256": notebook_hash, "benchmark_pages": len(benchmark),
                  "real_contact_crops": len(real_cards), "synthetic_cases": int(len(synth) / len(METHODS)),
                  "synthetic_writer_split": split_map, "input_files": [fingerprint(p) for p in sorted(set(inp))],
                  "production_image_integrity": {"files_checked": len(protected_paths), "unchanged_size_and_mtime": True},
                  "production_log_integrity": "unchanged size and mtime", "elapsed_seconds": round(time.monotonic() - start, 2),
                  "ground_truth_limits": "Real overlaps have no known clean target. Synthetic targets are interior crops of current extraction. Synthetic baseline is erase_line, not the full pipeline."}
    write_json(out / "provenance.json", provenance)
    make_report(out, summary, benchmark, real_cards, synthetic_cards, provenance)
    print(json.dumps(summary, indent=2), flush=True)
    print("REPORT", out / "index.html", flush=True)


if __name__ == "__main__":
    main()
