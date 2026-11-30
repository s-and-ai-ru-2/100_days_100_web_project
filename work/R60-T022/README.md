# R60-T022 evidence: layout at two widths, `public/Mood Tracker`

Task-only evidence. Remove `work/R60-T022/` from any later upstream branch.

## Inputs

- Page: `public/Mood Tracker/index.html`. Anchors: `#mobileOverlay` (drawer backdrop), `#sidebar` (nav drawer), `#currentDate` and `#currentTime` (clock in the sidebar)
- Check: `node tests/course/r60-t022.mjs`
- Viewports: 360×800 and 1280×800, deviceScaleFactor 1
- Fixtures:
  - empty `localStorage`
  - a two-entry journal. One entry has a 188-character unbroken string (a URL-like word) in its mood, journal and highlight. Long pasted URLs are the realistic way users trigger overflow.
- Determinism: the clock is frozen at `2026-11-30T10:00:00Z` (`context.clock`). Bootstrap 5.3.3 is served from the local npm package. Chart.js is stubbed (no canvas drawing is asserted). Google Fonts and Font Awesome CSS are replaced with empty sheets. Every other external request is aborted.
- Tool versions: see `versions.txt`

## Expected vs actual

| Check | Expected | Baseline (before) | After |
| --- | --- | --- | --- |
| Empty page, all 5 sections, both widths | No horizontal overflow | ✓ | ✓ |
| Long-text journal, 360px | No overflow | ✗ `.main` was 1672px wide. `body{overflow-x:hidden}` hid the scrollbar, so the content was silently clipped. | ✓ text wraps |
| Long-text journal, 1280px | No overflow, sidebar keeps its width | ✗ the sidebar shrank to about 48px and the stats grid ran to x=1747, off-screen | ✓ |
| Mood buttons | Compact squares, at most 2 rows | ✗ 282×50 bars stacked 5 high at 360px, and 164×60 bars at 1280px. `.card button {width:100%}` out-ranked `.mood-btn`. | ✓ 50×50 / 60×60 |
| Form controls inside the card | Not clipped | ✓ | ✓ |
| Content order | Stats → header → mood buttons → inputs → Save | ✓ | ✓ |
| 360px `#sidebar` drawer | Off-canvas when closed. Opens inside the viewport via ☰; `#mobileOverlay` closes it. Date and time are not clipped. | ✓ | ✓ |
| 1280px scroll regions | Only the sidebar scrolls, vertically. No horizontal scroll region exists. | ✓ | ✓ |
| Same content at both widths | Same stats, heading and controls visible in every section | ✓ | ✓ |
| Page errors | None | ✓ | ✓ |

Totals: baseline **34 passed / 4 failed (exit 1)**, after **38 passed / 0 failed (exit 0)**. See `baseline-output.txt`, `after-output.txt` and the `result.json` files. The screenshots in `after/` are supporting evidence only.

## Change summary (`styles.css` only, appended block)

- `.sidebar { flex-shrink: 0 }` and `.main { min-width: 0 }` stop long content from widening the flex row.
- `overflow-wrap: anywhere` on journal entries, the live preview and insights. `#entriesList { padding-left: 0 }` removes the Bootstrap list indent.
- `.card .mood-btn` restores the intended 60px (or 50px at 480px and below) square buttons.
- `.card .mood-btn.selected` styles the class that `script.js` already toggles. It had no style before, so the bug had hidden it.

Not covered: no real-device runs. Font Awesome icons and the Inter font are not loaded in the test, so text uses fallback metrics.
