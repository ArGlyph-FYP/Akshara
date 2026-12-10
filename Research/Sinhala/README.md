# Akshara — Sinhala research

## Folders
- `data/01_raw` — original scans. Read-only; never edit.
- `data/02_intermediate` — registered pages, extracted handwriting (colour + ink masks), paragraph cuts, the private sample key.
- `data/03_processed` — paragraph images (what raters and the model see); accepted preprocessing output in `display_v3/`, with `display_v2/` retained unchanged.
- `data/04_annotations` — ratings and weak-region annotations.
- `data/05_final` — final dataset splits for training and evaluation.
- `templates/` — collection form template / box geometry.
- `notebooks/` — 01 preprocessing → 06 evaluation.
- `src/` — reusable code moved out of notebooks.
- `configs/` — pipeline settings (`display_v1`, `display_v2`, `display_v3`).
- `results/` — figures, tables, metrics.

## Preprocessing pipeline (notebooks/01_preprocessing)
01 data inspection → 02 page registration → 03 handwriting extraction → 04 paragraph segmentation → 05 text completeness → 06 quality control → 07 rating dataset export (08 batch run). The uniform-tone ink normalisation (formerly 04) is now `03_feature_extraction/01_ink_normalization` and is not used for the rating images.

Notebook 08 now provides the accepted `display_v3` batch export. It reuses the verified registration/extraction and accepted 200-page cleanup checkpoint, then renders all 400 paragraph canvases afresh from cleaned page RGB with the existing IDs, cuts and placement. The renderer is `src/preprocessing/export_display_v3.py`. All outputs are checked against the accepted review images. Notebook 07's rating-cohort release remains separate and requires completeness/QC results for the chosen display version.

Notebooks `09_box_line_removal_experiment`, `10_box_line_context_experiment`, `11_box_line_multipass_experiment` and `12_box_line_four_experiments` provide isolated border-cleanup comparisons. They cover local pixel classifiers, protected multi-pass cleanup, local safety vetoes, boosted residuals, toner contrast and graph cuts. Their comparison outputs remain under `data/02_intermediate/experiments/`, leaving earlier extractions and paragraph images unchanged. The selected notebook-13 page checkpoint is now consumed by notebook 08's explicit `display_v3` export; other comparison candidates remain separate. Findings are under `results/box_line_experiment_2026-12-06/`, `results/box_line_context_2026-12-06/`, `results/box_line_multipass_2026-12-06/` and `results/box_line_four_2026-12-06/`.

Notebook `13_box_line_precision_experiment` tests confidence protection and grey-line cleanup inside manually protected areas. Its selected candidate must reduce line residue and weighted ink loss without increasing the measured core, faint-edge or total loss, pooled or within either pen group. It includes explicit keep-window stress cases alongside the ordinary cases. Source and findings are under `src/experiments/box_line_precision.py` and `results/box_line_precision_2026-12-06/`; all review images remain isolated under `data/02_intermediate/experiments/`.

Notebook 05 checks each paragraph against the printed passage (`templates/passage_form_v10.json`). It uses the ink ratio between a writer's two paragraphs, and Google Cloud Vision OCR lined up letter by letter with the passage; a person decides every flagged case. It is the only step that sends data outside: the anonymised paragraph images. Keep the Vision API key (or any credential) outside the repo.

## Accepted preprocessing export (display_v3)

- 200 source pages produce 400 paragraph PNGs under `data/03_processed/display_v3/paragraphs/`.
- Accepted precision border cleanup, existing anonymous IDs and paragraph cuts, 5100 × 2550 frames, original pixel scale, source colour and placement.
- Fresh rendering from page images; the preceding paragraph images serve only as equality checks. All 400 outputs match the accepted review copies pixel for pixel.
- `manifest.csv` contains sample IDs only; `checksums.csv`, `config.json` and `verification.json` support reproducibility. The private participant mapping and source lineage stay under `data/02_intermediate/`.
- Original scans, `display_v2`, accepted page images and earlier experiments remain unchanged. No new global tone, colour, slant, scale or stroke normalization is applied.

Run from the repository root:

```powershell
python -B -u Research/Sinhala/src/preprocessing/export_display_v3.py
```

The private writer-named working copy is `data/paragraph-images/`: the Registry upload set. Files are named by the participant's SI code (`SI-004-1.png` / `SI-004-2.png`), not the `SIN_xxx` scan-order number, because the Registry reads the writer from the file name. Each file is the display_v3 PNG with a 600 dpi tag added; pixels are unchanged. Refresh it with `python -B -u Research/Sinhala/src/preprocessing/export_writer_paragraphs.py`. The utility maps SIN → SI through `data/01_raw/trace_index.csv` (with the three "? (check)" codes resolved in the script), backs up the complete current folder under `data/02_intermediate/exports/`, checks pixels and dpi for all 400 files, and adds `si_code` and `filename` columns to the folder's `sample_key.csv`; the anonymous display_v3 set remains unchanged.

The original pipeline notebooks reproduce `display_v2`; the accepted cleanup and batch export produce `display_v3`. Bind completeness/QC decisions to the selected display version before the rating-cohort export.

## Display rules (display_v2, retained previous version)
- Normalise: page registration, box and printed-text removal, white background, fixed display frame, no participant code.
- Keep the handwriting as written, **in its original colour**, including writing outside the box. No tone or colour change, no hard binarisation, deskewing lines, slant/size fixes, resizing, stroke thickening/thinning, or removal of crossings-out.
- Black ink on black print can't be separated reliably: such places are flagged for manual verification, never reconstructed.
- Freeze the version before the rating pilot (`FREEZE = True` in notebook 04); pilot and main study use the same version.

## Display rules (display_v1, superseded)
- As above, but soft-black ink (one tone for every pen) and a crop at the box frame, which cut off writing outside the box.

## Raw data notes (data/01_raw)
- 200 selected writers, `SIN_001.png` … `SIN_200.png`, numbered in original scan order. Read-only; originals in `Data Collection/Sinhala-Scans` unchanged.
- `data/01_raw/trace_index.csv` links each file back to its original scan in `Data Collection/Sinhala-Scans` (SI code, original file name, scan date, flags).
- 30 of the 230 scans are excluded; the list and reasons are in `Data Collection/Akshara_Sinhala_Passage_Completeness.xlsx`.
- SIN_013 = SI-016 (IMG_20261107_0015) and SIN_014 = SI-015 (IMG_20261107_0016): scanned out of order, matched by the code written on the page.
- SIN_073 is the participant-corrected rescan of SI-083 (IMG_20261205_0083); it supersedes IMG_20261119_0083.
- The previous run on the 220 old `SI-xxx` files is kept in `data/_archive_220_v1` (its `02_intermediate` and `03_processed`).
