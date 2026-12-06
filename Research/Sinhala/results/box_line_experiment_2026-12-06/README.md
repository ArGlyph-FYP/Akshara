# Box-line removal experiment — 6 December 2026

The profile-and-colour refinement removes some lighter border fragments, visibly including the grey remnants beside the handwriting on SIN_133. It does not solve opaque black frame/pen overlaps. The stricter bridge candidate produces gaps in real strokes and is rejected as a replacement. Neither candidate is accepted for the rating dataset.

## Run and review

- Notebook: `../../notebooks/01_preprocessing/09_box_line_removal_experiment.ipynb`
- Implementation: `../../src/experiments/box_line_comparison.py`
- Run from the Akshara repository root: `python -u Research/Sinhala/src/experiments/box_line_comparison.py`
- Local report: `../../data/02_intermediate/experiments/box_lines_2026-12-06/index.html`
- Full-size experimental page copies: `real/profile/` and `real/directional/` inside that output directory.
- Exact deletion maps: `real/deletion_maps/`; JSON measurements, configuration, source snapshot and input provenance accompany the report.

All handwriting examples stay under ignored `data/`. No raw scan, registered page, current extraction, paragraph image, anonymous ID, or display setting is overwritten. A rerun replaces only the isolated experiment's own outputs. Do not export these candidates as rating images.

## Comparison

34 real pages were inspected through 90 automatically generated contact crops: all 19 pages with detected crossings, the 9 additional black-pen pages, and 6 unflagged controls (two per layout). The current line detector is reused unchanged. All refinements are deletion-only within its border bands, with retained RGB pixels unchanged.

The two candidates are:

1. **Profile + colour:** estimate border darkness from mostly unobstructed slices; use page-specific blue-ink support and nearby darker ink to preserve handwriting. Abstain where the border is too dark for the contrast test. This is a statistical scan-derived profile, not direct subtraction of the blank PDF.
2. **Profile + strict bridges:** additionally require opposite stroke pieces to agree in extrapolated position, direction and width. This rejects true curved/tangential contacts as well as unwanted line fragments.

An erase-the-entire-band control illustrates the cost of aggressive deletion. No CNN, image inpainting, stroke reconstruction, or recolouring was used.

## Known-target stress tests

624 synthetic cases use two intact interior handwriting crops from each of 26 writers, real scanned A/B/C border strips, both orientations, and multiplicative/opaque composites. Lines pass through ink-rich rows to test difficult contacts. Target crops come from the existing extraction's interior; they do not establish that the entire original pipeline preserved every raw stroke. There are 13 development writers and 13 held-out writers (312 cases each). Parameters were fixed before inspecting the held-out results.

Held-out pooled pixel measurements:

| Method | Line-only pixels remaining | Target handwriting lost inside the band | Additional handwriting loss vs current |
|---|---:|---:|---:|
| Current eraser | 13.279% | 17.022% | 0 |
| Profile + colour | 12.427% | 17.032% | 0.010 percentage points |
| Profile + strict bridges | 1.469% | 33.113% | 16.091 percentage points |
| Erase entire band | 0% | 100% | 82.978 percentage points |

The profile refinement removes 6.418% of the line-only pixels left by the current eraser, with 70 additional known handwriting pixels lost across the 312 held-out cases. The stricter bridge candidate removes 88.937% of remaining line pixels but loses 111,544 additional handwriting pixels; that trade-off is unsuitable here.

These percentages concern only synthetic line/contact regions. They are **not** estimates that 17% of all handwriting is missing from the real dataset. The synthetic baseline is the notebook's `erase_line` primitive, without manual exceptions, print removal, or downstream cleanup. Real scans have no known clean image at overlaps; deleted real pixels cannot automatically be labelled as frame ink.

## Real-page findings and verification

- Profile refinement deletes 2,077 display pixels across 13 of 34 pages; strict bridges delete 7,338 across 19 pages. Counts include faint pixels and are not handwriting-loss labels.
- SIN_133: obvious grey spurs disappear with the profile candidate.
- SIN_025 / SIN_120: some grey border residue is reduced, with soft contour changes needing manual checking.
- SIN_009 / SIN_014 / SIN_002: solid black contact patches remain under the profile method; strict bridges introduce visible gaps.
- All 20 contact crops with profile deletions were visually inspected. SIN_160 has an ambiguous grey extension ending in a blue tip; its removal cannot be certified as harmless. Preliminary observations are recorded in `visual_review_notes.json` beside the report.
- No pixels satisfying the protected blue-colour rules are deleted by the two candidates. Neutral/dark overlapping handwriting can still be lost.
- Runtime for the first complete run: about three minutes. The final run regenerates native-orientation review panels and checks deterministic measurement reproduction against the first run.
- The experiment asserts deletion-only edits, exact retention outside the bands, protected blue support, matching reference geometry, and unchanged production image/log metadata. The production image check covers 800 files (200 colour extractions, 200 masks, 400 paragraph images).
- Independent pixel checks of all 68 full-resolution candidate images confirmed exact retained RGB values and exact agreement with their deletion maps. The final real/synthetic measurement files match the first run byte for byte. Notebook settings, report assets, JavaScript syntax and the evaluated source snapshot were also checked.

Before adopting a refinement, review every changed contact against the scan, particularly faint Sinhala signs, loops and stroke edges. Opaque black-on-black overlaps still need an explicit uncertainty policy; cleanup cannot reveal ink hidden by saturated print.

## Research context

- [NIST: Method and Evaluation of Character Stroke Preservation on Handprint Recognition](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=900760)
- [A Generic System to Extract and Clean Handwritten Data from Business Forms](https://pure.rug.nl/ws/portalfiles/portal/2973941/paper-069-XiangyunYe.pdf)
- [DeepErase: Weakly Supervised Ink Artifact Removal in Document Text Images](https://arxiv.org/abs/1910.07070)
- [CNN-based Ruled Line Removal in Handwritten Documents](https://catalpa-cl.github.io/website/assets/pdf/CNN_based_Ruled_Line_Removal_in_Handwritten_Documents_Preprint.pdf)

The prototype is an adaptation to this project's preservation rules, not a reproduction of the papers' algorithms or reported performance.
