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
- `notebooks/01_preprocessing/` — the steps as Jupyter notebooks, named as in Sinhala: 01 data inspection →
  02 page registration → 03 handwriting extraction → 04 paragraph segmentation → 06 quality control.
- `src/common.py` — paths and helpers the notebooks share.
- `configs/display_v2.json` — the display settings (written by step 04).

## Adding scans
1. Copy each scan into `data/01_raw` as `TA_<number>.png`, the number being the one written on the form
   (three digits: `TA_016.png`), and add a row to `data/01_raw/trace_index.csv`.
2. Run notebooks 01 → 04 in order, cell by cell in Jupyter or VS Code (each skips pages it has already done where
   it can; set `REDO = True` in 02 or 03 after changing a setting). Or run them all from `notebooks/01_preprocessing`:
   ```
   jupyter nbconvert --to notebook --execute --inplace 01_data_inspection.ipynb 02_page_registration.ipynb 03_handwriting_extraction.ipynb 04_paragraph_segmentation.ipynb
   ```
3. Look at the review sheets each step writes (below). Fix a wrong result with the step's hand settings
   (`REF_OVERRIDE`, `KEEP_BAND`, `KEEP_BLOBS`, `PRIVACY`, `BLANK`, `SPLIT_CHOICE`, `STRAY_DECISION`) and rerun from that step.
4. Run notebook 06 and check the pages it lists against the scans (below).
5. Upload `data/03_processed/display_v2/paragraphs/*.png` in the Registry: Datasets → the Tamil dataset → Upload images.

| Step | What to look at |
|---|---|
| 01 inspect | `01_inspection/review/contact_sheet.png`: every page found a layout (A, B or C) |
| 02 register | `02_registered/review/overlay_*.png`: the print is grey/black, not red/cyan fringes |
| 03 extract | `03_handwriting/review/compare_*.jpg`: scan vs extraction; no print or box line left, no stroke lost, no name or signature |
| 04 split | `04_paragraphs/review/cuts_*.png` and `split_contact_sheet.png`: the cut runs between the two paragraphs; `final_images.png` |
| 06 quality control | `06_quality_control/qc_review.csv`: every page flagged in 03 or 04, plus a random 10% of the rest, checked against the scan with the Sinhala acceptance checklist; fill each column with `ok` or `problem` |

## Form layouts (first 15 scans, 5 Dec 2026)
| Layout | What it is | Pages |
|---|---|---|
| A | the form at full size | TA_001, 002, 004–009, 014 |
| B | the same form printed ~14% smaller | TA_003, 010, 011, 012 |
| C | another version: passage lines break at other words, taller box | TA_013, 015 |

**200-page set (10-11 Dec 2026 scans):** A 36, B 5, C 130, and two more printings: **D** = layout C printed ~3.5%
larger (21 pages: TA_035, 081, 082, 084, 086, 103, 105-107, 113, 114, 162-164, 181, 183-186, 189, 190) and **E** = a
photocopy of layout A with the lines squashed ~5-9% top to bottom and a taller box (8 pages: TA_110-112, 115,
117-119, 121). The box line
is much lighter on these scans, so step 01 now decides the layout by matching the printed text against one seed page
per layout at scale 1 (a page that matches no seed starts a new layout letter), step 02 takes as reference a page whose
box line was found, and step 03 finds the bottom box line at < 235 instead of < 200 (it had taken the footer row).
Final run on the 200 pages (11 Dec 2026): ~40 scans (mostly TA_191-238) are squashed ~0.5%, so their bottom line
sits ~20 px off the reference; step 03 now centres its bottom-line search on each page's own line. Layout E's faint
left box line is at x ~280, not at the writers' margin (`REF_SIDE`). Print specks under the box were dropped by hand
(04 `STRAY_DECISION`, 03 `BLANK`), each checked against the scan.
On 5 pages (TA_082, 124, 180, 207, 228) paragraph 1's last word, "நனைந்திருந்தன", or its end sat alone on a short line,
and the cut put it in paragraph 2 (12 Dec 2026). `SPLIT_CHOICE` now also takes a cut drawn by hand (a list of (x, y)
points on the 03 canvas); those 5 pages use one. To find more: a paragraph 2 whose first line is short and set apart by
a gap much bigger than its line spacing.

A page is only aligned to a page of its own layout (aligning across layouts would resize the handwriting). A new
printing needs a new rule in notebook 01 (`layout()`).

## Display rules (display_v2)
- Page registration, box and printed-text removal, white background, fixed display frame, no participant code.
- Handwriting kept as written, **in its original colour**, including writing outside the box. No tone or colour
  change, no binarisation, deskewing, slant/size fixes, resizing, stroke thickening/thinning, or removal of crossings-out.
- Black ink on black print can't be separated reliably: such places are flagged for manual checking, never reconstructed.

Not done yet for Tamil:
- Notebook 05 (text completeness against the printed passage). It needs the Tamil passage typed out with each
  layout's line breaks (Sinhala: `templates/passage_form_v10.json`); its OCR part needs a Google Cloud Vision key kept
  outside the repo.
- The Sinhala display_v3 border cleanup (notebooks 09-13, trained on Sinhala pages). Tamil is still display_v2.
