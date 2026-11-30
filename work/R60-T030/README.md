# work/R60-T030 — review evidence

> Review evidence for R60-T030 (Pratham Kumar, 2601010265). Remove this folder from a later upstream branch.

Run: `node tests/course/r60-t030.mjs` (or `npm run test:r60-t030`). Requires Node ≥ 18, `python3`, and `npx playwright install chromium`.

| File | What it is |
|---|---|
| `baseline.md` / `after.md` | Main behaviour, the bug found, the fixture mutations, and what changed |
| `run-baseline.txt` / `results-baseline.json` | Original page: 32/36, exit 1 |
| `run-after.txt` / `results-after.json` | Changed page: 36/36, exit 0 |
| `run-negative-control.txt` / `results-negative-control.json` | Wrong expectation on purpose: exit 1 |
| `screenshots/` | Game screen at 1280 px and 375 px (review aid only) |
