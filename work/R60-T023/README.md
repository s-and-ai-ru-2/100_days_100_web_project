# R60-T023 evidence: empty/error display, `public/Cricket-Scorecard`

Task-only evidence. Remove `work/R60-T023/` from any later upstream branch.

## Inputs

- Page: `public/Cricket-Scorecard/index.html`. Anchors: `#toggleTheme`, `#searchInput`, `#live-matches`, `#upcoming-matches`.
- Check: `node tests/course/r60-t023.mjs` (Chromium, 1280×800, `en-US`, UTC)
- Fixtures:
  - mock data plus a search with no match (`zzzz`) and a partial match (`india`)
  - API mode (`window.CRICKET_CONFIG = { useMockData: false, apiKey: 'test-key' }`) with `api.cricapi.com` answering **HTTP 500**, then the restored fixture `tests/course/fixtures/r60-t023/current-matches.json`
  - API mode with `tests/course/fixtures/r60-t023/empty.json` (`data: []`)
  - a search typed while mock data is still loading (about 800 ms)
- The real API is never contacted; any other external request fails the test.
- Tool versions: see `versions.txt`

## Expected vs actual

| Fixture | Expected | Baseline (before) | After |
| --- | --- | --- | --- |
| Search `zzzz` | Each section says there are no matches | ✗ all three sections went blank with no message | ✓ `No matches for "zzzz".` (`role=status`) |
| Search `india` | Only the empty section shows the message | ✗ | ✓ |
| Clear search | All 9 cards back, messages removed | ✓ cards back | ✓ |
| API 500 | Error alert with a way to retry | ✗ red text only, no retry. **Recent Matches stuck on "Loading recent matches…"** (see `baseline-probe.txt`) | ✓ `role=alert` plus a "Try again" button; recent results still render |
| Restored fixture plus "Try again" | Recovers without reloading | ✗ no retry control | ✓ fixture cards render; no new errors |
| API `data: []` | "No live / upcoming" messages | ✓ but only reachable by editing the source | ✓ |
| Search typed during loading | Filter applied when cards arrive | ✗ all 9 cards shown while the box said `australia` | ✓ |
| Uncaught errors | None | ✓ | ✓ (only the handled `Failed to fetch data` and the 500 resource log, which are expected and allow-listed) |

Totals: baseline **9 passed / 6 failed (exit 1)**, after **15 passed / 0 failed (exit 0)**. In the baseline run the API-mode checks fail partly because the original page had no way to select API mode without editing `script.js`. `baseline-probe.txt` records the original behaviour with that constant rewritten.

## Change summary

- `script.js`
  - `window.CRICKET_CONFIG` can override `apiKey` and `useMockData`. Defaults are unchanged: mock data, placeholder key.
  - `fetchMatches()` shows the loading state on every call.
  - The error path shows a `role=alert` message with a "Try again" button in live and upcoming, and still renders the local recent results.
  - Search now adds or removes a per-section "No matches" message.
  - The current search is re-applied after every render.
- `style.css`: styles for `.state-message`, `.state-error` and `.retry-btn` that work in both themes.
