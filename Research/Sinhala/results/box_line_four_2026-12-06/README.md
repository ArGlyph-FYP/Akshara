# Four further border-removal experiments — 6 December 2026

The selected refinement is a **gradient-boosted residual classifier after the existing two passes**. On the same new 360-case audit it leaves 22.3% fewer residual line pixels than two passes, with a small increase in cumulative new core-ink loss from 0.0435% to 0.0480% inside the tested line bands. It passes the limits fixed before the audit. These are controlled contact-band measurements, not whole-page accuracy estimates.

## Review and source files

- Notebook: `../../notebooks/01_preprocessing/12_box_line_four_experiments.ipynb`.
- Experiment runner: `../../src/experiments/box_line_four_experiments.py`.
- Real-scan comparison and export: `../../src/experiments/box_line_four_review.py`.
- Local report: `../../data/02_intermediate/experiments/box_lines_four_2026-12-06/index.html`.
- Local outputs below that folder: `selected.json`, `validation_options.json`, `test_summary.json`, `audit_decision.json`, `real/crops/`, and the isolated `candidate/` review files.

Source images, trained models, target crops, private page mappings and numerical logs remain under ignored `data/`. Production scans, handwriting extractions, paragraph images, IDs, cuts and display configuration are not overwritten. No candidate is promoted to the frozen rating pipeline.

## Four methods

1. **Local safety vetoes.** Test connected deletion regions separately against the stroke-connection and last-loop checks. A risky cut can be rejected while unrelated fragments from the same parent component are removed. Each region is checked against the edits already accepted, so individually safe cuts cannot collectively bypass the structural checks.
2. **Boosted residual classifier — selected.** A histogram gradient-boosted tree classifier reads the original scan features and the two-pass visible state. It uses the existing 244-feature representation but a different learning algorithm from the two Extra Trees models. It is fitted to 139,776 sampled pixels from the same 26 training writers: 100 iterations, 15 leaves, learning rate 0.08, minimum leaf 40, L2 regularization 4. Positive training weights favour preservation of faint pen pixels. It can undo a prior deletion only at a location already retained by the original baseline, within three pixels of established ink, with boosted handwriting probability above 0.985 and original-model probability at least 0.15. It removes only below boosted probability 0.40, original probability 0.75 and residual probability 0.65, with the same local structural guards.
3. **Toner/pen contrast.** Estimate the 95th-percentile toner darkness from relatively clean border slices. Remove neutral toner-like pixels only when the page's pen is clearly darker, protecting a halo around stronger pen and blue evidence. The selected contrast margin is 0.10 and halo is 2 pixels. This can refine a broad manual keep rectangle for a grey border when there is clear contrast separation. Opaque black-on-black manual regions remain protected. No background subtraction or recolouring is applied to displayed pixels.
4. **Graph cut.** Minimize a binary keep/delete energy using the existing model confidences, colour similarity, and stronger continuity normal to the frame than along it. Original recovery pixels, blue ink and outside-band anchors are pinned. An exact integer-capacity maximum flow is followed by reachability in the residual graph, then local structural guards. This removes more frame ink but exceeds the loss limits.

All four start from the same selected two-pass mask. They select existing pixels without generating, reconstructing, resizing or repainting handwriting. No global stroke normalization is applied. Border decisions can remove genuine stroke-edge pixels; that cost is measured below. Source pixels newly retained by the earlier two passes remain pinned.

## Selection and audit protocol

The existing 26 training writers and 8 validation writers are retained. The boosted model is fitted only on training writers; its internal early stopping uses training pixels only. Validation uses 192 cases and compares three settings per method. It chooses one setting for each method and one overall winner before audit scoring. The selection hash, model hash, source snapshots and inference equivalence checks are saved.

The audit uses **360 cases from 15 writers excluded from training and validation**. Each writer contributes two new 384 × 384 target crops. Their rectangles do not overlap any earlier target crop rectangle from that writer, including the initial narrow-context diagnostic crops and the previous final audit. The same writers have been examined on other crops before; this is not a wholly untouched study holdout.

Each target has horizontal/vertical orientation, three scanned-border templates and multiply/opaque blending, with varied width, opacity and slope. The known target and added border provide exact synthetic labels. Real crossing regions have no equivalent clean target.

Limits fixed before scoring:

| Measure | Validation | Final audit |
|---|---:|---:|
| Cumulative new core-ink damage vs original eraser | ≤0.025% | ≤0.05% |
| Same measure within each pen group | ≤0.05% | ≤0.10% |
| Additional weighted ink loss above two passes | ≤0.005 percentage points | ≤0.01 points |
| Newly retained line-only pixels / all line-only pixels | ≤0.10% | ≤0.10% |

Core ink means target alpha >0.30. Weighted ink loss sums all positive target alpha, including faint contours, and divides by total target alpha in the band. A separate faint-edge loss counts target alpha in (0, 0.30]. Recovery is recorded separately; recovering unrelated pixels cannot cancel newly lost pixels. These columns use different denominators and must not be added.

Validation selected boosted residuals with 2.7929% line residue, 0.02251% new core damage and only 0.00350 percentage points of extra weighted loss. Toner contrast passed with a smaller line-removal gain. Local vetoes missed the extra weighted-loss limit (0.00561 points), despite meeting the pooled core limit. Graph cuts exceeded both core and weighted-loss limits. Those failed methods remain comparison panels only.

## New audit results

All rows below use the **same new crop set**. The old two-pass percentage differs from earlier reports because these are different targets.

| Method | Line-only pixels left | Total core ink missing | New core loss vs original | New weighted ink loss | New faint-edge loss |
|---|---:|---:|---:|---:|---:|
| Original eraser | 12.1309% | 10.5007% | 0% | 0% | 0% |
| Two-pass reference | 3.4633% | 6.1982% | 0.04350% | 0.07220% | 2.4603% |
| Local vetoes — excluded on validation | 2.6806% | 6.2045% | 0.04984% | 0.07875% | 2.6354% |
| **Boosted residuals — selected** | **2.6924%** | **6.2027%** | **0.04803%** | **0.07674%** | **2.5665%** |
| Toner contrast | 3.3789% | 6.2018% | 0.04713% | 0.07677% | 2.5941% |
| Graph cut — excluded | 2.3328% | 6.2189% | 0.06419% | 0.10103% | 3.3099% |

The boosted method reduces remaining line-only pixels from **22,274 to 17,316**, a 22.3% reduction against two passes, and 77.8% against the original eraser on these same cases. It newly loses 318 core target pixels against the original eraser, compared with 288 for two passes: **30 additional core pixels out of 662,067 target core pixels in the bands**. It retains the earlier recovery of 28,774 known target pixels. Total missing core target ink changes from 41,036 to 41,066; improvement in line removal does have a small preservation cost.

New core damage is 0.04402% for blue and 0.06677% for black. Additional weighted loss above two passes is 0.00454 percentage points, within the predeclared 0.01-point audit limit. Faint contours are therefore measured explicitly rather than hidden by the core threshold. Individual ambiguous overlaps can still be worse than these pooled rates.

## Actual scans and interpretation

The 34-page difficult/control benchmark has 148 real comparison panels. The boosted winner removes **45 further pixels** relative to two passes on those pages; toner contrast removes **435**, local vetoes 20 and graph cuts 150. These are edit counts, not labelled real handwriting losses. The real gain is smaller than the synthetic stress-test gain and should be judged visually.

Toner contrast is useful for some visible grey fragments inside broad keep regions; the report includes a grey-border example where it removes a stub still retained by the other methods. This does not replace the frozen overall winner or justify combining the methods without another validation round. Opaque black handwriting that follows an opaque printed border remains intrinsically ambiguous.

## Completed export and verification

The full selected review batch contains **200 page candidates and 400 paragraph views**. Relative to the original production extraction, 35 pages change and 165 are byte-identical copies. The selected batch removes 2,071 pixels and retains 1,509 previously verified source-scan pixels again. It adds exactly 45 deletions to the preceding two-pass batch, with no further recoveries on these real pages.

All 200 page candidates have independent checks: edit maps exactly match the changes; retained RGB and soft-mask values are exact; deleted pixels are white; earlier recovery pixels remain pinned; and every retained-again pixel matches the original baseline or the previously verified scan recovery. Dimensions stay fixed. Training/validation/test writer sets are disjoint, and the new audit rectangles are independently checked against all prior crop rectangles.

The paragraph export preserves the existing 400 anonymous IDs, cuts, 5100 × 2550 frames and placement. 42 paragraph views change, with 3,580 changed display pixels; the other 358 are byte-identical copies. No restored point falls outside the original crop allowance, and there are no ambiguous or missing nearest-ink assignments. Unaffected display pixels are checked during export. Independent checks verify the image sizes, manifest IDs, changed-pixel counts and linked report assets. Production and preceding experiment files remain unchanged.

Verification records in the private output folder include `source_checks.json`, `reference_equivalence.json`, `inference_backend_equivalence.json`, `pixel_verification.json`, `paragraph_export_verification.json` and `paragraph_independent_checks.json`.

## Reproduce

Requires completed context and multi-pass experiment outputs and their saved models. From the Akshara repository root:

```powershell
python -B -u Research/Sinhala/src/experiments/box_line_four_experiments.py
python -B -u Research/Sinhala/src/experiments/box_line_four_review.py
python -B -u Research/Sinhala/src/experiments/box_line_four_review.py --export --paragraphs
```

The first command runs preparation, training, validation, the frozen audit and report generation. Resume with `--stage prepare|train|validate|test|report`; `--stage check` runs small min-cut/pinned-seed/local-veto correctness checks. Cached cases record their input identities. The second command compares all four validation-selected settings on 34 actual pages. The third exports all 200 pages only if the already selected winner passes the audit, then maps its exact edits into 400 copies of the existing paragraph views. Source IDs, cuts, placement, frame size and unaffected pixels remain fixed. Rebuild the report with `--stage report` after the real comparison/export.

Small Extra Trees predictions use one inference worker to avoid a local scikit-learn/joblib warning-filter problem on Python 3.14. The saved tree weights are unchanged; float32 maps match the original parallel inference exactly on the checked validation cases. An interrupted audit cache was integrity-checked and resumed without changing any selected setting. The validation and audit inference functions and configuration are verified identical by their parsed source representation.
