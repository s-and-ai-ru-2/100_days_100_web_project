# R60-T028 — After the change

## Changes

| File | Change |
|---|---|
| `public/Personal_website/text-rendering-companion/index.html` | **New.** Isolated page that reuses `../style.css` and renders the same `.project-card`s into its own `#projects-container` |
| `…/render-projects.js` | **New.** Builds cards from a fixture array (which contains markup) and from a small form, using `createElement` + **`textContent` only** |
| `…/companion.css` | **New.** Form spacing; `overflow-wrap:anywhere` so long pasted text wraps inside the card |
| `…/README.md` | **New.** The plain-text contract: rich HTML is not supported and would need a separate, sanitised, tested path |
| `public/Personal_website/README.md` | Links the companion and corrects the folder structure |
| `tests/course/r60-t028.mjs` | **New.** Browser check |
| `package.json` | `playwright` devDependency, `npm run test:r60-t028` |

The portfolio's own markup (`index.html`, `style.css`, `script.js`) is **unchanged**.

## Before vs after

| Check | Baseline | After |
|---|---|---|
| Portfolio: anchors, 6 static cards, no HTML-writing code | ✅ | ✅ |
| Portfolio: test string typed into the contact form stays text, nothing injected | ✅ | ✅ |
| Companion exists (200) | ❌ 404 | ✅ |
| Fixture `Tags & <b>bold</b> claims` / `<img onerror>` shown literally; 0 `img`/`b`/`script`; handler not run | ❌ | ✅ |
| Form: empty title refused with a message | ❌ | ✅ |
| Form: test string shown exactly; 0 injected elements; `__r60Pwned` unset; no request to `/x`; no dialog | ❌ | ✅ (1280 px and 375 px) |
| Layout: long text wraps inside the card, no sideways scroll | ❌ | ✅ (1280 px and 375 px) |
| **Total / exit** | **7/13, exit 1** | **25/25, exit 0** |

## Proof that the check catches the real failure

- **Negative control** (`R60_NEGATIVE_CONTROL=1`, expects the wrong string): 22/25, **exit 1**.
- **Unsafe mutation** (temporarily `textContent` → `innerHTML` in `render-projects.js`, then reverted; see `run-unsafe-innerHTML-mutation.txt`): 16/25, **exit 1**. The check sees the injected `<img>`/`<b>`/`<script>` elements, `__fixtureInjected = true`, `__r60Pwned = 1`, and the request to `/x` fired by the `<img>`. The committed file contains no mutation.

## Notes

- There is no Lighthouse requirement. No permission or hardware is involved, so there are no real-device results.
- Font Awesome (cdnjs) is stubbed with empty CSS so the run works offline.
- Tools: Node v22.23.5, Playwright 1.63.0, Chromium 158.0.8127.36, Python 3.13.18 (`python3 -m http.server`), Linux x64.
