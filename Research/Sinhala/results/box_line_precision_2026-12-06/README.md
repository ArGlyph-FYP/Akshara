# Lower ink loss and more border removal — 6 December 2026

The selected refinement improves both objectives on the new paired audit: **7.7% fewer residual line pixels and 1.7% less newly lost weighted ink** than the preceding boosted candidate. It preserves 3 additional core target pixels and 41 additional faint-edge target pixels on these controlled cases. Core, weighted, faint-edge and total loss do not increase within either pen group.

The gain in removal is concentrated in grey remnants inside manual keep areas. Ordinary cases retain a little more edge ink and therefore also retain slightly more frame ink. This is a conservative operating point, not a claim that every type of overlap is solved.

## Review files

- Notebook: `../../notebooks/01_preprocessing/13_box_line_precision_experiment.ipynb`.
- Source: `../../src/experiments/box_line_precision.py`.
- Local report: `../../data/02_intermediate/experiments/box_lines_precision_2026-12-06/index.html`.
- Local audit counts: `test_summary.json`, `test_metrics.json`, `audit_decision.json`.
- Frozen validation choice: `selected.json`, `selection_freeze.json`.
- Actual scan comparisons: `real/crops/`, `real_metrics.json`.
- Isolated page images/masks/edit maps and anonymous paragraph views: `candidate/`.

The final four items are beneath the private local output folder above. Source scans, models, target crops, private mappings and numerical logs remain under ignored `data/`. Production files and all preceding experimental outputs stay unchanged. No output is promoted to the frozen rating pipeline.

## What changed

The existing three classifiers remain frozen; no model is retrained. Start with the preceding boosted candidate. Reinstating existing reference pixels within a one-pixel halo around confident handwriting protects some small edges that the preceding cleanup removed. The halo is a keep decision on existing pixels, not painted or generated ink.

Additional deletion is restricted to grey toner inside the black-pen manual keep rectangles. Estimate toner darkness from the source image's relatively unobstructed line columns: take each column's 90th-percentile darkness inside the known line band, select columns below the 35th-percentile peak plus 0.02, then estimate the selected pixels' 95th-percentile darkness. This avoids allowing densely written portions of a short strip to set the toner estimate. It reads neither the known clean target nor the synthetic border label.

Cleanup is enabled only when estimated toner darkness is below 0.78 and the page's pen core is at least **0.22 darker**. Preserve a **four-pixel halo** around darker pen evidence or blue ink. Remove only neutral pixels no darker than toner plus 0.025, outside this halo, inside the manual keep area. Existing stroke-connection and last-loop checks still veto risky cuts. Opaque black-on-black keep areas stay protected. The earlier recovery pixels remain pinned.

All retained or reinstated RGB comes from existing verified source pixels. There is no recolouring, resizing, global stroke normalization, inpainting or reconstruction.

## Why the tests changed

The first 24-setting confidence-halo grid reduced loss but kept more line pixels; it did not meet both objectives. Its source and complete scores remain under `initial_halo_validation/`. No new audit was opened for that grid.

The previous stress test did not explicitly reproduce the small manual keep rectangles used for difficult real crossings. All 192 ordinary validation cases are retained, and 48 black-pen keep-window variants are added. A 48-pixel window is selected from visible source-side ink without using the clean target; the same keep window is applied to both the reference and candidate. This tests the known source of some visible grey remnants. An initial attempt using the earlier high-tail toner estimate disabled all grey cleanup because dense handwriting contaminated the estimate; those records remain under `retained_window_initial_profile/`.

The revised estimator and 18 settings use only these **240 validation cases / 8 writers**. The settings combine a 0/1/1.5-pixel confidence halo, contrast margins 0.14/0.22 and toner halos 2.5/4/6 pixels. Eight settings satisfy the selection requirements. The selected setting is `h1p0_m22_w4p0`.

## Fixed selection requirements

A new candidate must leave fewer residual line pixels and strictly less newly lost weighted ink than the preceding boosted candidate. New core loss, faint-edge loss and total missing ink must not increase, both pooled and within each pen group. Absolute limits remain 0.025% cumulative new core loss on validation and 0.05% on audit, with 0.05%/0.10% within each pen group respectively. Newly retained line-only pixels must stay at or below 0.10% of all line-only pixels.

The selection favours a 5% preservation margin when a candidate offers one; none did, so the strongest removal among the strictly nonregressing candidates was frozen. The actual nonregression requirements were not relaxed. The selection, model and parsed inference hashes are saved before opening the new audit.

Core target ink is alpha >0.30. Weighted loss sums all positive target alpha, including faint contours. Faint edges are alpha in (0,0.30]. Loss is cumulative against the same original extraction, with recovery recorded separately. These measures have different denominators and cannot be added. Percentages apply to synthetic line-contact bands, not whole-page accuracy or guarantees for individual strokes.

## New paired audit

The audit has **432 cases from 15 writers excluded from training and validation**: 360 ordinary cases plus 72 corresponding keep-window variants for the three black-pen writers. There are 30 new 384 × 384 target crops, two per writer; their rectangles do not overlap targets from any earlier experiment, including the prior final audit and initial diagnostic crops. The same writers have been examined on other crops before, so this is not claimed to be a wholly untouched study holdout. The added variants are correlated cases from the same targets, not additional independent writers.

Every candidate is evaluated against the same reference on the same new cases. These percentages should not be compared directly with earlier reports that used different crops or a different case mix.

| Measure | Preceding boosted candidate | Selected refinement |
|---|---:|---:|
| Line-only pixels remaining | 34,898 / 4.60321% | **32,220 / 4.24997%** |
| Newly lost core target pixels | 267 / 0.03220% | **264 / 0.03183%** |
| Newly lost weighted ink | 0.04898% | **0.04815%** |
| Newly lost faint-edge pixels | 2,660 / 1.80162% | **2,619 / 1.77385%** |
| Total core target ink missing | 9.89863% | **9.89827%** |

The reduction is 2,678 remaining line pixels, 3 fewer newly lost core pixels and 41 fewer newly lost faint-edge pixels. Weighted new loss falls from 352.114 to 346.164 target-alpha units, a 1.69% relative reduction. Improvements in preservation are small but measured; previously missing handwriting is not assumed recovered.

| Scenario | Cases | Line residue: previous → new | Weighted new loss: previous → new |
|---|---:|---:|---:|
| Ordinary contacts | 360 | 3.12117% → 3.17184% | 0.04948% → 0.04871% |
| Protected keep windows | 72 | 11.47813% → 9.25123% | 0.04618% → 0.04502% |

The ordinary cases trade a little removal for edge preservation. The protected-window cases supply the larger removal gain. Both pen groups pass the separate loss checks. The audit confirms the frozen validation choice; it is not used to select another setting.

## Research interpretation and retained choice

The user supported keeping this version after viewing the comparison gallery. This is qualitative feedback; no formal independent expert annotation study is recorded. The selected settings and cleanup outputs remain unchanged.

The 432 cases come from 30 crops and 15 writers, with correlated synthetic variants. Preservation improves on 14 writers and is unchanged on one in the new weighted-loss measure. Lower line residue is concentrated in the three black-pen writers with keep-window cases; the other 12 retain slightly more frame ink alongside the protected stroke edges.

An additional exploratory paired bootstrap resamples the 15 writers 10,000 times (seed 20261206). Its 95% percentile range for relative line-residue reduction is **−2.11% to +14.04%**; for relative reduction in newly lost weighted ink it is **+1.06% to +2.18%**. These ranges describe writer-mixture sensitivity within this development audit. They do not account for adaptive development across rounds, establish an independent population estimate, or make the previously inspected writer pool an untouched test set. The line-removal point estimate should therefore be reported as a descriptive result on this stress-test mixture, with its targeted keep-window benefit.

A defensible thesis framing is a reproducible, preservation-focused, semi-automatic preprocessing pipeline tailored to these collection forms, supported by controlled comparisons and qualitative inspection. Broader generalization, novelty or state-of-the-art claims require additional evidence. Transparent limitations, experimental details and reproducibility follow the principles in the [NeurIPS reporting checklist](https://nips.cc/public/guides/PaperChecklist); the importance of separating development decisions from final evaluation is explained in [scikit-learn's evaluation guidance](https://scikit-learn.org/stable/common_pitfalls.html).

The underlying sensitivity counts and retained-choice note are in `research_interpretation.json` under the private experiment output folder. This analysis does not alter the selected model, thresholds, audit masks or production dataset.

## Completed actual-page and paragraph export

The selected review batch contains **200 page candidates and 400 paragraph views**. Relative to the preceding boosted candidate, it removes **197 additional pixels** and reinstates **10 existing original pixels**, for 187 net additional removals. Every additional deletion is independently verified to lie inside a black-pen manual keep rectangle. These real edit counts are not labelled handwriting-loss measurements.

Relative to production, 36 pages change and 164 are byte-identical copies. There are 2,258 deletions and the same 1,509 previously verified scan pixels retained again. Every edit map matches the pixel changes exactly. Retained RGB and mask values are unchanged, all earlier source recoveries remain pinned, reinstated RGB matches the original extraction, and dimensions are fixed. The production and preceding candidate files remain unchanged.

The paragraph batch preserves the existing anonymous IDs, cuts, 5100 × 2550 frames and placement. 43 paragraph views change, with 3,767 changed display pixels; 357 are byte-identical copies. All page edits are accounted for in those views. No retained-again point is outside the prior crop allowance, and there are no ambiguous or missing nearest-ink assignments. Runtime checks preserve every unaffected display pixel; independent checks verify sizes, IDs, change counts and linked assets.

Verification records include `source_checks.json`, `pixel_verification.json`, `page_pixel_checks.json`, `paragraph_export_verification.json` and `paragraph_independent_checks.json` in the private output folder.

## Reproduce

Requires the completed preceding context, multi-pass and four-method experiments, including the saved models and validation caches. From the Akshara repository root:

```powershell
python -B -u Research/Sinhala/src/experiments/box_line_precision.py
python -B -u Research/Sinhala/src/experiments/box_line_precision.py --stage export
```

The first command prepares targets, validates, audits and creates real-scan comparisons. Resume with `--stage prepare|validate|test|real|report`. The second exports all 200 page review copies only after the selected candidate passes the audit, then maps exact edits into 400 copies of the existing paragraph views. Existing sample IDs, cuts, dimensions and placement are preserved. The output remains separate from production.

Source checks verify the frozen validation/test/export inference, unchanged model weights and nonoverlapping audit rectangles. Pixel and paragraph checks accompany the completed local export. Opaque overlaps and the small remaining grey contours still need visual review; stronger cleanup is not silently applied.
