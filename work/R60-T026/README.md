# work/R60-T026 — review evidence

> This folder is review evidence for task R60-T026 (Pratham Kumar, 2601010265) and should be removed from a later upstream branch.

## Run the check

```bash
npm install            # installs the playwright devDependency
npx playwright install chromium
node tests/course/r60-t026.mjs        # or: npm run test:r60-t026
```

Requires Node ≥ 18 and `python3` (used for the documented `python3 -m http.server`). The exit code is `0` only when every check passes.

## Files

| File | What it is |
|---|---|
| `baseline.md` | Feature identification and behaviour before the change |
| `after.md` | What changed, a before/after table, and tool versions |
| `run-baseline.txt` / `results-baseline.json` | Check run against the original page (25/38, exit 1) |
| `run-after.txt` / `results-after.json` | Check run against the changed page (38/38, exit 0) |
| `run-negative-control.txt` / `results-negative-control.json` | `R60_NEGATIVE_CONTROL=1` run that proves a failed assertion exits 1 |
| `screenshots/baseline/`, `screenshots/after/` | Calculator with the history panel open, per scenario (review aid only; the assertions decide pass/fail) |

Each `results-*.json` records, for every check: `scenario`, `check`, `input`, `expected`, `actual`, `pass`. It also records `toolVersions`.
