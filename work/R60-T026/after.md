# R60-T026 — After the change

## Changes (minimal, page keeps its teaching purpose)

| File | Change |
|---|---|
| `script.js` | `detectStorage()` does a real probe write/remove once. When storage is unavailable, `showStorageFallback()` reveals a status note, sets `#historyPanel[data-storage="unavailable"]`, and rewords the Clear dialog to “This will remove the calculations from this session.” `load/save/clear` skip storage when it is unavailable. The `Enter`/`=` key handler calls `e.preventDefault()` so a focused button is not also clicked. |
| `index.html` | Adds `<p id="historyStorageNote" role="status" hidden>` inside `#historyPanel` |
| `style.css` | Styles `.history-storage-note` (plus `[hidden]` rule). No new CSS feature is used, so `@supports` is not needed. |
| `README.md` (page) | Corrects “in-memory history” to localStorage persistence with the session-only fallback, removes the stale “future: persist in localStorage” item, and documents the test command |
| `package.json` | `playwright` devDependency + `npm run test:r60-t026` script |
| `tests/course/r60-t026.mjs` | New regression check |

## Before vs after

| Check | Baseline | After |
|---|---|---|
| Feature present: `7 + 8 =` → `15`, expression `7+8 =` | ✅ | ✅ |
| Feature present: keyboard `9*3` Enter → `27` | ✅ | ✅ |
| Feature present: history = exactly 2 entries (no duplicate) | ❌ `27 = 27` duplicate | ✅ |
| Feature present: history survives reload | ❌ (includes duplicate) | ✅ |
| Feature present: Clear dialog clears panel + storage, disables button | ✅ | ✅ |
| Feature absent: calculator + session history still work | ✅ | ✅ |
| Feature absent: explicit fallback text visible | ❌ silent | ✅ “Saving is unavailable in this browser, so history is kept for this session only.” |
| Feature absent: `#historyPanel[data-storage]` | ❌ missing | ✅ `unavailable` |
| Feature absent: Clear dialog doesn't promise saved data | ❌ | ✅ |
| Feature absent: after reload, note still shown, nothing pretends to persist | ❌ | ✅ |
| Computed layout (panel visible, inside card, below display, no overlap, 4-column grid) | ✅ | ✅ |
| No unexpected `pageerror` / `console.error` | ✅ | ✅ |
| **Total / exit code** | **25/38, exit 1** | **38/38, exit 0** |

## Proof the check fails when it should

`R60_NEGATIVE_CONTROL=1` makes the script expect wrong results (`16`/`37`). Result: **35/38, exit 1** (`run-negative-control.txt`). This shows that a failed assertion produces a non-zero exit code. The baseline run (exit 1) shows that the check catches both real defects.

## How the stub works

`context.addInitScript()` runs before the page script. It either redefines `window.localStorage` with a getter that throws `SecurityError` or replaces the `Storage.prototype` methods with functions that throw. Every scenario uses a fresh `browser.newContext()`, so no storage leaks between scenarios. Google Fonts requests are answered with empty CSS, so the run is offline and deterministic.

## Notes

- There is **no Lighthouse score requirement** for this task, and none was measured.
- **Optional real-device results:** none. Storage loss needs no hardware or permission prompt, so the required regression relies only on the stub.
- Tool versions (from `results-after.json`): Node v22.23.5, Playwright 1.63.0, Chromium 158.0.8127.36, Python 3.13.18 (server), Linux x64.
- Server: `python3 -m http.server` from the repo root, as documented in the root `README.md` (“Or use a local server (recommended)”). The script waits for HTTP 200 before testing and kills the server process group on success, failure or Ctrl-C.
