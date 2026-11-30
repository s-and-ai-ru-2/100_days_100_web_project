# work/R60-T028 — review evidence

> Review evidence for R60-T028 (Pratham Kumar, 2601010265). Remove this folder from a later upstream branch.

Run: `node tests/course/r60-t028.mjs` (or `npm run test:r60-t028`). Requires Node ≥ 18, `python3`, and `npx playwright install chromium`.

| File | What it is |
|---|---|
| `baseline.md` / `after.md` | Trace and behaviour before the change, and what changed |
| `run-baseline.txt` / `results-baseline.json` | Before (companion missing): 7/13, exit 1 |
| `run-after.txt` / `results-after.json` | After: 25/25, exit 0 |
| `run-negative-control.txt` / `results-negative-control.json` | Wrong expectation on purpose: exit 1 |
| `run-unsafe-innerHTML-mutation.txt` / `results-unsafe-innerHTML-mutation.json` | Temporary `innerHTML` mutation: injection detected, exit 1 |
| `screenshots/` | Portfolio project grid and companion cards (review aid only) |
