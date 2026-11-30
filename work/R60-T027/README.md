# work/R60-T027 — review evidence

> Review evidence for R60-T027 (Pratham Kumar, 2601010265). Remove this folder from a later upstream branch.

Run: `node tests/course/r60-t027.mjs` (or `npm run test:r60-t027`). Requires Node ≥ 18, `python3`, and `npx playwright install chromium`.

| File | What it is |
|---|---|
| `baseline.md` / `after.md` | Behaviour before the change, and what changed (with a before/after table) |
| `run-baseline.txt` / `results-baseline.json` | Original page: 12/14, exit 1 |
| `run-after.txt` / `results-after.json` | Changed page: 14/14, exit 0 |
| `run-negative-control.txt` / `results-negative-control.json` | Wrong expectation on purpose: exit 1 |
| `screenshots/baseline/`, `screenshots/after/` | 1280 px and 375 px views (review aid only) |

Each results JSON lists `scenario`, `check`, `input`, `expected`, `actual` and `pass` for every check, plus `toolVersions`.
