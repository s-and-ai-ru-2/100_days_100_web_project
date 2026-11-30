# R60-T027 — Baseline (before any change)

**Student:** Pratham Kumar (2601010265) · **Page:** `public/video-synthesis-engine/index.html` · **Base:** `Main` @ `038e8b76`

## Anchors

| Anchor | Element | Behaviour in code |
|---|---|---|
| `#dashboard-layout` | flex `<div>` with two `.panel`s | Canvas panel + Control Console, `display:flex`, **no wrap** |
| `#synthesisCanvas` | `<canvas width=480 height=360>` | `synthesizeVideoFrame()` computes every pixel (sin/cos waves + noise) and calls `putImageData` |
| `#metric-latency` | `<span>` | `(end - start).toFixed(2)` ms for the last frame |
| `#metric-frame` | `<span>` | `frameIndex++` once per rendered frame |

Timeline scrub `input` → `isScrubbing = true`, the loop is cancelled, and one frame is drawn. Timeline scrub `change` → the loop resumes.

## Documentation as found

- `README.md` *Getting Started* gives a non-existent clone URL (`https://github.com/100_days_100_web_project.git`) and `cd video-synthesis-engine`, which doesn't exist at the repo root. It documents no server command.
- The README claims a "📱 Responsive browser-based interface".
- No walkthrough with expected results.

## Observed baseline (`R60_RUN_LABEL=baseline` → 12/14, exit 1; `run-baseline.txt`)

These already work: page title, anchors, a 480×360 drawing area, a self-running loop, the latency format, scrub pausing the loop, the top-left pixel exactly RGB(0,35,128) for t=0.25/step/noise 0, release resuming the loop, and no page errors.

Defects found:

1. **The controls have no programmatic labels.** The four `<label>`s lack `for`, so `control.labels` is empty, and screen readers announce unnamed sliders. One label reads "Timeline **Timeline** Scrub".
2. **Not responsive at 375 px.** The panels stay side by side, the page scrolls sideways, and the canvas runs off-screen (`stacked:false, hScroll:true, canvasFits:false`). This contradicts the README claim.

Screenshots: `screenshots/baseline/`.
