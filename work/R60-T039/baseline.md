# R60-T039 — Respect Motion and Focus Preferences: `public/movie-watchlist`

## Entry Point & Source Anchors

- **Page:** `public/movie-watchlist/index.html`
- **Linked Assets:** `style.css`, `script.js`
- **Source Anchors:**
  - `#search-input` — Movie title text input (`autofocus`)
  - `#search-btn` — Search button triggering OMDb lookup
  - `#movie-result` — Search result preview card container
  - `#stats-bar` — Watchlist statistics grid (Total movies, Watched, Avg rating)

## Baseline Behavior (Before Changes)

- `style.css` defines transitions (`0.1s`–`0.25s`) on `input`, `button`, `.movie-card`, `.watch-item`, `.toast`, and `@keyframes fadeInUp` / `spin`, **without** a `@media (prefers-reduced-motion: reduce)` rule.
- `input:focus` had a visible `box-shadow` focus ring, while `button` / `.filter-tab` relied solely on browser default focus without an explicit `:focus-visible` style.

## Changed Behavior (After Changes)

- Added `button:focus-visible, .filter-tab:focus-visible { outline: 2px solid #38bdf8; outline-offset: 2px; }` in `public/movie-watchlist/style.css`.
- Added `@media (prefers-reduced-motion: reduce)` in `public/movie-watchlist/style.css` collapsing `animation-duration` and `transition-duration` to `0.01ms` and disabling hover/active `transform` shifts while keeping all controls, stats, and cards functional.
- Added Run/Test & Motion/Focus section to `public/movie-watchlist/README.md`.
- Added `tests/course/r60-t039.mjs` testing both desktop (`1280x800`) and mobile (`375x812`) viewports, `prefers-reduced-motion: reduce`, keyboard `Tab` focus visibility, and stubbed OMDb search/add/filter/stats interactions.
