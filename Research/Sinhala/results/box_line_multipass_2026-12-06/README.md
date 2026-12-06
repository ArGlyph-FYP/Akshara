# Protected multi-pass border cleanup — 6 December 2026

The selected candidate uses **two passes**. It improves both remaining line residue and handwriting retention against the previous mixed candidate on the same fresh-crop audit. A third pass removes more line pixels but exceeds the chosen new-damage target, so it is shown for comparison and is not exported.

## Review files

- Notebook: `../../notebooks/01_preprocessing/11_box_line_multipass_experiment.ipynb`.
- Main source: `../../src/experiments/box_line_multipass.py`.
- Paragraph review exporter: `../../src/experiments/box_line_paragraph_review.py`.
- Local pass report: `../../data/02_intermediate/experiments/box_lines_multipass_2026-12-06/index.html`.
- Selected page images, soft masks and exact edit maps: `candidate/colour/`, `candidate/masks/`, `candidate/edit_maps/` under that output folder.
- Anonymous paragraph review copies: `candidate/paragraphs/`, with a local gallery and sample-only JSON manifest.

All are experimental review copies. Production scans, extracted handwriting, paragraph images, sample IDs, cuts and display configuration are not overwritten. Examples and private mappings remain under ignored `data/`.

## What changed

The original context classifier is retained. A second, 88-tree residual classifier learns from the original image plus partially cleaned views. Its 244 features combine the original 120-feature view, the cleaned 120-feature view, original-model probability, current mask strength and bounded distances to ink/colour evidence. It is fitted locally to 199,680 sampled pixels from the same 26 training writers. No transcription, character recognition, repainting or generated handwriting is used.

The model view remains 129 rows, exactly as trained; connectivity and loop checks see 257 rows. This wider structural window avoids treating an alternate path just outside a small crop as a broken stroke. Crop-edge padding is bounded white paper, with the central model pixels verified unchanged. Loop ownership uses stable contour pixels rather than a possibly newly restored corner pixel.

The selected standard schedule is:

1. Retain original corrected scan pixels again only when both models give at least 0.97 handwriting probability and the pixel lies within 3 pixels of established ink. Remove only when original-model handwriting probability is below 0.30 and residual-model probability below 0.20.
2. Re-evaluate residual context; remove pixels below 0.50 / 0.35 respectively. No additional recovery or growth is allowed.

Proposed cuts are rolled back if they split a parent component into substantial trusted stroke-seed pieces, or open that component's last sizeable closed loop. Removing an internal divider remains allowed if a loop survives. Known black-pen manual keep rectangles remain protected. These rules deliberately retain some ambiguous frame fragments rather than damage known strokes.

Pass three (0.65 / 0.50) is evaluated but excluded from the output.

## Validation and fresh-crop audit

The 8 validation writers / 192 cases select schedule and pass count. The cumulative target is at most 0.05 percentage points of new handwriting loss in the synthetic line bands, and 0.10 per pen group. Selection uses a 0.5 safety factor (0.025 / 0.05 on validation) to leave generalization margin. The selected two-pass validation score has 0.0205% new damage, with 0.0110% for black and 0.0238% for blue.

The final audit uses **360 cases from 15 writers excluded from both models' training and validation**. Nine writers had been examined on different crops earlier; six additional blue writers are included. Their final crop origins differ from both earlier model-round crops and this round's initial diagnostic crops. It is not claimed to be an entirely untouched study holdout. Parameters and the two-pass choice were frozen on validation before opening the final audit.

Same audit, pooled pixel counts inside the added-line bands:

| Method | Line-only pixels remaining | Total target ink lost | New loss vs current | Recovered vs current |
|---|---:|---:|---:|---:|
| Current eraser | 11.623% | 11.220% | 0% | 0% |
| Previous mixed candidate | 4.014% | 11.314% | 0.094% | 0% |
| Pass 1 | 4.755% | 7.175% | 0.016% | 4.061% |
| **Pass 2 — exported** | **3.545%** | **7.202%** | **0.043%** | **4.061%** |
| Pass 3 — excluded | 2.910% | 7.239% | 0.080% | 4.061% |

Pass two removes **69.5% of the line residue left by the current eraser**, or **11.7% more residual line pixels than the previous mixed candidate**. It recovers 27,669 known target handwriting pixels and newly loses 292; net missing target pixels fall from 76,440 to 49,063, a 35.8% reduction. New damage is 0.0336% for blue and 0.0835% for black. The recovery introduces 27 known line-only pixels, compared with 2,300 for the earlier aggressive balanced model on this audit.

These are **synthetic contact-band** measurements, not whole-page loss estimates or proof that real handwriting is perfect. Ink cores are evaluated at target alpha > 0.30; very faint edges still need visual checking. New loss is cumulative against the same original baseline, not reset after each pass, and recovery is reported separately so it cannot conceal new damage.

An initial narrow-window diagnostic test gave 0.0623% new loss after three passes and failed the target. It is retained under `initial_narrow_context/`; it was not silently replaced with a favourable result. The corrected structural checks and stricter validation selection were audited on different crop positions.

## Real batch and downstream views

All **200 pages** have a selected two-pass review candidate. 35 pages change, with 2,026 deletions and 1,509 original scan pixels retained again. These are edit counts, not real handwriting-loss labels. There are 197 pass-comparison crops. Pages without editable border-adjacent ink are copied byte for byte; a 24-pixel screening margin exceeds the recovery reach. Other unchanged pages also retain exact original RGB.

The paragraph exporter starts with the existing final paragraph PNGs. It maps only the candidate's border edits into those frames, preserving the existing anonymous IDs, paragraph cuts, placement, dimensions and unaffected display pixels. Existing far-mark exclusions remain effective. Restored pixels inherit the nearest original ink assignment; out-of-view additions are logged for review instead of being silently introduced as new marks. The full page candidates remain available regardless.

The completed export contains **400 images at 5100 × 2550**. 42 paragraph views change, accounting for all 3,535 page edits; the other 358 paragraph PNGs are byte-identical copies. No restored pixel falls outside the prior crop allowance, and no nearest-seed assignment is ambiguous or missing.

Source sizes/mtimes are checked after each main stage. Runtime assertions verify protected pixels, monotonic deletion after pass one, unchanged outside-band masks, privacy preservation and exact retained RGB. The paragraph exporter checks the same sample IDs and unchanged production paragraph files. Per-page logs make the batch resumable when model, policy, source and inputs match.

Independent verification covers all 200 page candidates: 165 are byte-identical copies, and every change on the other 35 matches its edit map. Retained RGB and mask values are exact; all 1,509 retained-again RGB pixels match the corrected registered scan. The no-operation decision was independently checked on all 109 fast-path pages using the original colour-to-grey conversion: none has current band ink or eligible three-pixel recovery. Notebook syntax, frozen audit inference functions, report assets, JavaScript syntax and paragraph image dimensions/IDs also pass their checks. Verification records accompany the local report.

Opaque overlaps, black-pen ambiguity, detached marks and soft contour changes remain review items. No candidate has been promoted to the frozen rating pipeline.

## Reproduce

Requires the completed first context experiment and its saved model. From the Akshara repository root:

```powershell
python -B -u Research/Sinhala/src/experiments/box_line_multipass.py
python -B -u Research/Sinhala/src/experiments/box_line_paragraph_review.py
```

Use `--stage prepare|train|validate|test|real|report` to resume one stage. `--stage real --limit-real 34` runs the earlier difficult/control benchmark; default real processing covers all 200 pages. The report shows all three exploratory passes, but only the validation-selected pass is exported.
