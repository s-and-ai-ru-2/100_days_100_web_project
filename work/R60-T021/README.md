# R60-T021 evidence: keyboard use, `public/Planet_gesture_formation`

Task-only evidence. Remove `work/R60-T021/` from any later upstream branch.

## Inputs

- Page: `public/Planet_gesture_formation/index.html` (anchors `#app`, `#scene`, `#navbar`, `#gestureIndicator`)
- Check: `node tests/course/r60-t021.mjs` (Playwright, Chromium headless)
- Viewports: desktop 1280×800, mobile 375×812 (touch)
- Stubs: the MediaPipe `Hands` / `Camera` CDN scripts are replaced with no-op classes, so no webcam, camera permission or network is needed. The Google Fonts CSS is replaced with an empty stylesheet. Every other external request is aborted.
- Tool versions: see `versions.txt`

## Interactive controls found

| Region | Control | Notes |
| --- | --- | --- |
| `#navbar` | "Camera & Tracking ▾" header | Was a plain `<span>`, mouse-only |
| `#navbar` | "Instructions ▾" header | Was a plain `<span>`, mouse-only |
| `#navbar` dropdown | `#trackingToggle` checkbox | The only native control |
| `#navbar` (mobile) | `#mobileMenuBtn`, `#mobilePanelClose` | Native `<button>`s |
| `#scene` | canvas | Driven by hand gestures only (stubbed). Not a keyboard target; the `T` / `I` shortcuts are kept |
| `#gestureIndicator` | status text | Display only |

## Expected vs actual

| Check | Expected | Baseline (before) | After |
| --- | --- | --- | --- |
| First Tab (desktop) | "Camera & Tracking" header, visible focus | ✗ focus went to `#trackingToggle`, hidden inside a collapsed dropdown | ✓ |
| Second Tab | "Instructions" header | ✗ focus fell back to the page body | ✓ |
| Enter / Space on a header | Opens its dropdown, `aria-expanded="true"` | ✗ headers not focusable, no ARIA state | ✓ |
| Tab into an open dropdown | Reaches `#trackingToggle`; Space toggles it | ✓ toggle worked, but it was focusable while invisible | ✓ only reachable when its dropdown is open |
| Escape | Closes the dropdown, focus returns to its header | ✗ | ✓ |
| Mouse hover / click on desktop | Opens the dropdown | ✗ dropdown stayed at height 0. A shared `.dropdown` rule (`max-height: 0`, `position: static`) collapsed the desktop dropdowns too. | ✓ |
| Positive `tabindex` | None | ✓ | ✓ (only `tabindex="0"` added) |
| Mobile: hamburger, accordion, Escape | Reachable and operable | ✗ accordion headers not focusable | ✓ |
| Unexpected page errors | None | ✓ | ✓ |

Totals: baseline **6 passed / 7 failed (exit 1)**, after **13 passed / 0 failed (exit 0)**. Full logs are in `baseline-output.txt` and `after-output.txt`, and per-check JSON is in `baseline/result.json` and `after/result.json`. The screenshots in `after/` are supporting evidence only; the assertions do the checking.

## Change summary

- `index.html`: the two menu headers get `class="nav-trigger" role="button" tabindex="0" aria-expanded aria-controls`. The camera dropdown gets `id="cameraDropdown"`.
- `app.js`: one desktop click/toggle handler for both menus (it replaces the Instructions-only one). Enter / Space on a header acts as a click. `aria-expanded` stays in sync. Escape closes desktop dropdowns as well as the mobile menu, and returns focus to the header.
- `styles.css`: closed dropdowns use `visibility: hidden`, so their contents are out of the tab order. Headers and buttons get a `:focus-visible` ring. A desktop-only block positions the dropdowns absolutely and expands them on hover or `.active`.

The particle and gesture logic and the mobile slide-down design are unchanged.

Not covered: no real-device or real-webcam run was done. The gesture tracking path is stubbed by design.
