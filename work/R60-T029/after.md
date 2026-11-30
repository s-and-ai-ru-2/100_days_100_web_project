# R60-T029 — After the change

## Changes

| File | Change |
|---|---|
| `style.css` | `@media (prefers-reduced-motion: reduce)` turns off the background and ring animations, hover transforms, and button/toast transitions, and shows the toast in place. `.project-back-button:focus-visible` shares the 3px solid focus outline |
| `main.js` | Uses `matchMedia('(prefers-reduced-motion: reduce)')`: when set, the Spline 3D scene is not loaded and `#canvas3d` stays hidden. It follows changes to the setting while the page is open (a scene that already loaded is shown again only if it worked) |
| `README.md` | Documents reduced-motion behaviour, the focus ring and the check |
| `tests/course/r60-t029.mjs` | **New.** Browser check |
| `package.json` | `playwright` devDependency, `npm run test:r60-t029` |

## Before vs after (each row checked at 1280 px and 375 px)

| Check | Baseline | After |
|---|---|---|
| No preference: `moveBackground` + `spin` run, 3D scene loader runs | ✅ | ✅ |
| Reduce: animation-name `none`, 0 infinite animations running | ❌ 2 running | ✅ |
| Reduce: 3D scene module not requested, not created, canvas hidden | ❌ loaded | ✅ |
| Tab order: back link → hologram button → 3 themes → demo → navigation | ✅ | ✅ |
| Focus indicator solid ≥2px, `:focus-visible`, not covered, in viewport: 6 buttons | ✅ | ✅ |
| Same for the back link | ❌ `outline: auto` | ✅ |
| Keyboard theme switch → status + toast; Enter on button → loading → active, event + tone | ✅ | ✅ (also with reduce) |
| Title, status and button fit the width, no sideways scroll | ✅ | ✅ |
| No page/console errors | ✅ | ✅ |
| **Total / exit** | **52/60, exit 1** | **60/60, exit 0** |
| Negative control (`R60_NEGATIVE_CONTROL=1`) | | **56/60, exit 1** |

## Notes

- **Stubbed for the required regression:** the Spline runtime (`esm.sh`) is served as a stub module and `prod.spline.design` is aborted. Web Audio is replaced by a counter. **Optional real-device results:** none recorded (the real 3D scene and speakers are not needed).
- There is no Lighthouse requirement.
- Tools: Node v22.23.5, Playwright 1.63.0, Chromium 158.0.8127.36, Python 3.13.18 (`python3 -m http.server`), Linux x64.
