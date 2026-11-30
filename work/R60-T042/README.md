# R60-T042 — Responsive Layout Checks

**Student:** Ankit Kumar (2601010039)  
**Page:** `public/boardgame-companion/index.html`  
**Task type:** Responsive-layout checks

## Baseline

Controls present:
- `#player1-card` — Player 1 score card container
- `#p1-score` — Player 1 numeric score display (`<p>`)
- `#player2-card` — Player 2 score card container
- `#p2-score` — Player 2 numeric score display (`<p>`)

**Baseline behavior:**  
Page uses a flex scoreboard layout. At 360×800 (mobile) the cards stack vertically. At 1280×800 they sit side by side. No unintended horizontal overflow observed in baseline.

## Changes Made

- Added `tests/course/r60-t042.mjs` — Playwright responsive layout test at 360×800 and 1280×800

## Test Coverage

| Check | 360×800 | 1280×800 |
|---|---|---|
| No horizontal overflow | ✓ | ✓ |
| All 4 cards/scores visible | ✓ | ✓ |
| Positive element width | ✓ | ✓ |
| Elements within viewport | ✓ | ✓ |
| Scores are numeric | ✓ | ✓ |
| No uncaught JS errors | ✓ | ✓ |

## Tool Versions

- Node.js: v26.13.1
- Playwright: latest
- Browser: Chromium (headless)

## Run

```bash
node tests/course/r60-t042.mjs
```
