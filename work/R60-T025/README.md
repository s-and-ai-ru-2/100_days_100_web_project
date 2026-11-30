# R60-T025 evidence: deterministic browser test, `public/Carousel Solar System`

Task-only evidence. Remove `work/R60-T025/` from any later upstream branch.

## Inputs and fixtures

- Page: `public/Carousel Solar System/index.html`. Anchors: `#theme-toggle`, `#prev`, `#next`.
- Check: `node tests/course/r60-t025.mjs`

| Source of variation | Local fixture used by the test |
| --- | --- |
| three.js r128 from cdnjs | Local npm package `three@0.128.0`, version-checked |
| Google Fonts `@import` in `index.css` | Empty stylesheet, so fallback fonts are locked |
| `Math.random()` (about 35k calls build the star field) | Seeded mulberry32, seed `0x5eed` |
| Clock, `requestAnimationFrame`, `THREE.Clock` | Playwright fake clock, paused at `2026-11-30T10:00:01Z`; advanced only by `runFor(500)` between steps |
| GPU | Software WebGL (SwiftShader) for the main run; `--disable-3d-apis` for the no-WebGL run |
| Viewport / motion / locale | 1280×800 @1x, `prefers-reduced-motion: reduce`, en-US, UTC, dark |
| "LEARN MORE" `window.open` to nasa.gov | Recorded, not opened |
| Image decode and font loading | Explicit wait before every snapshot and screenshot |

Any other request leaving 127.0.0.1 is aborted and fails the "no public CDN/API" check.

## Expected vs actual

| Check | Expected | Baseline (before) | After |
| --- | --- | --- | --- |
| DOM state after load, `#next` ×3, `#prev`, ArrowRight, wrap-around, mini-planet menu, `#theme-toggle`, LEARN MORE | Correct slide, mini-planet in sync, `scrollY = 0` | ✗ `scrollY 98` after NEXT. `index.js` defined `showSlide()` twice; the second copy overrode the first and dropped the scroll-to-top. | ✓ |
| Seeded star field | Same random sequence (count and sum) in both contexts | ✓ (seeded by the test) | ✓ |
| Two fresh contexts | Identical asserted DOM state at every step | ✓ | ✓ |
| Screenshot hash, WebGL canvas hidden | Byte-identical | ✓ | ✓ |
| External requests | Only the two fixtures above | ✓ | ✓ |
| No WebGL available | Star field skipped, carousel still works, no uncaught error | ✗ `pageerror: Error creating WebGL context.` | ✓ handled with a `console.warn` |

Totals: baseline **6 passed / 2 failed (exit 1)**, after **8 passed / 0 failed (exit 0)**.

- `stability.txt`: 10 consecutive runs, all 8/8.
- `control-unseeded.txt`: the same test with the `Math.random` seeding removed fails the star-field check. This shows the determinism check is real.

### Why the WebGL canvas is excluded from the screenshot hash

With identical inputs (same seed, same fake time), SwiftShader still produced up to 30k pixels differing by at most 32/255 between runs, because of multithreaded rasterisation. With the canvas hidden, the rest of the page is byte-identical. The star field's input is asserted instead: the random-call count and sum match, and the canvas is 1280×800. `after/context-1.png` and `after/context-2.png` include the canvas for review.

## Change summary

- `index.js`: removed the duplicate `showSlide()`. The surviving definition keeps the mini-planet guard and scroll-to-top, and uses `behavior: "auto"` when reduced motion is requested.
- `three-bg.js`: creating `THREE.WebGLRenderer` is wrapped in `try/catch`. Without WebGL the background is skipped with a warning, the same way the existing "THREE not loaded" guard works.

Not covered: no real-GPU or real-device runs.
