# R60-T024 evidence: repeat initialization, `public/minimalist-kanban-board`

Task-only evidence. Remove `work/R60-T024/` from any later upstream branch.

## Inputs

- Page: `public/minimalist-kanban-board/index.html`. Anchors: `#themeToggleBtn`, `#addCardBtn`, `#todo-count`, `#todo-lane`.
- Check: `node tests/course/r60-t024.mjs` (Chromium, 1280×800, `colorScheme: dark`)
- Fixture: `localStorage` seeded with two cards (`seed_1` in To Do, `seed_2` in In Progress). The clock is frozen at `2026-11-30T10:00:00Z` and paused for the same-millisecond case.
- Listener counts come from the Chrome DevTools Protocol (`DOMDebugger.getEventListeners`) for the theme, add, confirm and cancel buttons and all three lanes. `matchMedia` listeners and page timers are counted by an init script.
- Tool versions: see `versions.txt`

## Expected vs actual

| Repeat action | Expected | Baseline (before) | After |
| --- | --- | --- | --- |
| Load `app.js` a second time | No error; listener counts and cards unchanged | ✗ `Identifier 'STORAGE_KEY' has already been declared` | ✓ the second run is a no-op |
| Theme button clicked once, then twice | Flips once, then restores | ✓ | ✓ |
| Enter twice on a focused "Confirm Task" | Exactly one card, `#todo-count` +1 | ✗ **two identical cards**: the closed modal was only `opacity: 0`, so its button kept focus and still worked | ✓ one card; focus returns to "+ Add New Task" |
| Two cards in the same millisecond | Distinct ids | ✗ both got `card_<Date.now()>` | ✓ `card_<base36 time>_<seq>` |
| Delete one of those two | Exactly one removed | ✗ **both removed** (filter by duplicate id) | ✓ |
| Drag a card into the same lane twice | One DOM node, correct counters | ✓ | ✓ |
| Reload | Same cards, no duplicates, same listener counts | ✓ | ✓ |
| Cleanup | No page timers or test listeners left | ✓ | ✓ |

Totals: baseline **7 passed / 5 failed (exit 1)**, after **12 passed / 0 failed (exit 0)**.

Mutation check: with only the init-guard line removed from the fixed `app.js`, the test fails 2 checks (listener counts and theme toggle). That shows it does catch duplicated handlers. See `mutation-guard-removed.txt`.

## Change summary

- `app.js`
  - Wrapped in an IIFE with a `window.__kanbanBoardInitialized` guard.
  - Ids from `newCardId()` are unique even within one millisecond.
  - Submit is ignored once the modal has closed.
  - `closeModal()` returns focus to the add button.
- `styles.css`: the closed `.modal-overlay` is now `visibility: hidden` (delayed until the fade ends), so its controls leave the tab order.

Drag-and-drop, theming and storage format are unchanged.
