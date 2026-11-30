# R60-T044 — DOM Lifecycle Checks (Repeat Initialization)

**Student:** Ankit Kumar (2601010039)  
**Page:** `public/dictionary-app/index.html`  
**Task type:** DOM lifecycle checks

## Baseline

Controls present:
- `#sidebar` — Aside panel containing favourites and history lists
- `#sidebarClose` — Close button inside sidebar
- `#favouritesList` — Unordered list of favourite words
- `#historyList` — Unordered list of search history

**Baseline behavior:**  
Sidebar opens/closes via `#sidebarToggle`. Lists start empty with placeholder `<li>` items. However, `.app-wrapper` had `z-index: 1`, creating a stacking context that trapped `.sidebar` (`z-index: 200`) underneath `.sidebar-overlay` (`z-index: 190`), intercepting pointer events on `#sidebarClose`.

## Changes Made

- Removed `z-index: 1` from `.app-wrapper` in `public/dictionary-app/styles.css` so `.sidebar` (`z-index: 200`) renders above `.sidebar-overlay` (`z-index: 190`) and `#sidebarClose` is clickable.
- Added `tests/course/r60-t044.mjs` — Playwright repeat-initialization test

## Test Coverage

| Check | Result |
|---|---|
| All 4 elements exist in DOM | ✓ |
| Sidebar opens on toggle click | ✓ |
| Sidebar closes on sidebarClose click | ✓ |
| `#favouritesList` count unchanged after 2 cycles | ✓ |
| `#historyList` count unchanged after 2 cycles | ✓ |
| Exactly 1 `#sidebar` in DOM | ✓ |
| Exactly 1 `#sidebarClose` in DOM | ✓ |
| No uncaught JS errors | ✓ |

## Tool Versions

- Node.js: v26.13.1
- Playwright: latest
- Browser: Chromium (headless)

## Run

```bash
node tests/course/r60-t044.mjs
```
