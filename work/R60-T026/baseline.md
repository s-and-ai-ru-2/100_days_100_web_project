# R60-T026 — Baseline (before any change)

**Student:** Pratham Kumar (2601010265)
**Page:** `public/cute-calculator/index.html` (+ `script.js`, `style.css`)
**Base commit:** `038e8b76` (`Main` of `s-and-ai-ru-2/100_days_100_web_project`)

## What the anchors are

| Anchor | Element | Behaviour in code |
|---|---|---|
| `#expression` | `<div class="expression">` | Live preview of the typed input (`updateExpression()`); after `=` it shows the finished expression + ` =`, on error `Error ✗` |
| `#display` | `<input type="text">` | Holds the current input/result; updated by the on-screen buttons and the document `keydown` handler |
| `#historyPanel` | `<div class="history-panel">` | Hidden until the 🕐 button toggles `.open`; `renderHistory()` adds one `.history-item` per calculation (max 10, newest first); clicking an item reuses its result |
| `#clearHistoryBtn` | `<button>` in the panel header | Disabled while history is empty; opens a confirmation dialog, then `clearStoredHistory()` empties the history |

## Feature demonstrated

**Saving calculation history with `window.localStorage`** (key `cuteCalculatorHistory`), so history survives a reload.
Evidence in the original `script.js`:

- line 17: `const HISTORY_STORAGE_KEY = "cuteCalculatorHistory";`
- line 36: `localStorage.getItem(HISTORY_STORAGE_KEY)` in `loadHistory()`
- line 45: `localStorage.setItem(...)` in `saveHistory()`
- line 54: `localStorage.removeItem(...)` in `clearStoredHistory()`
- lines 38/46/55: every storage call is wrapped in `try { … } catch {}`

## How “feature absent” was simulated

Two Playwright init scripts (no real permissions needed):

1. **`localStorage-getter-throws`**: reading `window.localStorage` throws `SecurityError` (like a browser with “block all site data”).
2. **`storage-methods-throw`**: `getItem`/`setItem`/`removeItem` throw (private mode / zero quota).

## Observed baseline behaviour

Run: `R60_RUN_LABEL=baseline node tests/course/r60-t026.mjs` → **25/38 checks, exit 1**. Full output: `run-baseline.txt` and `results-baseline.json`.

### Feature present
- ✅ Clicking `7 + 8 =` gives `15`, `#expression` shows `7+8 =`; history is written to localStorage and survives a reload; the Clear dialog empties the history and storage and disables the button; the layout is correct; no page errors.
- ❌ **Defect 1: Enter key counts twice.** After clicking `=`, the `=` button keeps focus. Typing `9*3` and pressing **Enter** runs `calculate()` from the `keydown` handler, and the browser also “clicks” the focused `=` button. The calculation runs a second time and adds a junk entry `27 = 27` to history (and to localStorage).

### Feature absent (both variants)
- ✅ No uncaught errors, because the `try/catch` blocks swallow the failures. The calculator still works (`12×3 = 36`), and history works in memory for the session.
- ❌ **Defect 2: the unsupported path is silent.** Nothing tells the user that history will not be saved. After a reload the history is simply gone.
- ❌ The Clear dialog still says *“This will permanently remove all saved calculations.”*, which suggests that saved data exists when none does.
- ❌ The page gives no way to tell from the DOM whether storage is available.

Screenshots: `screenshots/baseline/`.

## Verdict

**Defects found** (2), so a minimal page fix is justified. No defect was manufactured; both appear in the baseline run.
