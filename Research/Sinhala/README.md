# Akshara — Sinhala research

## Folders
- `data/01_raw` — original scans. Read-only; never edit.
- `data/02_intermediate` — registered pages, extracted handwriting (colour + ink masks), paragraph cuts, the private sample key.
- `data/03_processed` — paragraph images (what raters and the model see); current version in `display_v2/`.
- `data/04_annotations` — ratings and weak-region annotations.
- `data/05_final` — final dataset splits for training and evaluation.
- `templates/` — collection form template / box geometry.
- `notebooks/` — 01 preprocessing → 06 evaluation.
- `src/` — reusable code moved out of notebooks.
- `configs/` — pipeline settings (`display_v1`, `display_v2`).
- `results/` — figures, tables, metrics.

## Preprocessing pipeline (notebooks/01_preprocessing)
01 data inspection → 02 page registration → 03 handwriting extraction → 04 paragraph segmentation → 05 text completeness → 06 quality control → 07 rating dataset export (08 batch run). The uniform-tone ink normalisation (formerly 04) is now `03_feature_extraction/01_ink_normalization` and is not used for the rating images.

Notebook 05 checks each paragraph against the printed passage (`templates/passage_form_v10.json`). It uses the ink ratio between a writer's two paragraphs, and Google Cloud Vision OCR lined up letter by letter with the passage; a person decides every flagged case. It is the only step that sends data outside: the anonymised paragraph images. Keep the Vision API key (or any credential) outside the repo.

## Display rules (display_v2, current)
- Normalise: page registration, box and printed-text removal, white background, fixed display frame, no participant code.
- Keep the handwriting as written, **in its original colour**, including writing outside the box. No tone or colour change, no hard binarisation, deskewing lines, slant/size fixes, resizing, stroke thickening/thinning, or removal of crossings-out.
- Black ink on black print can't be separated reliably: such places are flagged for manual verification, never reconstructed.
- Freeze the version before the rating pilot (`FREEZE = True` in notebook 04); pilot and main study use the same version.

## Display rules (display_v1, superseded)
- As above, but soft-black ink (one tone for every pen) and a crop at the box frame, which cut off writing outside the box.

## Raw data notes (data/01_raw)
- 230 scans copied from `Data Collection/Sinhala-Scans`, renamed `SI-001.png` … `SI-230.png` in scan order. Originals unchanged.
- SI-221 … SI-230 (IMG_20261204_0221 … 0230): added 4 Dec; code box on each page checked and matches the file name.
- SI-015 / SI-016: scanned out of order; named by the code written on the page (SI-015 = IMG_20261107_0016, SI-016 = IMG_20261107_0015).
- SI-079 (IMG_20261119_0079): code box was blank; page rescanned and replaced on 27 Nov. Resolved.
- SI-115 (IMG_20261120_0115): code box read "118" (SI-118 is a different writer); checked and fixed on 27 Nov. Resolved.
