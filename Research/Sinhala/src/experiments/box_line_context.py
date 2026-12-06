"""Second isolated border experiment: run lengths and learned pixel context.

Uses only locally available data and scikit-learn. The model selects ORIGINAL
scan pixels; it never generates, repaints, recolours or resizes handwriting.
Production data and the first experiment are read-only. Train/validation/test
writers are disjoint. Thresholds are selected using validation writers only.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import importlib.util
import json
import time
from pathlib import Path

import cv2
import joblib
import numpy as np
import pandas as pd
from scipy import ndimage
from sklearn.ensemble import ExtraTreesClassifier


ROOT = Path(__file__).resolve().parents[2]
INTER = ROOT / "data/02_intermediate"
PRIOR = INTER / "experiments/box_lines_2026-12-06"
DEFAULT_OUT = INTER / "experiments/box_lines_context_2026-12-06"
CONFIG = {"seed": 20261207, "radius": 64, "train_samples_per_case": 400,
          "trees": 80, "max_depth": 22, "min_leaf": 3, "feature_version": 1,
          "guard_damage_limit_pct": .15, "balanced_damage_limit_pct": .50,
          "guard_thresholds": [.02, .05, .10, .20, .30, .40],
          "balanced_thresholds": [.10, .20, .30, .40, .50, .60, .70]}
METHODS = ("current", "profile", "run_length", "context_guard", "context_balanced")
LABELS = {"current": "Current", "profile": "Earlier profile", "run_length": "Run length",
          "context_guard": "Learned, guarded", "context_balanced": "Learned, balanced"}
spec = importlib.util.spec_from_file_location("box_line_comparison", Path(__file__).with_name("box_line_comparison.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def save(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding="utf-8")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def geometry():
    api, source_hash = base.load_baseline()
    ext = pd.read_csv(INTER / "03_handwriting/extraction_log.csv", index_col="id").fillna("")
    frames = pd.read_csv(INTER / "03_handwriting/frames.csv", index_col="layout")
    return api, ext, frames, source_hash


def frame_local(fr):
    return tuple((fr[["x0", "y0", "x1", "y1"]].astype(int).values -
                  np.array([fr.cx0, fr.cy0, fr.cx0, fr.cy0], int)).tolist())


def prepare(out, ext, frames):
    rng = np.random.default_rng(CONFIG["seed"])
    old = json.loads((PRIOR / "provenance.json").read_text())["synthetic_writer_split"]
    splits = {}
    # Reserve previously unused black targets for this round's final test.
    final_black = ["SIN_027", "SIN_062", "SIN_199"]
    remaining = sorted(sid for sid in ext.index[ext.pen_colour == "black"] if sid not in final_black)
    validation_black = ["SIN_007", "SIN_120"]
    for sid in remaining:
        splits[sid] = "validation" if sid in validation_black else "train"
    for sid in final_black:
        splits[sid] = "test"
    for layout, group in ext[ext.pen_colour == "blue"].groupby("layout"):
        fresh = group.index[~group.index.isin(old)].to_numpy().copy()
        rng.shuffle(fresh)
        test, val = fresh[:2], fresh[2:4]
        excluded = set(test) | set(val)
        train = group.index[~group.index.isin(excluded)].to_numpy().copy()
        rng.shuffle(train)
        for sid in train[:6]: splits[sid] = "train"
        for sid in val: splits[sid] = "validation"
        for sid in test: splits[sid] = "test"
    target_dir = out / "targets"; target_dir.mkdir(parents=True, exist_ok=True)
    manifest, writers = [], {}
    templates = {}
    for layout in ("A", "B", "C"):
        path = PRIOR / f"scanned_border_{layout}.png"
        templates[layout] = cv2.imread(str(path))
        cv2.imwrite(str(out / path.name), templates[layout])
    for number, (sid, split) in enumerate(sorted(splits.items()), 1):
        row = ext.loc[sid]; fr = frames.loc[row.layout]
        colour = cv2.imread(str(INTER / "03_handwriting/colour" / f"{sid}.png"))
        mask = cv2.imread(str(INTER / "03_handwriting/masks" / f"{sid}.png"), 0)
        model = base.colour_model(colour, mask, frame_local(fr), row.pen_colour)
        serial_model = None if model is None else {"direction": model["direction"].tolist(), "threshold": model["threshold"]}
        writers[sid] = {"split": split, "pen": row.pen_colour, "layout": row.layout,
                        "core": float(row.ink_core), "colour_model": serial_model}
        tiles = base.clean_tiles(colour, mask, frame_local(fr))
        assert len(tiles) == 2, sid
        for tile_num, (target, origin) in enumerate(tiles, 1):
            name = f"{sid}_{tile_num}.png"; cv2.imwrite(str(target_dir / name), target)
            for orientation in ("horizontal", "vertical"):
                for layout in ("A", "B", "C"):
                    for blend in ("multiply", "opaque"):
                        case = f"{sid}_{tile_num}_{orientation}_{layout}_{blend}"
                        seed = int(hashlib.sha256(case.encode()).hexdigest()[:8], 16)
                        prng = np.random.default_rng(seed)
                        manifest.append({"case": case, "writer": sid, "split": split,
                                         "target": name, "origin": list(origin), "orientation": orientation,
                                         "template": layout, "blend": blend,
                                         "width_scale": float(prng.choice([.8, 1., 1.2])),
                                         "opacity": float(prng.choice([.65, .85, 1.])),
                                         "slope": float(prng.choice([-.008, 0., .008]))})
        print(f"PREPARE {number}/{len(splits)} {sid} {split}", flush=True)
    assert set(splits) == set(writers)
    save(out / "writers.json", writers); save(out / "cases.json", manifest)
    return writers, manifest, templates


def load_prepared(out):
    writers = json.loads((out / "writers.json").read_text())
    cases = json.loads((out / "cases.json").read_text())
    templates = {layout: cv2.imread(str(out / f"scanned_border_{layout}.png")) for layout in ("A", "B", "C")}
    return writers, cases, templates


def model_from(meta):
    m = meta["colour_model"]
    return None if m is None else {"direction": np.array(m["direction"], np.float32), "threshold": m["threshold"]}


def make_case(case, meta, templates, out, api):
    target = cv2.imread(str(out / "targets" / case["target"]))
    if case["orientation"] == "vertical": target = target.transpose(1, 0, 2).copy()
    gt_dark = 1. - target.min(axis=2).astype(np.float32) / 255
    gt_alpha = np.clip((gt_dark - .08) / (meta["core"] - .08), 0, 1)
    projection = (gt_alpha > .3).sum(axis=1)
    centre = 90 + int(np.argmax(projection[90:294]))
    normal = np.arange(-CONFIG["radius"], CONFIG["radius"] + 1)[:, None]
    line_centre = centre + case["slope"] * (np.arange(384) - 191.5)
    rr = np.rint(line_centre)[None, :].astype(int) + normal
    cc = np.broadcast_to(np.arange(384)[None, :], rr.shape)
    clean = target[rr, cc]
    gt_alpha = gt_alpha[rr, cc]
    dist = normal + (np.rint(line_centre) - line_centre)[None, :]
    template = templates[case["template"]]
    profile_rows = np.clip(np.rint(20 + dist / case["width_scale"]).astype(int), 0, 40)
    line = template[profile_rows, cc].astype(np.float32)
    line[np.abs(dist) > 20 * case["width_scale"]] = 255
    line = np.round(255 - (255 - line) * case["opacity"]).astype(np.uint8)
    # Known printed support determines a sufficiently wide band without using
    # the target handwriting. Detected geometry is held fixed for all methods.
    profile = (1 - line.min(axis=2).astype(float) / 255).mean(axis=1)
    support = np.flatnonzero(profile > .035)
    hw = max(7, int(np.max(np.abs(support - CONFIG["radius"]))) + 2)
    half = np.full((1, 384), hw, float)
    if case["blend"] == "multiply":
        dirty = np.round(clean.astype(float) * line / 255).astype(np.uint8)
    else:
        dirty = np.minimum(clean, line)
    darkness = 1. - dirty.min(axis=2).astype(np.float32) / 255
    alpha = np.clip((darkness - .08) / (meta["core"] - .08), 0, 1).astype(np.float32)
    baseline = alpha.copy()
    lab = cv2.cvtColor(dirty, cv2.COLOR_BGR2LAB)[..., 1:].astype(float) - 128
    blue = ((np.linalg.norm(lab, axis=2) >= 15) & (lab[..., 1] < -5)) if meta["pen"] == "blue" else None
    api["erase_line"](baseline, dist, np.broadcast_to(half, dist.shape), "h", np.ones(dist.shape, bool), blue)
    return dirty, clean, line, gt_alpha, alpha, baseline, dist, half


def run_lengths(binary):
    h = binary.shape[0]
    yy = np.arange(h, dtype=np.int16)[:, None]
    above = np.maximum.accumulate(np.where(~binary, yy, -1), axis=0)
    below = np.minimum.accumulate(np.where(~binary, yy, h)[::-1], axis=0)[::-1]
    return np.where(binary, below - above - 1, 0).astype(np.float32)


def features(flat, dist, half, model, coords):
    """Local appearance, patches and normal/parallel run statistics.

    Neither writer ID, absolute page location, nor ground truth is a feature.
    Canonical normal/along-line coordinates share the model across both axes.
    """
    yy, xx = coords
    h, w = flat.shape[:2]
    d = 1. - flat.min(axis=2).astype(np.float32) / 255
    ab = cv2.cvtColor(flat, cv2.COLOR_BGR2LAB)[..., 1:].astype(np.float32) - 128
    chroma = np.linalg.norm(ab, axis=2) / 100
    colour = np.zeros(d.shape, np.float32) if model is None else np.maximum(0, ab @ model["direction"]) / 100
    profile = np.quantile(d, .65, axis=1).astype(np.float32)[:, None]
    arrays = [d[yy, xx], chroma[yy, xx], colour[yy, xx],
              ab[yy, xx, 0] / 100, ab[yy, xx, 1] / 100,
              dist[yy, xx] / np.broadcast_to(half, d.shape)[yy, xx],
              np.broadcast_to(half / 12, d.shape)[yy, xx],
              (d - profile)[yy, xx], np.full(len(yy), float(model is not None))]
    for dv in (-28, -20, -14, -9, -5, -2, 0, 2, 5, 9, 14, 20, 28):
        for du in (-20, -10, 0, 10, 20):
            arrays.append(d[np.clip(yy + dv, 0, h - 1), np.clip(xx + du, 0, w - 1)])
    for channel in (chroma, colour):
        for dv in (-20, -10, 0, 10, 20):
            for du in (-10, 0, 10):
                arrays.append(channel[np.clip(yy + dv, 0, h - 1), np.clip(xx + du, 0, w - 1)])
    for channel in (d, colour):
        for size in ((3, 7), (7, 3), (7, 21), (21, 7), (31, 31)):
            arrays.append(ndimage.uniform_filter(channel, size=size)[yy, xx])
    for threshold in (.18, .40, .70):
        fg = d > threshold
        arrays.append(run_lengths(fg)[yy, xx] / 64)
        arrays.append(run_lengths(fg.T).T[yy, xx] / 64)
    result = np.stack(arrays, axis=1).astype(np.float32)
    assert np.isfinite(result).all()
    return result


def potential_region(alpha, baseline, dist, half):
    band = np.abs(dist) <= half
    side_ink = (baseline > .25) & (np.abs(dist) > half + 1) & (np.abs(dist) < half + 32)
    along = side_ink.any(axis=0) | ((baseline > 0) & band).any(axis=0)
    along = ndimage.binary_dilation(along, iterations=22)
    return band & (alpha > 0) & along[None, :]


def train(out, api, writers, cases, templates):
    rng = np.random.default_rng(CONFIG["seed"])
    xs, ys, weights = [], [], []
    training = [c for c in cases if c["split"] == "train"]
    for number, case in enumerate(training, 1):
        meta = writers[case["writer"]]
        dirty, clean, line, gt, alpha, baseline, dist, half = make_case(case, meta, templates, out, api)
        pool = np.nonzero((np.abs(dist) <= half) & (alpha > 0))
        if not len(pool[0]): continue
        selected = rng.choice(len(pool[0]), min(CONFIG["train_samples_per_case"], len(pool[0])), replace=False)
        coords = tuple(a[selected] for a in pool)
        x = features(dirty, dist, half, model_from(meta), coords)
        y = gt[coords] > 0  # preserve soft target edges, not just dark cores
        xs.append(x); ys.append(y.astype(np.uint8))
        # Some additional weight for black handwriting and soft genuine edges.
        weights.append(np.where(y, 3.0 if meta["pen"] == "black" else 2.0, 1.0))
        if number % 80 == 0: print(f"TRAIN FEATURES {number}/{len(training)}", flush=True)
    x = np.concatenate(xs); y = np.concatenate(ys); weight = np.concatenate(weights)
    del xs, ys, weights
    print(f"FIT {len(y):,} samples x {x.shape[1]} features; handwriting share {y.mean():.3f}", flush=True)
    classifier = ExtraTreesClassifier(n_estimators=CONFIG["trees"], max_depth=CONFIG["max_depth"],
                                      min_samples_leaf=CONFIG["min_leaf"], max_features=.85,
                                      n_jobs=6, random_state=CONFIG["seed"])
    classifier.fit(x, y, sample_weight=weight)
    joblib.dump(classifier, out / "context_model.joblib", compress=3)
    save(out / "training.json", {"samples": len(y), "features": x.shape[1], "positive_share": float(y.mean()),
                                 "training_writers": sorted(sid for sid, m in writers.items() if m["split"] == "train"),
                                 "feature_importance": classifier.feature_importances_.tolist(), "config": CONFIG})
    return classifier


def probabilities(classifier, dirty, alpha, baseline, dist, half, model):
    region = potential_region(alpha, baseline, dist, half)
    p = np.zeros(alpha.shape, np.float32)
    coords = np.nonzero(region)
    if len(coords[0]):
        x = features(dirty, dist, half, model, coords)
        p[coords] = classifier.predict_proba(x)[:, 1]
    return p, region


def profile_only(alpha, dirty, dist, half, model, baseline):
    blue = base.colour_support(dirty, model)
    darkness, q95, radius, profile = base.line_profile(dirty, alpha, dist, half)
    threshold = min(.98, q95 + base.CONFIG["profile_darkness_margin"])
    distinctive = ((darkness >= threshold) | blue) & (baseline > 0)
    keep = distinctive | (ndimage.distance_transform_edt(~distinctive) <= 1.5) | blue
    result = baseline.copy()
    if q95 < .78: result[(np.abs(dist) <= half) & ~keep] = 0
    return result


def masks(alpha, dirty, baseline, dist, half, model, p, region, guard, balanced):
    band = np.abs(dist) <= half
    blue = base.colour_support(dirty, model)
    result = {"current": baseline.copy(), "profile": profile_only(alpha, dirty, dist, half, model, baseline)}
    # Classic slice-width test. Coloured ink is protected; long normal runs
    # indicate handwriting crossing a thinner horizontal frame.
    d = 1. - dirty.min(axis=2).astype(np.float32) / 255
    runs = run_lengths(d > .20)
    centre = np.argmin(np.abs(dist), axis=0)
    widths = runs[centre, np.arange(d.shape[1])]
    normal_width = float(np.median(widths[widths > 0])) if (widths > 0).any() else 9.
    run_keep = (runs > normal_width + 3) | blue
    run = baseline.copy(); run[band & ~run_keep] = 0
    result["run_length"] = run
    guarded = baseline.copy()
    guarded[region & (p < guard) & ~blue] = 0
    result["context_guard"] = guarded
    combined = baseline.copy()
    combined[band] = 0
    keep = region & ((p >= balanced) | blue)
    combined[keep] = alpha[keep]
    result["context_balanced"] = combined
    for method, candidate in result.items():
        assert np.array_equal(candidate[~band], baseline[~band]), method
    return result


def count_metrics(candidate, baseline, target, line, band):
    gt = target > .30
    line_only = (line.min(axis=2) < 220) & (target == 0) & band
    visible = candidate > 0
    old = baseline > 0
    return {"target_ink_in_band": int((gt & band).sum()),
            "lost_handwriting": int((gt & band & ~visible).sum()),
            "new_damage": int((gt & band & old & ~visible).sum()),
            "recovered_handwriting": int((gt & band & ~old & visible).sum()),
            "line_only_pixels": int(line_only.sum()),
            "line_remaining": int((line_only & visible).sum()),
            "new_line_pixels": int((line_only & ~old & visible).sum())}


def pooled(rows):
    df = pd.DataFrame(rows)
    groups = {}
    for method, g in df.groupby("method"):
        totals = {key: int(g[key].sum()) for key in ("target_ink_in_band", "lost_handwriting", "new_damage",
                  "recovered_handwriting", "line_only_pixels", "line_remaining", "new_line_pixels")}
        totals.update({"cases": len(g), "writers": int(g.writer.nunique()),
                       "line_residue_pct": 100 * totals["line_remaining"] / max(totals["line_only_pixels"], 1),
                       "handwriting_loss_pct": 100 * totals["lost_handwriting"] / max(totals["target_ink_in_band"], 1),
                       "new_damage_pct": 100 * totals["new_damage"] / max(totals["target_ink_in_band"], 1),
                       "recovered_pct": 100 * totals["recovered_handwriting"] / max(totals["target_ink_in_band"], 1)})
        groups[method] = totals
    return groups


def select_thresholds(out, classifier, api, writers, cases, templates):
    rows = []
    selected = [c for c in cases if c["split"] == "validation"]
    for number, case in enumerate(selected, 1):
        meta = writers[case["writer"]]
        dirty, clean, line, gt, alpha, baseline, dist, half = make_case(case, meta, templates, out, api)
        model = model_from(meta)
        p, region = probabilities(classifier, dirty, alpha, baseline, dist, half, model)
        blue = base.colour_support(dirty, model); band = np.abs(dist) <= half
        for family, thresholds in (("guard", CONFIG["guard_thresholds"]), ("balanced", CONFIG["balanced_thresholds"])):
            for threshold in thresholds:
                candidate = baseline.copy()
                if family == "guard": candidate[region & (p < threshold) & ~blue] = 0
                else:
                    candidate[band] = 0
                    keep = region & ((p >= threshold) | blue)
                    candidate[keep] = alpha[keep]
                rows.append({"case": case["case"], "writer": case["writer"], "pen": meta["pen"],
                             "method": f"{family}_{threshold}", "family": family, "threshold": threshold,
                             **count_metrics(candidate, baseline, gt, line, band)})
        if number % 48 == 0: print(f"VALIDATE {number}/{len(selected)}", flush=True)
    df = pd.DataFrame(rows)
    summaries = []
    for (family, threshold), group in df.groupby(["family", "threshold"]):
        totals = pooled(group.to_dict("records"))[f"{family}_{threshold}"]
        by_pen = {}
        for pen, g in group.groupby("pen"):
            by_pen[pen] = pooled(g.to_dict("records"))[f"{family}_{threshold}"]
        summaries.append({"family": family, "threshold": float(threshold), **totals,
                          "worst_pen_new_damage_pct": max(v["new_damage_pct"] for v in by_pen.values()),
                          "by_pen": by_pen})
    chosen = {}
    for family, limit in (("guard", CONFIG["guard_damage_limit_pct"]), ("balanced", CONFIG["balanced_damage_limit_pct"])):
        options = [s for s in summaries if s["family"] == family]
        feasible = [s for s in options if s["new_damage_pct"] <= limit and s["worst_pen_new_damage_pct"] <= 2 * limit]
        best = min(feasible or options, key=lambda s: (s["line_residue_pct"] if feasible else s["new_damage_pct"], s["new_damage_pct"]))
        chosen[family] = best["threshold"]
        chosen[f"{family}_constraint_satisfied"] = bool(feasible)
    save(out / "validation_sweep.json", summaries); save(out / "selected_thresholds.json", chosen)
    print("THRESHOLDS", json.dumps(chosen), flush=True)
    return chosen


def evaluate(out, classifier, thresholds, api, writers, cases, templates):
    directory = out / "test/crops"; directory.mkdir(parents=True, exist_ok=True)
    rows, cards = [], []
    selected = [c for c in cases if c["split"] == "test"]
    for number, case in enumerate(selected, 1):
        meta = writers[case["writer"]]
        dirty, clean, line, gt, alpha, baseline, dist, half = make_case(case, meta, templates, out, api)
        model = model_from(meta)
        p, region = probabilities(classifier, dirty, alpha, baseline, dist, half, model)
        candidates = masks(alpha, dirty, baseline, dist, half, model, p, region, thresholds["guard"], thresholds["balanced"])
        band = np.abs(dist) <= half
        for method, candidate in candidates.items():
            rows.append({"case": case["case"], "writer": case["writer"], "pen": meta["pen"],
                         "template": case["template"], "orientation": case["orientation"], "blend": case["blend"],
                         "method": method, **count_metrics(candidate, baseline, gt, line, band)})
        if "_1_" in case["case"] and case["blend"] == "opaque":
            ims = [clean, dirty]
            for method in ("current", "context_guard", "context_balanced"):
                image = dirty.copy(); image[candidates[method] == 0] = 255; ims.append(image)
            if case["orientation"] == "vertical": ims = [im.transpose(1, 0, 2).copy() for im in ims]
            name = case["case"] + ".png"
            base.panel(directory / name, f"Fresh test: {case['writer']} | {meta['pen']} | {case['template']}", ims,
                       ["Known target", "Added line", "Current", "Learned guarded", "Learned balanced"])
            cards.append({"path": f"test/crops/{name}", "id": case["writer"], "pen": meta["pen"]})
        if number % 36 == 0: print(f"TEST {number}/{len(selected)}", flush=True)
    save(out / "test_metrics.json", rows)
    summary = pooled(rows)
    summary["by_pen"] = {pen: pooled([r for r in rows if r["pen"] == pen]) for pen in ("blue", "black")}
    save(out / "test_summary.json", summary); save(out / "test_cards.json", cards)
    print("TEST SUMMARY", json.dumps({m: summary[m] for m in METHODS}, indent=2), flush=True)
    return summary, cards


def privacy_canvas(sid, shape, canvas, page_shape, api):
    output = np.zeros(shape, bool)
    cx0, cy0, _, _ = canvas; h, w = page_shape
    for x0, y0, x1, y1 in api["PRIVACY"].get(sid, []):
        output[max(0, int(y0*h)-cy0):max(0, int(y1*h)-cy0), max(0, int(x0*w)-cx0):max(0, int(x1*w)-cx0)] = True
    return output


def real_run(out, classifier, thresholds, api, ext, frames):
    pages = pd.read_csv(INTER / "01_inspection/inspection.csv", index_col="id").join(
        pd.read_csv(INTER / "02_registered/registration_log.csv", index_col="id")[["ref", "status"]])
    refs = base.reference_geometry(api, pages, frames)
    benchmark = base.choose_benchmark(ext)
    save(out / "real_benchmark.json", benchmark.reset_index()[["id", "layout", "pen_colour", "reason"]].to_dict("records"))
    directory = out / "real/crops"; directory.mkdir(parents=True, exist_ok=True)
    edits_dir = out / "real/edit_maps"; edits_dir.mkdir(parents=True, exist_ok=True)
    rows, cards = [], []
    for number, (sid, row) in enumerate(benchmark.iterrows(), 1):
        start = time.monotonic()
        raw = cv2.imread(str(INTER / "02_registered" / f"{sid}.png"))
        page_shape = raw.shape[:2]
        gray = cv2.cvtColor(raw, cv2.COLOR_BGR2GRAY)
        box = api["find_box"](gray, refs[row.layout], api["SEARCH"])
        fr = frames.loc[row.layout]
        canvas = tuple(fr[["cx0", "cy0", "cx1", "cy1"]].astype(int))
        cx0, cy0, cx1, cy1 = canvas
        raw = raw[cy0:cy1, cx0:cx1].copy()
        paper = api["background"](raw)
        current = cv2.imread(str(INTER / "03_handwriting/colour" / f"{sid}.png"))
        current_mask = cv2.imread(str(INTER / "03_handwriting/masks" / f"{sid}.png"), 0)
        model = base.colour_model(current, current_mask, frame_local(fr), row.pen_colour)
        private = privacy_canvas(sid, current_mask.shape, canvas, page_shape, api)
        outputs = {m: current.copy() for m in ("run_length", "context_guard", "context_balanced")}
        out_masks = {m: current_mask.copy() for m in outputs}
        edit_maps = {m: np.zeros(current_mask.shape, np.uint8) for m in outputs}
        for side in base.SIDES:
            original, dist, half, rr, cc, valid, lo = base.take_strip(raw, side, box, canvas, CONFIG["radius"])
            bg, *_ = base.take_strip(paper, side, box, canvas, CONFIG["radius"])
            flat = np.round(np.minimum(original.astype(np.float32) / np.maximum(bg, 1), 1) * 255).astype(np.uint8)
            existing, *_ = base.take_strip(current, side, box, canvas, CONFIG["radius"])
            old8, *_ = base.take_strip(current_mask, side, box, canvas, CONFIG["radius"])
            priv, *_ = base.take_strip(private.astype(np.uint8), side, box, canvas, CONFIG["radius"])
            baseline = old8.astype(np.float32) / 255
            darkness = 1. - flat.min(axis=2).astype(np.float32) / 255
            alpha = np.clip((darkness - .08) / (float(row.ink_core) - .08), 0, 1)
            alpha[priv > 0] = 0
            p, region = probabilities(classifier, flat, alpha, baseline, dist, half, model)
            candidates = masks(alpha, flat, baseline, dist, half, model, p, region, thresholds["guard"], thresholds["balanced"])
            band = (np.abs(dist) <= half) & valid & (priv == 0)
            strip_outputs = {}
            for method in outputs:
                candidate = candidates[method]
                result = existing.copy()
                delete = band & (baseline > 0) & (candidate == 0)
                add = band & (baseline == 0) & (candidate > 0)
                result[delete] = 255
                result[add] = flat[add]
                # Existing retained RGB values are never replaced or corrected.
                assert np.array_equal(result[(~delete) & (~add)], existing[(~delete) & (~add)])
                outputs[method][rr[delete], cc[delete]] = 255
                outputs[method][rr[add], cc[add]] = flat[add]
                out_masks[method][rr[delete], cc[delete]] = 0
                out_masks[method][rr[add], cc[add]] = np.round(candidate[add] * 255).astype(np.uint8)
                edit_maps[method][rr[delete], cc[delete]] = 1
                edit_maps[method][rr[add], cc[add]] = 2
                strip_outputs[method] = result
                rows.append({"id": sid, "side": side, "pen": row.pen_colour, "method": method,
                             "deleted_display_pixels": int(delete.sum()), "restored_scan_pixels": int(add.sum()),
                             "remaining_band_pixels": int(((candidate > .3) & band).sum()),
                             "private_pixels_changed": int(((delete | add) & (priv > 0)).sum())})
            for idx, (a, b) in enumerate(base.crop_regions(baseline, dist, half), 1):
                ims = [original[:, a:b], existing[:, a:b], strip_outputs["run_length"][:, a:b],
                       strip_outputs["context_guard"][:, a:b], strip_outputs["context_balanced"][:, a:b]]
                if side in ("left", "right"): ims = [im.transpose(1, 0, 2).copy() for im in ims]
                name = f"{sid}_{side}_{idx:02d}.png"
                base.panel(directory / name, f"{sid} | {row.pen_colour} | {side}", ims,
                           ["Registered scan", "Current", "Run length", "Learned guarded", "Learned balanced"])
                cards.append({"id": sid, "pen": row.pen_colour, "side": side, "path": f"real/crops/{name}"})
        for method, image in outputs.items():
            md = out / "real" / method; md.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(md / f"{sid}.png"), image, [cv2.IMWRITE_PNG_COMPRESSION, 3])
            cv2.imwrite(str(md / f"{sid}_mask.png"), out_masks[method], [cv2.IMWRITE_PNG_COMPRESSION, 3])
            cv2.imwrite(str(edits_dir / f"{sid}_{method}.png"), edit_maps[method])
            assert np.array_equal(image[private], current[private]), (sid, method, "privacy")
            changed = (image != current).any(axis=2)
            assert np.all(edit_maps[method][changed] > 0), (sid, method, "unrecorded edit")
        print(f"REAL {number}/{len(benchmark)} {sid} {time.monotonic()-start:.1f}s", flush=True)
    save(out / "real_metrics.json", rows); save(out / "real_cards.json", cards)
    return rows, cards


def report(out):
    summary = json.loads((out / "test_summary.json").read_text())
    selected = json.loads((out / "selected_thresholds.json").read_text())
    train_meta = json.loads((out / "training.json").read_text())
    real_cards = json.loads((out / "real_cards.json").read_text())
    test_cards = json.loads((out / "test_cards.json").read_text())
    real = pd.DataFrame(json.loads((out / "real_metrics.json").read_text()))
    tab = []
    for method in METHODS:
        s = summary[method]
        tab.append(f'<tr><td>{LABELS[method]}</td><td>{s["line_residue_pct"]:.2f}%</td><td>{s["handwriting_loss_pct"]:.2f}%</td>'
                   f'<td>{s["new_damage_pct"]:.3f}%</td><td>{s["recovered_pct"]:.2f}%</td></tr>')
    def cards(items):
        return '\n'.join(f'<figure data-id="{c["id"]}" data-pen="{c["pen"]}"><figcaption>{c["id"]} | {c["pen"]} | {c.get("side", "test")}</figcaption>'
                         f'<a href="{c["path"]}"><img loading="lazy" src="{c["path"]}" alt="Comparison for {c["id"]}"></a></figure>' for c in items)
    t = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Akshara border experiments: learned context</title><style>
body{{font:16px/1.55 system-ui;background:#f2f6f8;color:#173043;margin:0}}main{{max-width:1700px;padding:28px;margin:auto}}h1{{font-size:30px}}p{{max-width:1100px}}
table{{border-collapse:collapse;width:100%;background:white}}td,th{{padding:12px;text-align:left;border-bottom:1px solid #dce3e9}}th{{background:#dce8f0}}figure{{background:white;border:1px solid #dce3e9;margin:18px 0;padding:12px;border-radius:8px}}img{{max-width:100%;height:auto}}figcaption{{font-weight:600}}
.note{{background:#fff2d2;padding:16px;border-left:5px solid #ba8400}}.bar{{position:sticky;top:0;background:#f2f6f8;padding:10px}}button,input{{font:inherit;padding:7px;margin:3px}}a{{color:#075a90}}pre{{overflow:auto}}details{{padding:12px;background:white;margin:16px 0}}
</style><main><h1>Additional box-line removal methods</h1>
<p>Run-length analysis and a learned local-context pixel classifier, compared with the current eraser and the earlier profile method. All training is local, using Sinhala crops and real scanned border patterns. No text is generated or repainted.</p>
<div class="note"><strong>Research comparison; production dataset unchanged.</strong> The learned mask can retain original scan pixels removed by the baseline. Such additions are not guaranteed to be handwriting on real overlaps. Original RGB is retained; hidden ink colour is not recovered.</div>
<h2>Fresh writer-disjoint test</h2><p>{summary['current']['cases']} stress cases from {summary['current']['writers']} writers excluded from both training and validation. Settings were chosen on validation writers before opening this test. All percentages refer only to known handwriting or line pixels inside narrow added-line bands.</p>
<table><thead><tr><th>Method</th><th>Line pixels remaining</th><th>Handwriting lost</th><th>New loss vs current</th><th>Recovered vs current</th></tr></thead><tbody>{''.join(tab)}</tbody></table>
<p>Loss and recovery are reported separately to avoid hiding new damage behind recovery elsewhere. These synthetic figures are not whole-page loss estimates, and real contacts have no known clean ground truth. Test lines vary opacity, thickness and slight slope; this is still an approximation of printing and scanning.</p>
<h2>Methods</h2><ul><li><strong>Run length:</strong> examines normal-to-frame ink runs and protects coloured ink. No model training.</li>
<li><strong>Learned guarded:</strong> uses the trained pixel probability to delete only low-confidence baseline pixels. It adds no pixels.</li>
<li><strong>Learned balanced:</strong> selects original corrected scan pixels using the learned probability. It can restore scanned stroke pixels the baseline removed, but can also bring back printed ink.</li></ul>
<p>The classifier has {CONFIG['trees']} Extra Trees fitted to {train_meta['samples']:,} sampled pixels, with local colour, intensity patches, run lengths and neighbourhood summaries. It has no writer ID, absolute page position, language model or character transcription. Threshold selection: <code>{html.escape(json.dumps(selected))}</code>.</p>
<h2>Real contact comparisons</h2><p>34 pages and {len(real_cards)} contact crops. Both learned settings use the same trained model. Click an image for its full comparison.</p>
<div class="bar"><input id="find" placeholder="SIN_009" aria-label="Find page"><button data-pen="all">All</button><button data-pen="blue">Blue</button><button data-pen="black">Black</button></div>
<section id="real">{cards(real_cards)}</section><h2>Known-target examples</h2><details><summary>Show test comparisons</summary>{cards(test_cards)}</details>
<h2>Reproduce and inspect</h2><p><code>python -B Research/Sinhala/src/experiments/box_line_context.py</code></p>
<p><a href="test_summary.json">Test summary</a> | <a href="test_metrics.json">Case measurements</a> | <a href="validation_sweep.json">Validation sweep</a> | <a href="writers.json">Writer splits</a> | <a href="real_metrics.json">Real edit counts</a> | <a href="provenance.json">Provenance</a></p>
</main><script>let pen='all';const f=document.getElementById('find');function filter(){{document.querySelectorAll('#real figure').forEach(c=>c.hidden=!(c.dataset.id.toLowerCase().includes(f.value.toLowerCase().trim())&&(pen==='all'||c.dataset.pen===pen)));}}f.addEventListener('input',filter);document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{{pen=b.dataset.pen;filter();}}));</script></html>'''
    (out / "index.html").write_text(t, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--stage", choices=["all", "prepare", "train", "validate", "test", "real", "report"], default="all")
    args = parser.parse_args()
    out = args.out.resolve(); allowed = (INTER / "experiments").resolve()
    if not out.is_relative_to(allowed) or out == allowed or out == PRIOR.resolve():
        raise SystemExit("Output must be a new child of data/02_intermediate/experiments/")
    out.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    source = Path(__file__).read_bytes()
    (out / "evaluated_source.py").write_bytes(source)
    api, ext, frames, notebook_hash = geometry()
    protected_paths = [*sorted((ROOT / "data/01_raw").glob("*.png")),
                       *sorted((INTER / "02_registered").glob("*.png")),
                       *sorted((INTER / "03_handwriting/colour").glob("*.png")),
                       *sorted((INTER / "03_handwriting/masks").glob("*.png")),
                       *sorted((ROOT / "data/03_processed/display_v2/paragraphs").glob("*.png")),
                       INTER / "03_handwriting/extraction_log.csv", INTER / "03_handwriting/frames.csv",
                       ROOT / "configs/display_v2.json"]
    before = [base.fingerprint(p) for p in protected_paths]
    if args.stage in ("all", "prepare"):
        writers, cases, templates = prepare(out, ext, frames)
    else: writers, cases, templates = load_prepared(out)
    if args.stage in ("all", "train"):
        classifier = train(out, api, writers, cases, templates)
    elif args.stage not in ("prepare", "report"):
        classifier = joblib.load(out / "context_model.joblib")
    if args.stage in ("all", "validate"):
        thresholds = select_thresholds(out, classifier, api, writers, cases, templates)
    elif args.stage not in ("prepare", "train", "report"):
        thresholds = json.loads((out / "selected_thresholds.json").read_text())
    if args.stage in ("all", "test"):
        evaluate(out, classifier, thresholds, api, writers, cases, templates)
    if args.stage in ("all", "real"):
        real_run(out, classifier, thresholds, api, ext, frames)
    after = [base.fingerprint(p) for p in protected_paths]
    assert before == after, "Production input changed"
    save(out / f"provenance_{args.stage}.json", {"config": CONFIG, "stage": args.stage,
          "source_sha256": hashlib.sha256(source).hexdigest(), "baseline_notebook_sha256": notebook_hash,
          "first_experiment_source_sha256": digest(Path(base.__file__)),
          "protected_files": len(protected_paths), "production_size_mtime_unchanged": True,
          "elapsed_seconds": round(time.monotonic()-start, 2)})
    if args.stage == "all":
        save(out / "provenance.json", json.loads((out / "provenance_all.json").read_text()))
    if args.stage in ("all", "report"):
        if args.stage == "report":
            save(out / "provenance.json", {"stage_runs": [p.name for p in sorted(out.glob('provenance_*.json'))],
                  "source_sha256": hashlib.sha256(source).hexdigest(), "config": CONFIG})
        report(out)
        print("REPORT", out / "index.html", flush=True)


if __name__ == "__main__":
    main()
