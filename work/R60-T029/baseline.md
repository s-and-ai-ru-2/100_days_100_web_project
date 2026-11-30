# R60-T029 — Baseline (before any change)

**Student:** Pratham Kumar (2601010265) · **Page:** `public/Holo Button/index.html` · **Base:** `Main` @ `038e8b76`

## Anchors

| Anchor | What it is |
|---|---|
| `#container` | Page grid. It holds `.animated-image-bg` (a fixed background that scrolls endlessly with `@keyframes moveBackground`, 10s infinite) |
| `#canvas3d` | Fixed canvas for a Spline 3D scene loaded from `esm.sh` + `prod.spline.design` (continuous 3D motion). Hidden if loading fails |
| `#holo-title` | `<h1>` "Hologram Button" |
| `#statusText` | Live status line (`aria-live="polite"` panel), updated by hover, theme and activation |

## Motion present

The page is animated:

- The background scrolls forever.
- `.button-ring` spins forever (`spin` 7s, 1.1s when active).
- The ring scales on hover/focus, utility buttons move up on hover, and the toast slides in.
- The 3D scene moves continuously.

## Baseline run (`run-baseline.txt` → 52/60, exit 1)

Stubs: the Spline runtime module is replaced by a stub that records the request, and Web Audio by a tone counter.

- ✅ No preference: both animations run, the scene loader runs, and all controls work by keyboard. Status, toast, the `hologram:activated` event and the tone are all correct.
- ✅ Every button has a solid 3px `:focus-visible` outline that is not covered by other elements and is inside the viewport at 1280 px and 375 px.
- ❌ **`prefers-reduced-motion: reduce` is ignored.** The background and ring still loop (`moveBackground`, `spin`, 2 infinite animations running), and the animated 3D scene is still requested and created.
- ❌ **The back link has no designed focus indicator.** It falls back to the browser's `outline: auto`. Its colour change happens only on `mouseover` (inline handlers), never on keyboard focus.
- ✅ No page errors at either width.
