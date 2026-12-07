"""Package a conservative pen-dependent candidate from completed experiments.

Blue pages: the learned deletion-only guard. Black pages: the earlier profile
refinement. This exploratory routing rule was chosen after real-page review;
its combined score is not a new blind model-selection result.
"""
from pathlib import Path
import hashlib
import html
import json
import shutil

import cv2
import numpy as np
import pandas as pd
from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parents[2]
INTER = ROOT / "data/02_intermediate"
PRIOR = INTER / "experiments/box_lines_2026-12-06"
CONTEXT = INTER / "experiments/box_lines_context_2026-12-06"
OUT = CONTEXT / "selective"


def save(path, value):
    path.write_text(json.dumps(value, indent=2), encoding="utf-8")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "colour").mkdir(exist_ok=True)
    (OUT / "masks").mkdir(exist_ok=True)
    (OUT / "deletion_maps").mkdir(exist_ok=True)
    ext = pd.read_csv(INTER / "03_handwriting/extraction_log.csv", index_col="id")
    bench = json.loads((CONTEXT / "real_benchmark.json").read_text())
    source_meta, real_rows = [], []
    for number, row in enumerate(bench, 1):
        sid = row["id"]; blue = row["pen_colour"] == "blue"
        source = (CONTEXT / "real/context_guard" if blue else PRIOR / "real/profile") / f"{sid}.png"
        map_path = (CONTEXT / "real/edit_maps" / f"{sid}_context_guard.png" if blue else
                    PRIOR / "real/deletion_maps" / f"{sid}_profile.png")
        before = (source.stat().st_size, source.stat().st_mtime_ns)
        original = cv2.imread(str(INTER / "03_handwriting/colour" / f"{sid}.png"))
        candidate = cv2.imread(str(source))
        deleted = cv2.imread(str(map_path), 0) > 0
        changed = (original != candidate).any(axis=2)
        assert np.array_equal(changed, deleted), sid
        assert np.all(candidate[deleted] == 255), sid
        assert np.array_equal(candidate[~deleted], original[~deleted]), sid
        mask = cv2.imread(str(INTER / "03_handwriting/masks" / f"{sid}.png"), 0)
        mask[deleted] = 0
        shutil.copy2(source, OUT / "colour" / f"{sid}.png")
        cv2.imwrite(str(OUT / "masks" / f"{sid}.png"), mask)
        cv2.imwrite(str(OUT / "deletion_maps" / f"{sid}.png"), deleted.astype(np.uint8) * 255)
        assert before == (source.stat().st_size, source.stat().st_mtime_ns)
        source_meta.append({"id": sid, "pen": row["pen_colour"], "method": "context_guard" if blue else "profile",
                            "source": str(source.relative_to(ROOT))})
        real_rows.append({"id": sid, "pen": row["pen_colour"], "deleted_pixels": int(deleted.sum())})
        if number % 10 == 0: print(f"SELECTIVE {number}/{len(bench)} verified", flush=True)
    metrics = pd.DataFrame(json.loads((CONTEXT / "test_metrics.json").read_text()))
    chosen = metrics[((metrics.pen == "blue") & (metrics.method == "context_guard")) |
                     ((metrics.pen == "black") & (metrics.method == "profile"))].copy()
    chosen["method"] = "selective"
    all_rows = pd.concat([metrics, chosen], ignore_index=True)
    summaries = {}
    for method, group in all_rows.groupby("method"):
        ink, line = int(group.target_ink_in_band.sum()), int(group.line_only_pixels.sum())
        summaries[method] = {"cases": len(group), "writers": int(group.writer.nunique()),
                             "line_residue_pct": 100 * int(group.line_remaining.sum()) / line,
                             "handwriting_loss_pct": 100 * int(group.lost_handwriting.sum()) / ink,
                             "new_damage_pct": 100 * int(group.new_damage.sum()) / ink,
                             "recovered_pct": 100 * int(group.recovered_handwriting.sum()) / ink}
    for method, value in summaries.items():
        value["relative_residue_reduction_pct"] = 100 * (1 - value["line_residue_pct"] / summaries["current"]["line_residue_pct"])
    save(OUT / "summary.json", summaries)
    save(OUT / "real_changes.json", real_rows)
    save(OUT / "sources.json", source_meta)
    save(OUT / "verification.json", {"pages": len(bench), "deletion_only": True, "retained_rgb_exact": True,
                                     "masks_follow_deletions": True, "source_files_unchanged": True,
                                     "deleted_pixels": sum(row["deleted_pixels"] for row in real_rows)})
    (OUT / "evaluated_source.py").write_bytes(Path(__file__).read_bytes())
    preview(ext)
    labels = {"current": "Current eraser", "profile": "Earlier profile", "run_length": "Run length",
              "context_guard": "Learned guard", "context_balanced": "Learned balanced", "selective": "Selective candidate"}
    rows = []
    for method in labels:
        s = summaries[method]
        rows.append(f'<tr><td>{labels[method]}</td><td>{s["line_residue_pct"]:.2f}%</td><td>{s["new_damage_pct"]:.3f}%</td><td>{s["recovered_pct"]:.2f}%</td></tr>')
    text = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akshara: selective border cleanup</title>
<style>body{{font:17px/1.55 system-ui;background:#f2f6f8;color:#173043}}main{{max-width:1250px;margin:auto;padding:24px}}img{{max-width:100%}}table{{width:100%;border-collapse:collapse;background:white}}th,td{{text-align:left;padding:12px;border-bottom:1px solid #dae3e9}}.note{{background:#fff1ce;padding:15px}}a{{color:#075b91}}</style><main>
<h1>More effective border cleanup, with a conservative mixed candidate</h1>
<p>The learned guard removes much more line residue than the earlier profile method. Real review still found damage on opaque black-on-black contacts, while restoring pixels sometimes reintroduced specks. The selective candidate therefore uses the learned deletion-only guard for blue pages and the earlier profile method for black pages.</p>
<div class="note"><strong>Experimental candidate, not promoted to rating images.</strong> The mixed routing rule was designed after inspecting real results. Its combined score is exploratory, not a fresh blind selection result. Real handwriting at overlaps has no known clean target.</div>
<p><a href="../index.html">Full model comparison: all real contact crops and known targets</a> | <a href="../test_summary.json">Writer-disjoint model test</a> | <a href="summary.json">Mixed-rule measurements</a> | <a href="verification.json">Pixel verification</a></p>
<img src="overview.png" alt="Original scans, current extraction, learned guard and selective candidate">
<h2>Same 216 test cases, nine writers excluded from model training and validation</h2>
<table><thead><tr><th>Method</th><th>Line-only pixels remaining</th><th>Additional handwriting loss vs current</th><th>Handwriting recovered vs current</th></tr></thead><tbody>{''.join(rows)}</tbody></table>
<p>Percentages concern only added-line bands in synthetic stress cases. They are not estimates of whole-page handwriting loss. New loss and recovery are separate measures. The restored pixels remain original scan RGB, including any print mixed with the ink.</p>
<h2>Candidate files</h2><p>34 full-resolution copies: <code>colour/</code>. Soft masks: <code>masks/</code>. Exact removed pixels: <code>deletion_maps/</code>. Source selection per page: <a href="sources.json">sources.json</a>.</p>
<p>All 34 selected copies passed exact retained-colour and deletion-map checks. The current dataset and both earlier experiment outputs remain unchanged. Opaque overlaps and small contour changes still need manual review.</p>
<p>Reproduce after running notebook 10: <code>python -B Research/Sinhala/src/experiments/box_line_selective.py</code>.</p>
</main></html>'''
    (OUT / "index.html").write_text(text, encoding="utf-8")
    print("SELECTIVE SUMMARY", json.dumps(summaries["selective"], indent=2))
    print("REPORT", OUT / "index.html")


def preview(ext):
    frames = pd.read_csv(INTER / "03_handwriting/frames.csv", index_col="layout")
    cases = [("SIN_009", (4432, 2957, 4612, 3137)), ("SIN_014", (4429, 2159, 4609, 2339)),
             ("SIN_007", (182, 2276, 362, 2456)), ("SIN_133", (4543, 1066, 4723, 1266))]
    image = Image.new("RGB", (1056, 4 * 306), "#edf1f4"); draw = ImageDraw.Draw(image)
    f = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 17)
    small = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 14)
    for row, (sid, box) in enumerate(cases):
        fr = frames.loc[ext.loc[sid, "layout"]]
        x, y = int(fr.cx0), int(fr.cy0)
        with Image.open(INTER / "02_registered" / f"{sid}.png") as im:
            raw = im.crop((box[0]+x, box[1]+y, box[2]+x, box[3]+y)).convert("RGB")
        ims = [raw]
        for folder in (INTER / "03_handwriting/colour", CONTEXT / "real/context_guard", OUT / "colour"):
            with Image.open(folder / f"{sid}.png") as im: ims.append(im.crop(box).convert("RGB"))
        pen = ext.loc[sid, "pen_colour"]
        draw.text((8, row*306+2), f"{sid} | {pen} pen", fill="#173043", font=f)
        for col, (im, label) in enumerate(zip(ims, ("Scan", "Current", "Learned guard", "Selective candidate"))):
            draw.text((8+264*col, row*306+29), label, fill="#173043", font=small)
            tile = ImageOps.contain(im, (252, 245), Image.Resampling.NEAREST)
            image.paste(tile, (8+264*col, row*306+53))
    image.save(OUT / "overview.png")


if __name__ == "__main__":
    main()
