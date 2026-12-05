"""
Count "rhythm breaks" per paragraph for the count-style criteria (A6a, A6b, A6c, A8a), judged against each
writer's own rhythm, to see how many breaks ordinary (and neat) paragraphs have.
Proxy measures only: thresholds are stated and varied, and flagged spots are checked by eye afterwards.

Usage: python3 breaks.py <image_dir> <out_dir>
"""
import json, sys, os, glob
import numpy as np, cv2
from scipy import ndimage as ndi
from scipy.signal import find_peaks

WORDS = {1: 35, 2: 38}  # words in each passage (form v10)
SCALE = 0.5            # 600 dpi -> 300 dpi


def ink_mask(path):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    im = cv2.resize(im, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_AREA)
    g = im.min(axis=2)  # darkest channel: blue/black ink on white
    _, m = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    m = m > 0
    lab, n = ndi.label(m, structure=np.ones((3, 3)))
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.where(sizes >= 12)[0])
    return keep


def deskew(m):
    """Rotate so text lines are horizontal: angle in -6..6 deg that makes the row profile sharpest."""
    small = cv2.resize(m.astype(np.uint8) * 255, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    h, w = small.shape
    best, ang = -1, 0.0
    for a in np.arange(-6, 6.01, 0.5):
        M = cv2.getRotationMatrix2D((w / 2, h / 2), a, 1)
        r = cv2.warpAffine(small, M, (w, h))
        p = r.sum(axis=1).astype(float)
        sc = float((p ** 2).sum())
        if sc > best:
            best, ang = sc, a
    if ang == 0:
        return m, 0.0
    H, W = m.shape
    M = cv2.getRotationMatrix2D((W / 2, H / 2), ang, 1)
    return cv2.warpAffine(m.astype(np.uint8), M, (W, H), flags=cv2.INTER_NEAREST) > 0, float(ang)


def components(m):
    lab, n = ndi.label(m, structure=np.ones((3, 3)))
    sl = ndi.find_objects(lab)
    out = []
    for i, s in enumerate(sl):
        ys, xs = s
        area = int((lab[s] == i + 1).sum())
        cy = (ys.start + ys.stop) / 2
        out.append(dict(i=i + 1, y0=ys.start, y1=ys.stop, x0=xs.start, x1=xs.stop, cy=cy, area=area, h=ys.stop - ys.start, w=xs.stop - xs.start))
    return lab, out


def find_lines(m, comps, body):
    prof = m.sum(axis=1).astype(float)
    k = max(3, int(body * 0.8))
    prof = np.convolve(prof, np.ones(k) / k, mode="same")
    peaks, _ = find_peaks(prof, distance=max(5, int(body * 1.6)), height=prof.max() * 0.12)
    return peaks


def chain_lines(comps, body):
    """Group components into lines by chaining neighbours left to right; each line predicts its own centre
    from a straight-line fit of its recent components, so sloping and gently wavy lines stay together."""
    big = sorted([c for c in comps if c["h"] >= 0.5 * body and c["area"] >= 40], key=lambda c: c["x0"])
    lines = []
    for c in big:
        cx = (c["x0"] + c["x1"]) / 2
        best, bd = None, None
        for L in lines:
            recent = L[-6:]
            xs = np.array([(r["x0"] + r["x1"]) / 2 for r in recent]); ys = np.array([r["cy"] for r in recent])
            if len(recent) >= 3 and np.ptp(xs) > body:
                k, b0 = np.polyfit(xs, ys, 1); k = float(np.clip(k, -0.15, 0.15)); pred = k * cx + (ys.mean() - k * xs.mean())
            else:
                pred = ys[-1]
            dx = c["x0"] - max(r["x1"] for r in recent)
            d = abs(c["cy"] - pred)
            if d < 0.9 * body and dx < 8 * body and dx > -2 * body:
                if bd is None or d < bd:
                    best, bd = L, d
        if best is None:
            lines.append([c])
        else:
            best.append(c)
    def span(L):
        return min(c["x0"] for c in L), max(c["x1"] for c in L)
    merged = True
    while merged:
        merged = False
        lines.sort(key=lambda L: span(L)[0])
        for i in range(len(lines)):
            for j in range(len(lines)):
                if i == j: continue
                A, B = lines[i], lines[j]
                a0, a1 = span(A); b0, b1 = span(B)
                if b0 < a1 - body or b0 - a1 > 8 * body:  # B must start after A ends
                    continue
                ya = np.median([c["cy"] for c in A[-4:]]); yb = np.median([c["cy"] for c in B[:4]])
                if abs(ya - yb) < 0.9 * body:
                    A.extend(B); lines.pop(j); merged = True; break
            if merged: break
    lines.sort(key=lambda L: -len(L))
    real = [L for L in lines if len(L) >= 3]
    if not real:
        real = lines[:1]
    for L in lines:
        if any(L is R for R in real):
            continue
        for c in L:
            tgt = min(real, key=lambda R: min(abs(c["cy"] - r["cy"]) + 0.02 * max(0, min(abs(c["x0"] - r["x1"]), abs(r["x0"] - c["x1"]))) for r in R))
            tgt.append(c)
    # merge parallel fragments of one line (two chains at almost the same height)
    real.sort(key=lambda L: np.median([c["cy"] for c in L]))
    out = []
    for L in real:
        if out and abs(np.median([c["cy"] for c in L]) - np.median([c["cy"] for c in out[-1]])) < 0.7 * body:
            out[-1].extend(L)
        else:
            out.append(L)
    real = out
    for li, L in enumerate(real):
        for c in L:
            c["line"] = li
    bigs = [c for L in real for c in L]
    bx = np.array([(c["x0"] + c["x1"]) / 2 for c in bigs]); by = np.array([c["cy"] for c in bigs])
    for c in comps:
        if "line" in c:
            continue
        cx = (c["x0"] + c["x1"]) / 2
        d = np.hypot((bx - cx) * 0.6, by - c["cy"])
        c["line"] = bigs[int(np.argmin(d))]["line"]
    return [float(np.median([c["cy"] for c in L])) for L in real]


def slant_of(crop):
    """Shear angle (deg, + = leaning right) that makes vertical strokes most aligned."""
    ys, xs = np.nonzero(crop)
    if len(xs) < 40:
        return None
    yc = ys - ys.mean()
    best, ang = -1, 0
    for a in range(-45, 46, 2):
        x = np.round(xs + yc * np.tan(np.radians(a))).astype(int)
        x -= x.min()
        hist = np.bincount(x)
        sc = float((hist.astype(float) ** 2).sum())
        if sc > best:
            best, ang = sc, a
    return ang


def analyse(path):
    name = os.path.basename(path)[:-4]
    para = int(name.split("-")[1])
    m, skew = deskew(ink_mask(path))
    lab, comps = components(m)
    big = [c for c in comps if c["area"] >= 60]
    body = float(np.median([c["h"] for c in big])) if big else 30.0
    if not big:
        return None
    peaks = np.array(chain_lines(comps, body))
    lines = []
    for li in range(len(peaks)):
        cs = sorted([c for c in comps if c["line"] == li], key=lambda c: c["x0"])
        if not cs:
            continue
        # merge x-overlapping components into blobs
        blobs = []
        for c in cs:
            if blobs and c["x0"] <= blobs[-1]["x1"]:
                b = blobs[-1]
                b["x1"] = max(b["x1"], c["x1"]); b["ids"].append(c["i"])
            else:
                blobs.append(dict(x0=c["x0"], x1=c["x1"], ids=[c["i"]]))
        gaps = [blobs[k + 1]["x0"] - blobs[k]["x1"] for k in range(len(blobs) - 1)]
        lines.append(dict(li=li, y=int(peaks[li]), blobs=blobs, gaps=gaps))
    lines = [l for l in lines if len(l["blobs"]) >= 2 or l is lines[-1]]
    nlines = len(lines)
    allg = [(g, l["li"], k) for l in lines for k, g in enumerate(l["gaps"])]
    if not allg:
        return None
    K = max(1, WORDS[para] - nlines)  # expected word gaps (no word broken across lines)
    order = sorted(range(len(allg)), key=lambda i: -allg[i][0])
    is_word = np.zeros(len(allg), bool); is_word[order[:K]] = True
    G = np.array([g for g, _, _ in allg], float)
    W, L = G[is_word], G[~is_word]
    Wm, Lm = float(np.median(W)), float(np.median(L)) if len(L) else 1.0

    flags = []
    for idx, (g, li, k) in enumerate(allg):
        if is_word[idx]:
            if g >= 2.0 * Wm:
                flags.append(("A6b_wide", li, k))
            elif g <= 0.5 * Wm:
                flags.append(("A6b_tight", li, k))
        else:
            if g >= 0.6 * Wm:
                flags.append(("A6a_split", li, k))

    # words (for slant): split each line at its word gaps
    words = []
    for l in lines:
        wsplit = [k for k, _ in enumerate(l["gaps"]) if is_word[[i for i, (gg, li, kk) in enumerate(allg) if li == l["li"] and kk == k][0]]]
        cuts = [-1] + wsplit + [len(l["blobs"]) - 1]
        for a, b in zip(cuts[:-1], cuts[1:]):
            bl = l["blobs"][a + 1:b + 1]
            ids = [i for x in bl for i in x["ids"]]
            x0, x1 = bl[0]["x0"], bl[-1]["x1"]
            mk = np.isin(lab, ids)
            ys = np.nonzero(mk.any(axis=1))[0]
            crop = mk[ys.min():ys.max() + 1, x0:x1]
            words.append(dict(li=l["li"], x0=x0, x1=x1, y0=int(ys.min()), y1=int(ys.max()), w=x1 - x0,
                              slant=slant_of(crop) if (x1 - x0) >= 1.5 * body else None))
    sl = np.array([w["slant"] for w in words if w["slant"] is not None], float)
    med = float(np.median(sl)) if len(sl) else 0.0
    mad = float(np.median(np.abs(sl - med))) if len(sl) else 0.0

    def slant_places(th):
        n, prev = 0, False
        for w in words:
            off = w["slant"] is not None and abs(w["slant"] - med) >= th
            if off and not prev:
                n += 1
            prev = off if w["slant"] is not None else prev
        return n

    # line pairs: touching ink, or line pitch far from the writer's usual
    touch = 0; pitch_out = 0; pairs = max(0, nlines - 1)
    pitches = np.diff([l["y"] for l in lines]) if nlines > 1 else np.array([])
    pm = float(np.median(pitches)) if len(pitches) else 0
    affected = 0
    for p in range(pairs):
        a, b = lines[p]["li"], lines[p + 1]["li"]
        up = np.isin(lab, [c["i"] for c in comps if c["line"] == a])
        dn = np.isin(lab, [c["i"] for c in comps if c["line"] == b])
        t = bool((cv2.dilate(up.astype(np.uint8), np.ones((5, 5), np.uint8)) & dn).any())
        po = abs(pitches[p] - pm) / pm > 0.3 if pm else False
        touch += t; pitch_out += po; affected += (t or po)

    return dict(
        id=name, para=para, skew=skew, lines=nlines, body_px=round(body, 1), expected_word_gaps=K, gaps=len(allg),
        word_gap_med=round(Wm, 1), letter_gap_med=round(Lm, 1), sep_ratio=round(Wm / max(Lm, 1), 2),
        A6a_split=sum(f[0] == "A6a_split" for f in flags),
        A6b_wide=sum(f[0] == "A6b_wide" for f in flags), A6b_tight=sum(f[0] == "A6b_tight" for f in flags),
        A6c_pairs=pairs, A6c_touch=int(touch), A6c_pitch_out=int(pitch_out), A6c_affected=int(affected),
        slant_med=med, slant_mad=mad, slant_words=int(len(sl)),
        A8a_10=slant_places(10), A8a_15=slant_places(15), A8a_20=slant_places(20),
        _G=[float(g) for g in G], _isword=[bool(b) for b in is_word], _pitch=[float(p) for p in pitches], _touch_pairs=int(touch),
        _flags=flags, _lines=[dict(li=l["li"], y=l["y"], blobs=[(b["x0"], b["x1"]) for b in l["blobs"]]) for l in lines],
        _words=words,
    )


if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    res = []
    for p in sorted(glob.glob(os.path.join(src, "SIN_*.png"))):
        r = analyse(p)
        if r:
            res.append(r)
            print(r["id"], r["lines"], r["A6a_split"], r["A6b_wide"], r["A6b_tight"], r["A6c_affected"], r["A8a_15"], flush=True)
    json.dump(res, open(os.path.join(out, "breaks.json"), "w"), default=float)
