# R60-T043 — Empty and Error States

**Student:** Ankit Kumar (2601010039)  
**Page:** `public/fake-hacker-terminal/index.html`  
**Task type:** Empty and error states

## Baseline

Controls present:
- `#output` — Terminal output `<div>` (pre-populated with welcome message)
- `#commandInput` — Text input for entering terminal commands

**Baseline behavior:**  
Page loads with two welcome `<p>` tags in `#output`. Submitting `help` lists available commands.

## Changes Made

- Added `tests/course/r60-t043.mjs` — Playwright test for empty input, unknown command, and recovery

## Test Coverage

| Check | Result |
|---|---|
| `#output` has welcome text on load | ✓ |
| `#commandInput` is `<input>` | ✓ |
| `#commandInput` keyboard reachable | ✓ |
| No crash on empty Enter | ✓ |
| No uncaught errors after empty input | ✓ |
| Output non-empty after unknown command | ✓ |
| No errors after unknown command | ✓ |
| Output grows after `help` command (recovery) | ✓ |
| No errors after valid command | ✓ |

## Tool Versions

- Node.js: v26.13.1
- Playwright: latest
- Browser: Chromium (headless)

## Run

```bash
node tests/course/r60-t043.mjs
```
