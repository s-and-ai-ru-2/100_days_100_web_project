# Walkthrough: Procedural Chrono-Grid Video Director

This walkthrough is executed step by step by the browser check `tests/course/r60-t027.mjs`. If the page changes so that a step below is no longer true, the check fails.

## Entry point

`public/video-synthesis-engine/index.html` loads `Style.css` and `synthesis-core.js` (an IIFE that starts the render loop with `requestAnimationFrame`).

## Setup

From the **repository root**:

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000/public/video-synthesis-engine/index.html>. No install is needed, and opening `index.html` directly also works.

## What the anchors are

| Anchor | What it is |
|---|---|
| `#dashboard-layout` | Flex row with two `.panel`s: the canvas panel on the left and the Control Console on the right. The panels wrap into a column on narrow screens. |
| `#synthesisCanvas` | 480×360 `<canvas>`. Every frame, each pixel is computed from sine/cosine waves plus random noise and written with `putImageData` |
| `#metric-latency` | Time to compute the last frame in ms, two decimals (`performance.now()` difference) |
| `#metric-frame` | Frames rendered so far (increments once per rendered frame) |

## Steps and expected results

1. **Load the page.** The title is *High-Throughput AI Video Frame-Synthesizer*. The canvas drawing area is 480×360 px on a desktop (1280 px wide) window, with the Control Console to its right on the same row.
2. **Watch the metrics.** Without touching anything, `#metric-frame` keeps counting up and `#metric-latency` shows a number like `8.90`.
3. **Pause on a known frame.**
   - Set **Render Noise Density** to `0` and **Timeline Interpolation Mode** to *Procedural Step Function*.
   - Drag **Timeline Scrub** to `250` and keep holding it (an `input` event).
   - Expected: the loop pauses, so `#metric-frame` stops changing.
   - Expected: the top-left canvas pixel is exactly **RGB(0, 35, 128)**. With t = 0.25 the step function gives colour scale 50 and wave offset 0, so R = sin 0 × 50 = 0, G = cos 0 × 35 = 35, and B = sin 0 × 128 + 128 = 128.
4. **Release the scrubber** (a `change` event). The loop resumes and `#metric-frame` counts up again.
5. **Narrow screen (375 px).** The two panels stack vertically. The canvas shrinks to fit but keeps its 4:3 shape, nothing scrolls sideways, and the metrics keep updating.

## Run the check

```bash
npm install && npx playwright install chromium
node tests/course/r60-t027.mjs
```

The check exits `0` when every step matches. It exits `1` on any mismatch or on an unexpected page or console error.
