# R60-T035 Verification Evidence

- **Student:** Praakriti Gupta (2601010253)
- **Target Page:** `public/Chronosphere/index.html`
- **Source Anchors:** `#aboutLink`, `#aboutModal`, `#aboutClose`, `#aboutTitle`
- **Tool Versions:**
  - Node.js: v26.13.1
  - npm: 11.20.0
  - Playwright: Version 1.65.1

## Baseline vs. Changed Behavior

| Anchor / Fixture | Baseline Behavior | Changed Behavior |
| :--- | :--- | :--- |
| `#aboutLink`, `#aboutModal`, `#aboutClose`, `#aboutTitle` | `#aboutLink` opened `#aboutModal` (`aria-hidden="false"`, `body.modal-open`), displaying `#aboutTitle` (`About ChronoSphere`), and `#aboutClose` closed it (`aria-hidden="true"`). | Retained intact modal behavior; verified open/close state transitions, ARIA attributes, and computed bounding boxes across two fresh contexts. |
| `<title>` & `#inspectorClose` Encoding | Contained UTF-8 mojibake characters (`â€”` in `<title>` and `Ã—` in `#inspectorClose`). | Cleaned to valid UTF-8 em-dash (`—`) and multiplication close glyph (`×`) in `public/Chronosphere/index.html`. |
| Deterministic Data, Image, PRNG & Viewport Fixtures | `script.js` loaded `events.json`, external/relative image files, and `Math.random()` particle coordinates dynamically. | `tests/course/r60-t035.mjs` locks viewport (`1280×800`, `reducedMotion: 'reduce'`, `UTC`), aborts external network hosts, intercepts `events.json` and `images/*.svg` with deterministic local JSON/SVG fixtures, and seeds `Math.random` via an LCG PRNG, verifying identical DOM snapshots across two fresh browser contexts. |

## Native Feature Stubbing & Error Handling
- External network hosts are blocked via `page.route` so the test never depends on external availability, and `Math.random` is replaced with a seeded LCG PRNG.
- Any assertion failure, DOM mismatch between fresh contexts, unexpected `pageerror`, or `console.error` causes `node tests/course/r60-t035.mjs` to exit non-zero.

## Automated Check Command & Result
- **Command:** `node tests/course/r60-t035.mjs`
- **Result:** `PASS: R60-T035 deterministic fixtures, two-context DOM parity, and #aboutModal checks passed.` (Exit code 0)
- **Screenshots:** `work/R60-T035/verified-about-modal.png`, `work/R60-T035/verified-timeline-fixture.png`
