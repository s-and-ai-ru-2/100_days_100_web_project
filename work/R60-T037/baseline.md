# R60-T037 — Publish a Tested Walkthrough: `public/Markdown_Editor`

## Entry Point & Linked Assets

- **Page:** `public/Markdown_Editor/index.html`
- **Stylesheet:** `public/Markdown_Editor/style.css`
- **Script:** `public/Markdown_Editor/app.js`
- **Source Anchors:**
  - `#word-count` — `<span id="word-count">0</span>` inside `.analytics-bar`
  - `#char-count` — `<span id="char-count">0</span>` inside `.analytics-bar`
  - `#read-time` — `<span id="read-time">0m</span>` inside `.analytics-bar`
  - `#theme-toggle` — `<button id="theme-toggle" class="btn-toggle" aria-label="Toggle Theme">`

## Baseline Behavior (Observed Before Any Edits)

- `init()` in `app.js` reads `markcraft_cache` and `markcraft_theme` from `localStorage`, initializes the resizable workspace, and runs `processWorkspaceUpdate()`.
- On a fresh context with empty `#markdown-input`:
  - `#word-count` renders `"0"`
  - `#char-count` renders `"0"`
  - `#read-time` renders `"1m"` (because `Math.max(1, Math.ceil(0 / 200)) === 1`)
  - `document.body` has no `data-theme` attribute (dark theme `#12131c`), and `#theme-toggle` displays `"☀️ Light Mode"`.
- Typing Markdown updates `#preview-output`, `#word-count`, `#char-count`, and `#read-time` after a 250ms debounce.
- Clicking `#theme-toggle` toggles `body[data-theme="light"]` and switches `#theme-toggle` text between `"Light Mode"` and `"Dark Mode"`.
- Desktop (`1280x800`) renders `.workspace` in `row` direction; mobile (`375x812`) renders `.workspace` in `column` direction.
- No functional defects were found in `index.html`, `app.js`, or `style.css`; therefore no artificial source edits were manufactured.

## Changes Made

1. **`public/Markdown_Editor/README.md`** — Corrected project structure (`app.js` instead of `script.js`), documented the entry point, `npm run dev` setup command, tested walkthrough with expected results, and `node tests/course/r60-t037.mjs` regression command.
2. **`tests/course/r60-t037.mjs`** — Added Playwright regression suite verifying all walkthrough interactions, computed styles/layout, stubbed clipboard copy, and zero unexpected page errors.
3. **`work/R60-T037/`** — Baseline record, `results.json`, and walkthrough screenshots.
