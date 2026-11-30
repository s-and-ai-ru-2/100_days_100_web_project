# R60-T032 Verification Evidence

- **Student:** Praakriti Gupta (2601010253)
- **Target Page:** `public/word-to-pdf/index.html`
- **Source Anchors:** `#themeToggle`, `#dropzone`, `#fileInput`, `#btnBrowse`
- **Viewports Tested:** `360×800` (mobile) and `1280×800` (desktop)
- **Tool Versions:**
  - Node.js: v26.13.1
  - npm: 11.20.0
  - Playwright: Version 1.65.1

## Baseline vs. Changed Behavior

| Anchor / Region | Baseline Behavior | Changed Behavior |
| :--- | :--- | :--- |
| `#themeToggle` | Button in `.app-header` toggling `data-theme` between `dark` and `light`. | Verified non-clipped across `360×800` and `1280×800` and confirmed `data-theme` switching. |
| `#dropzone`, `#fileInput`, `#btnBrowse` | `#fileInput` (`position: absolute; width: 100%; height: 100%`) overlaid `#btnBrowse` without a `z-index`, intercepting direct button clicks/hover states on `#btnBrowse`. | Added `position: relative; z-index: 2;` to `.btn-browse` in `public/word-to-pdf/style.css` so `#btnBrowse` triggers `#fileInput` directly while preserving full-dropzone drag-and-drop and click behavior. |
| Responsive Grid & Header (`360×800`) | `.converter-container` used `grid-template-columns: 1fr` below `1024px`, `.app-wrapper` kept `1.5rem` side padding down to `360px`, and `.preview-header` lacked `flex-wrap`. | Updated to `grid-template-columns: minmax(0, 1fr)`, reduced mobile `.app-wrapper` padding to `0 1rem`, and enabled `flex-wrap: wrap` on `.preview-header` at `<= 600px`. |
| Intentional Scroll Region (`#previewBody`) | `overflow: auto` preview viewport lacked an accessible region label. | Added `role="region"` and `aria-label="Scrollable document preview"` on `#previewBody` in `public/word-to-pdf/index.html`. |

## Native Feature Stubbing & Error Handling
- `window.print` is stubbed in `tests/course/r60-t032.mjs` and native file selection is asserted via Playwright's `filechooser` event without blocking headless execution.
- Any assertion failure, unexpected `pageerror`, or `console.error` causes `node tests/course/r60-t032.mjs` to exit non-zero.

## Automated Check Command & Result
- **Command:** `node tests/course/r60-t032.mjs`
- **Result:** `PASS: R60-T032 responsive layout, overflow, content order, and control checks passed at 360x800 and 1280x800.` (Exit code 0)
- **Screenshots:** `work/R60-T032/verified-360x800.png`, `work/R60-T032/verified-1280x800.png`
