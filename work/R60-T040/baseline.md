# R60-T040 — Catch a Plausible UI Regression: `public/StatisticsDashboard`

## Entry Point & Source Anchors

- **Page:** `public/StatisticsDashboard/index.html`
- **Linked Assets:** `style.css`, `script.js`
- **Source Anchors:**
  - `#totalGamesInput` — Number input for Total Games
  - `#xWinsInput` — Number input for Player X Wins
  - `#oWinsInput` — Number input for Player O Wins
  - `#drawsInput` — Number input for Draws

## Baseline Behavior (Observed)

- On fresh load, all four inputs are `"0"`, summary displays are `"0"`, and `#winRateX` is `"0%"`.
- Entering `10`, `6`, `2`, `2` into `#totalGamesInput`, `#xWinsInput`, `#oWinsInput`, `#drawsInput` immediately updates `#totalGamesDisplay` (`"10"`), `#xWinsDisplay` (`"6"`), `#oWinsDisplay` (`"2"`), `#drawsDisplay` (`"2"`), and `#winRateX` (`"60.0%"`) via `input` event listeners.
- `#saveStats` validates `xWins + oWins + draws <= total`, persists to `localStorage` (`stats`), and shows `"Statistics saved successfully."`.
- `#resetStats` (with `confirm()` accepted) resets all values to `0`.
- `.stats-container` uses CSS Grid (`grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))` on desktop, `1fr` at `<= 480px`).

## Deliberate Mutation Check

- A temporary route-level mutation in `tests/course/r60-t040.mjs` disables the `input.addEventListener("input", ...)` binding in `script.js` for an isolated context.
- Under the mutation, typing `10` and `6` leaves `#totalGamesDisplay === "0"` and `#winRateX === "0%"`, proving the behavioral assertion distinguishes the broken and correct states while keeping the real `public/StatisticsDashboard/` files completely unmutated.
