# Additional box-line removal methods — 6 December 2026

Learning the local pixel context provides a much larger improvement than the first profile-only experiment. It removes substantial parts of the black bars inside blue loops on SIN_009 and SIN_014. On real black-on-black contacts it can still delete genuine strokes; allowing original scan pixels back can also reintroduce printed specks. These are experimental candidates, not accepted rating images.

## Review and reproduction

- Notebook: `../../notebooks/01_preprocessing/10_box_line_context_experiment.ipynb`.
- Main source: `../../src/experiments/box_line_context.py`.
- Selective packaging: `../../src/experiments/box_line_selective.py`.
- Full model report: `../../data/02_intermediate/experiments/box_lines_context_2026-12-06/index.html`.
- Conservative mixed candidate and overview: `../../data/02_intermediate/experiments/box_lines_context_2026-12-06/selective/index.html`.

From the Akshara repository root:

```powershell
python -B -u Research/Sinhala/src/experiments/box_line_context.py
python -B -u Research/Sinhala/src/experiments/box_line_selective.py
```

The main experiment supports `--stage prepare|train|validate|test|real|report` to resume completed stages. Existing targets, the saved local model and validation-selected thresholds are reused by later stages. Outputs and handwritten examples stay in ignored `data/02_intermediate/experiments/`; no production scan, extraction, paragraph, ID or display setting is overwritten.

Notebook 09's completed outputs are a prerequisite: this experiment reuses its scanned border patterns, and the selective candidate reuses its black-page profile copies.

## Methods

1. **Run length:** preserve coloured ink; distinguish normal-to-frame ink runs from the typical printed line width. Reduces residue but causes more damage than the learned guard.
2. **Learned guard:** an Extra Trees pixel classifier uses local intensity/colour patches, neighbourhood averages and run statistics. It deletes low-confidence pixels from the existing extraction, retaining exact original RGB elsewhere.
3. **Learned balanced:** the same model can additionally retain original corrected scan pixels removed by the current eraser. It does not generate pixels, reconstruct hidden ink colour, or repaint strokes. Some retained pixels can be print.
4. **Selective candidate:** learned guard on blue-pen pages, the earlier profile method on black-pen pages. This avoids the observed black-on-black failures of the learned variants while improving the dominant blue-pen group.

The selective routing rule was designed after inspecting real results. Its combined score is exploratory, not a new blind model-selection result. Neither routing nor model thresholds were fitted to the final test labels.

## Training and evaluation

The model uses 249,600 sampled labelled pixels and 120 features from 624 synthetic training cases / 26 writers. The 80-tree model has no writer ID, absolute page position, transcription, language model or character recognition. It runs locally with scikit-learn; no handwriting is uploaded.

192 cases / 8 different validation writers select thresholds. The deletion-only guard uses 0.4; the balanced setting uses 0.7. They were frozen before evaluating the final 216 cases / 9 writers. The final test includes six previously unused blue target writers and the three black target writers SIN_027, SIN_062 and SIN_199, which are excluded from model training and validation.

Each case starts with an intact interior handwriting crop, then adds a real scanned A/B/C border pattern. Orientation, opacity, thickness, slight slope and two overlap compositing models vary. Known targets allow separate counting of new damage, recovered handwriting, and remaining line-only pixels. The targets come from the current extraction's interior, not newly annotated raw scans.

Pooled measurements on the same 216 final test cases:

| Method | Line-only pixels remaining | Handwriting lost inside band | New damage vs current | Recovered vs current |
|---|---:|---:|---:|---:|
| Current eraser | 10.213% | 14.610% | 0% | 0% |
| Earlier profile | 9.641% | 14.629% | 0.019% | 0% |
| Run length | 3.097% | 17.547% | 2.937% | 0% |
| Learned guard | 1.340% | 14.702% | 0.092% | 0% |
| Learned balanced | 0.651% | 1.631% | 0.493% | 13.472% |
| Selective candidate (exploratory) | 4.141% | 14.657% | 0.047% | 0% |

The learned guard removes 86.9% of the line pixels left by the current eraser. The balanced variant removes 93.6%, but combines 1,994 newly lost handwriting pixels with 54,521 recovered ones; reporting only its net loss would hide this new damage. Its black-pen new-damage rate is 1.042%, slightly above the 1% per-pen validation-selection bound. The selective candidate removes 59.5% of remaining line pixels and causes 0.047 percentage points of new damage within the tested bands.

All percentages concern narrow synthetic contact bands, **not** all handwriting on real pages. The synthetic baseline is the notebook's line-erasure function without page-specific manual exceptions or the rest of the extraction pipeline. Synthetic-to-real transfer is imperfect, as the real failure examples demonstrate.

## Real results and candidate files

All three new methods were run on the same 34 real difficult/control pages, producing 90 contact comparisons and full-size page/mask copies. The learned guard deletes 3,232 display pixels. The balanced model deletes 4,848 and retains 2,988 original scan pixels that the baseline removed. These are edit counts, not real handwriting-loss ground truth.

- SIN_009 / SIN_014: much of the vertical bar inside the blue loops is removed by the learned guard. Dark print mixed with the actual stroke remains.
- SIN_002: the guard largely retains the opaque crossing patches; the balanced setting can add small frame specks.
- SIN_007: the learned variants can cut the black stroke that follows the frame. The selective candidate keeps the earlier profile output here.
- SIN_133: the selective candidate uses the earlier profile result, which removes obvious grey spurs.
- Other black/grey contact contours and the ambiguous SIN_160 extension still need manual review.

The conservative mixed candidate is under `selective/colour/`, its soft masks under `selective/masks/`, and exact removed-pixel maps under `selective/deletion_maps/`. `selective/sources.json` records the method chosen for each page. It is deletion-only and paints no strokes.

The first-round dataset and all 1,203 monitored production files (raw, registered, extracted colour/masks, paragraph images and selected logs/configuration) retain their original sizes and modification times. Per-strip assertions check unchanged outside-band masks, exact retained RGB and privacy preservation. The selective packager independently checks exact deletion maps and retained RGB for all 34 selected page copies. Model provenance, writer splits, validation sweeps, test measurements and evaluated source snapshots are saved with the reports.

Independent checks confirmed that all 2,988 restored pixels on 22 balanced-model pages exactly match the corrected registered scan RGB; no colours were invented. Report assets, JavaScript syntax, notebook code and consistency of the model source across all stages were checked. Runtime package versions and check records accompany the report. These checks verify implementation and provenance, not whether an ambiguous real pixel is handwriting.

The next adoption decision should review every changed real contact, especially black/grey writing, frame-following strokes, fine edges and detached marks. These results support further work on the learned guard, with explicit fallback for ambiguous opaque overlaps; they do not establish perfect removal.
