# R60-T045 — Deterministic Browser Fixtures

**Student:** Ankit Kumar (2601010039)  
**Page:** `public/the_cube/index.html`  
**Task type:** Deterministic browser fixtures

## Baseline

Controls present:
- Multiple `<button>` elements (stats, prefs, back, theme, reset)
- External dependency: `https://cdnjs.cloudflare.com/ajax/libs/three.js/95/three.min.js`
- No external clock/random sources beyond Three.js rendering

**Baseline behavior:**  
Page is a 3D Rubik's Cube game using Three.js. It renders `.ui` with settings panels and stat trackers.

## Fixtures Applied

| Source of non-determinism | Fix applied |
|---|---|
| `Math.random()` | Overridden with deterministic seeded PRNG via `addInitScript` |
| `Date.now()` | Frozen to `2024-01-01T00:00:00Z` |
| External Three.js CDN | Stubbed with empty JS `/* stub */` via `ctx.route()` |
| External fonts/images | Blocked and stubbed |
| Viewport | Locked to 1280×800 in both contexts |

## Changes Made

- Added `tests/course/r60-t045.mjs` — Playwright deterministic fixture test (2 fresh contexts)

## Test Coverage

| Check | Context 1 | Context 2 |
|---|---|---|
| `.ui` element exists | ✓ | ✓ |
| Button count matches | ✓ | ✓ |
| Title text identical | ✓ | ✓ |
| Stats count matches | ✓ | ✓ |
| Body child count matches | ✓ | ✓ |
| No uncaught JS errors | ✓ | ✓ |

## Tool Versions

- Node.js: v26.13.1
- Playwright: latest
- Browser: Chromium (headless)

## Run

```bash
node tests/course/r60-t045.mjs
```
