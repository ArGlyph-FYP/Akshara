# Akshara — Tamil research

Turns the scanned Tamil handwriting pages into the paragraph images the Registry takes: two per writer,
`TA-001-1.png` (paragraph 1, upper) and `TA-001-2.png` (paragraph 2, lower), 5100 × 2550 px at 600 dpi.
The method is the Sinhala one (`Research/Sinhala/notebooks/01_preprocessing`, display_v2); what differs for the
Tamil form is written at the top of each step and next to the setting that changes.

## Folders
- `data/01_raw` — original scans renamed `TA_001.png …`. Read-only. `trace_index.csv` links each to its original
  file name and the number written on the form ("SI - 001" on the form = TA_001 here). Not pushed (`data/` is git-ignored).
- `data/02_intermediate` — inspection, registered pages, extracted handwriting (colour + ink masks), cuts, review sheets.
- `data/03_processed/display_v2/paragraphs` — the final images to upload, plus `manifest.csv`.
- `pipeline/` — the four steps, plain Python with `# %%` cells (run in a terminal, or cell by cell in VS Code / Jupyter).
- `configs/display_v2.json` — the display settings (written by step 04).

## Adding scans
1. Copy each scan into `data/01_raw` as `TA_<number>.png`, the number being the one written on the form
   (three digits: `TA_016.png`), and add a row to `data/01_raw/trace_index.csv`.
2. Run the steps in order from `pipeline/` (each skips pages it has already done where it can):
   ```
   python 01_inspect.py
   python 02_register.py
   python 03_extract.py
   python 04_split.py
   ```
3. Look at the review sheets each step writes (below). Fix a wrong result with the step's hand settings
   (`REF_OVERRIDE`, `KEEP_BAND`, `KEEP_BLOBS`, `PRIVACY`, `SPLIT_CHOICE`, `STRAY_DECISION`) and rerun from that step.
4. Upload `data/03_processed/display_v2/paragraphs/*.png` in the Registry: Datasets → the Tamil dataset → Upload images.

| Step | What to look at |
|---|---|
| 01 inspect | `01_inspection/review/contact_sheet.png`: every page found a layout (A, B or C) |
| 02 register | `02_registered/review/overlay_*.png`: the print is grey/black, not red/cyan fringes |
| 03 extract | `03_handwriting/review/compare_*.jpg`: scan vs extraction; no print or box line left, no stroke lost, no name or signature |
| 04 split | `04_paragraphs/review/cuts_*.png` and `split_contact_sheet.png`: the cut runs between the two paragraphs; `final_images.png` |

## Form layouts (first 15 scans, 5 Dec 2026)
| Layout | What it is | Pages |
|---|---|---|
| A | the form at full size | TA_001, 002, 004–009, 014 |
| B | the same form printed ~14% smaller | TA_003, 010, 011, 012 |
| C | another version: passage lines break at other words, taller box | TA_013, 015 |

A page is only aligned to a page of its own layout (aligning across layouts would resize the handwriting). A new
printing needs a new rule in `01_inspect.py` (`layout()`).

## Display rules (display_v2)
- Page registration, box and printed-text removal, white background, fixed display frame, no participant code.
- Handwriting kept as written, **in its original colour**, including writing outside the box. No tone or colour
  change, no binarisation, deskewing, slant/size fixes, resizing, stroke thickening/thinning, or removal of crossings-out.
- Black ink on black print can't be separated reliably: such places are flagged for manual checking, never reconstructed.

Not done yet for Tamil: the Sinhala notebooks 05 (text completeness against the printed passage) and 06 (quality
control against the original scans).
