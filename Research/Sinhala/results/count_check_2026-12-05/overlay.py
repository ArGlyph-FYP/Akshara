"""Draw detected lines, words, flagged gaps and off-slant words on a paragraph. Usage: overlay.py <img_dir> <breaks.json> <out_dir> id [id ...]"""
import json, sys, os
import cv2, numpy as np

src, js, out = sys.argv[1:4]
ids = sys.argv[4:]
R = {r["id"]: r for r in json.load(open(js))}
os.makedirs(out, exist_ok=True)
COL = {"A6a_split": (0, 140, 255), "A6b_wide": (0, 0, 230), "A6b_tight": (200, 0, 200)}
for i in ids:
    r = R[i]
    im = cv2.imread(os.path.join(src, i + ".png"))
    im = cv2.resize(im, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    a = r.get("skew", 0)
    if a:
        M = cv2.getRotationMatrix2D((im.shape[1] / 2, im.shape[0] / 2), a, 1); im = cv2.warpAffine(im, M, (im.shape[1], im.shape[0]), borderValue=(255, 255, 255))
    lines = {l["li"]: l for l in r["_lines"]}
    body = r["body_px"]
    for l in r["_lines"]:
        cv2.line(im, (0, l["y"]), (40, l["y"]), (0, 160, 0), 3)
        cv2.putText(im, str(l["li"]), (45, l["y"] + 8), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 160, 0), 2)
    for w in r["_words"]:
        off = w["slant"] is not None and abs(w["slant"] - r["slant_med"]) >= 15
        c = (0, 170, 0) if not off else (255, 0, 0)
        cv2.rectangle(im, (w["x0"], w["y0"]), (w["x1"], w["y1"]), c, 2 if not off else 4)
        if w["slant"] is not None:
            cv2.putText(im, f'{int(w["slant"])}', (w["x0"], w["y0"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.55, c, 2)
    for kind, li, k in r["_flags"]:
        b = lines[li]["blobs"]
        x = (b[k][1] + b[k + 1][0]) // 2
        y = lines[li]["y"]
        cv2.circle(im, (x, y), int(body * 0.9), COL[kind], 4)
        cv2.putText(im, kind.split("_")[1], (x - 20, y + int(body * 1.5)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, COL[kind], 2)
    txt = f'{i}: lines {r["lines"]}  A6a split {r["A6a_split"]}  A6b wide {r["A6b_wide"]} tight {r["A6b_tight"]}  A6c {r["A6c_affected"]}/{r["A6c_pairs"]} (touch {r["A6c_touch"]})  A8a>=15deg {r["A8a_15"]}  slant med {r["slant_med"]:.0f}'
    cv2.putText(im, txt, (20, im.shape[0] - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
    cv2.imwrite(os.path.join(out, i + ".jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 80])
