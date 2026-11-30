# work/R60-T029 — review evidence

> Review evidence for R60-T029 (Pratham Kumar, 2601010265). Remove this folder from a later upstream branch.

Run: `node tests/course/r60-t029.mjs` (or `npm run test:r60-t029`). Requires Node ≥ 18, `python3`, and `npx playwright install chromium`.

| File | What it is |
|---|---|
| `baseline.md` / `after.md` | Behaviour before the change, and what changed |
| `run-baseline.txt` / `results-baseline.json` | Original page: 52/60, exit 1 |
| `run-after.txt` / `results-after.json` | Changed page: 60/60, exit 0 |
| `run-negative-control.txt` / `results-negative-control.json` | Wrong expectation on purpose: exit 1 |
| `screenshots/` | Focused hologram button per motion setting and width (review aid only) |
