# R60-T031 Verification & Evidence

- **Student:** Praakriti Gupta (2601010253)
- **Target Page:** `public/Complaint_Management_System/index.html`
- **Source Anchors:** `#theme-toggle`, `#page-title`, `#user-profile`, `#profile-avatar`
- **Tool Versions:**
  - Node.js: v26.13.1
  - npm: 11.20.0
  - Playwright: Version 1.65.1

## Baseline vs. Changed Behavior

| Anchor / Control | Baseline Behavior | Changed Behavior |
| :--- | :--- | :--- |
| `#theme-toggle` | Native `<button>`, reachable via `Tab`, toggles `data-theme` on `Enter`/`Space`, relied only on browser default focus ring. | Retained native `<button>` behavior; added explicit `:focus-visible` outline (`2px solid #6366f1`). |
| `#page-title` | `<h1>` landmark displaying current view title (`Dashboard`). | Unchanged; verified in DOM assertions. |
| `#user-profile` & `#profile-avatar` | Plain `<div id="user-profile">` wrapping `<img id="profile-avatar">`. Mouse click opened `#profile-modal`, but unfocusable via keyboard `Tab` and had no keyboard activation or `Escape` close. | Added `role="button"`, `tabindex="0"`, `aria-label`, `aria-haspopup="dialog"`, `aria-controls="profile-modal"`, `:focus-visible` outline, `Enter`/`Space` activation to open `#profile-modal`, and `Escape` key dismissal returning focus to `#user-profile`. |

## Automated Check Command & Result
- **Command:** `node tests/course/r60-t031.mjs`
- **Result:** `PASS: R60-T031 keyboard traversal, focus visibility, and activation checks passed.` (Exit code 0)
