# Count check for A6a / A6b / A6c / A8a (5 Dec 2026)

Question: how many spacing / slant "breaks" does an ordinary paragraph have, and do the rubric's count levels
(0 / 1–2 / 3–5 / 6+) fit the real data?

Data: 100 paragraph images (writers SIN_001, 005, 009 … 197; both passages) from `data/paragraph-images`.

Method (`breaks.py`, proxy measures, judged against each writer's own rhythm):
- ink mask (darkest channel, Otsu), 300 dpi, deskew, lines by chaining components;
- gaps between ink blobs on each line; the largest (words − lines) gaps are taken as word gaps;
- A6b: word gap ≥ a × writer's median word gap (too wide) or ≤ b × median (run together);
- A6a: letter gap ≥ c × median word gap (word looks split). Touching letters are NOT measured;
- A6c: line pairs touching, or line pitch off the writer's median by more than p;
- A8a: per-word shear-angle slant. NOT reliable on round Sinhala letters (neat writers show ±45° swings) — ignore.

`overlay.py` draws lines, words and flags for checking by eye. `breaks_per_paragraph.csv` has the default-threshold counts.

Limitations: no human labels yet; some line-assignment errors on dense / wavy writing; thresholds are the analyst's.
