# R60-T038 — Keep Fixture Text as Text: `public/SQLVisulizer`

## Entry Point & Source Anchors

- **Page:** `public/SQLVisulizer/index.html`
- **Linked Assets:** `css/styles.css`, `js/app.js` (ES module), `js/parser/sqlParser.js`, `js/ui/editor.js`, `js/ui/storage.js`, `js/ui/theme.js`, `js/visualizer/renderer.js`
- **Source Anchors:**
  - `#theme-toggle` — Toggles `data-theme` (`dark` / `light`) on `<html>`
  - `#save-query` — Saves `#sql-editor` text to `localStorage` (`sqlviz-saved-query`)
  - `#load-query` — Restores saved SQL text into `#sql-editor`
  - `#table-list` — Sidebar sample table buttons opening `#table-modal`

## Baseline Behavior (Observed Before Any Edits)

- `highlightSQL()` in `js/parser/sqlParser.js` escapes `&`, `<`, and `>` before wrapping SQL tokens in `<span class="hl-*">` inside `#editor-highlight`.
- `#parse-error` (`js/app.js`), `#toast` (`js/app.js`), `#modal-title` (`js/app.js`), and `#viz-content` table cells (`js/visualizer/renderer.js`) all use `textContent`.
- Inserting `<img src=x onerror="window.__xssTriggered=true">` in `#sql-editor`, saving/loading it via `#save-query` / `#load-query`, and running it produces zero injected `<img>` elements and executes zero handlers.
- Intended rich HTML is limited to syntax-highlight `<span>` elements in `#editor-highlight` and engine-authored `<strong>` tags in `#explanation-text`.
- Because the target behavior is already safe, no artificial source defect was manufactured.

## Changes Made

1. **`public/SQLVisulizer/README.md`** — Documented actual entry point, run command, safe text rendering contract, and `node tests/course/r60-t038.mjs`.
2. **`tests/course/r60-t038.mjs`** — Playwright regression testing `#theme-toggle`, `#save-query`, `#load-query`, `#table-list`, and HTML-like payload `<img src=x onerror="window.__xssTriggered=true">` across editor highlight, save/load, parse error, and modal/table rendering.
3. **`work/R60-T038/`** — Baseline record, `results.json`, and screenshots.
