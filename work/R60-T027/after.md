# R60-T027 — After the change

## Changes

| File | Change |
|---|---|
| `public/video-synthesis-engine/WALKTHROUGH.md` | **New.** Entry point, setup command, anchor table, and a 5-step walkthrough with exact expected results |
| `public/video-synthesis-engine/README.md` | Correct clone URL and server command, link to the walkthrough, and an accurate "responsive" line |
| `index.html` | `label for=` on all four controls, typo "Timeline Timeline Scrub" → "Timeline Scrub", console panel inline style moved to `.console-panel` |
| `Style.css` | `#dashboard-layout` wraps. The canvas keeps its 480×360 size on desktop but gets `max-width:100%` with a 4:3 aspect ratio. `.panel` and inputs use `box-sizing: border-box` |
| `tests/course/r60-t027.mjs` | **New.** Browser check that executes the walkthrough |
| `package.json` | `playwright` devDependency, `npm run test:r60-t027` |

## Before vs after

| Check | Baseline | After |
|---|---|---|
| Title, anchors, 480×360 drawing area, loop running, latency format | ✅ | ✅ |
| Scrub to 250 pauses loop; pixel(0,0) = RGB(0,35,128); release resumes | ✅ | ✅ |
| Controls have programmatic labels | ❌ none | ✅ |
| 1280 px: panels side by side, no sideways scroll | ✅ | ✅ |
| 375 px: panels stack, no sideways scroll, canvas fits at 4:3 | ❌ | ✅ |
| No unexpected page/console errors | ✅ | ✅ |
| **Total / exit** | **12/14, exit 1** | **14/14, exit 0** |
| Negative control (`R60_NEGATIVE_CONTROL=1`) | | **13/14, exit 1** |

## Notes

- The pixel check is exact because noise is set to 0 and the step interpolator makes the frame depend only on the scrub position.
- The test triggers the slider's `input` and `change` events separately, as a real drag does, so the paused state can be observed.
- There is no Lighthouse score requirement. No permission or hardware is involved, so there are no real-device results.
- Tools: Node v22.23.5, Playwright 1.63.0, Chromium 158.0.8127.36, Python 3.13.18 (`python3 -m http.server`), Linux x64.
