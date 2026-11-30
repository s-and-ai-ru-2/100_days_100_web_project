# R60-T033 Verification Evidence

- **Student:** Praakriti Gupta (2601010253)
- **Target Page:** `public/stock-market-simulator/index.html`
- **Source Anchors:** `#themeToggle`, `#balance`, `#portfolioValue`, `#pl`
- **Tool Versions:**
  - Node.js: v26.13.1
  - npm: 11.20.0
  - Playwright: Version 1.65.1

## Baseline vs. Changed Behavior

| Fixture / Anchor | Baseline Behavior | Changed Behavior |
| :--- | :--- | :--- |
| Corrupt `localStorage` (`stockSim`) | Uncaught `SyntaxError` on `JSON.parse` or `TypeError` on missing `balance`/`portfolio` fields, crashing page initialization. | Wrapped `JSON.parse` in `try/catch`, cleared malformed storage, and validated numeric/object schema with safe defaults (`₹100000.00` balance, empty portfolio/history). |
| Failed FontAwesome / Font CDN Asset (`#themeToggle`) | `#themeToggle` contained only an empty `<i class="fa-solid fa-moon">` with no `aria-label` or text fallback, rendering blank when external CSS failed. | Added `aria-label="Toggle color theme"`, `title`, and visible `Theme` fallback label inside `#themeToggle`. |
| Empty Market Quotes (`#market`) | Rendered an unlabelled empty `<tbody>` with no message or recovery control when 0 prices were available. | Rendered `#marketEmptyState` (`"No live market quotes available right now."`) with `#btnReloadMarket` (`Reload Market Feed`) to restore all 8 stock quotes cleanly. |
| Core Financial Anchors (`#balance`, `#portfolioValue`, `#pl`) | Displayed `₹100000`, `₹0`, `₹0` and updated on valid buy/sell actions when storage was valid. | Verified initial recovery values (`₹100000.00`, `₹0.00`, `₹0.00`) and live updates after a valid `buyStock` transaction. |

## Native Feature Stubbing & Error Handling
- Native `window.prompt` and `window.alert` dialogs are stubbed in `tests/course/r60-t033.mjs` for headless execution.
- External CDN font/icon stylesheets are aborted via `page.route` to test offline asset fallback, while any uncaught `pageerror` or unexpected runtime `console.error` causes `node tests/course/r60-t033.mjs` to exit non-zero.

## Automated Check Command & Result
- **Command:** `node tests/course/r60-t033.mjs`
- **Result:** `PASS: R60-T033 empty/error state, failed asset fallback, and recovery checks passed.` (Exit code 0)
- **Screenshot:** `work/R60-T033/verified-fallback-recovery.png`
