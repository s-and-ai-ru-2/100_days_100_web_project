# R60-T041 — Keyboard Interaction Regression

**Student:** Ankit Kumar (2601010039)  
**Page:** `public/Travel_booking_website/index.html`  
**Task type:** Keyboard interaction regression

## Baseline

Controls present:
- `#chat-toggle` — `<button>` that opens the chatbot overlay
- `#chatbot-box` — the chat overlay panel (toggled by chat-toggle)
- `#close-chat` — `<button>` inside the overlay that closes it
- `#export-chat` — `<button>` inside the overlay that exports chat history

**Baseline behavior recorded:**  
All four controls are native `<button>` elements. No positive `tabindex` values exist. The chatbot box is hidden on load and revealed on `#chat-toggle` activation.

## Changes Made

- Added `tests/course/r60-t041.mjs` — Playwright keyboard regression test
- Documented that a skip-to-content link is absent (injected as regression fixture in test)

## Test Coverage

| Check | Result |
|---|---|
| `#chat-toggle` is `<button>` | ✓ |
| `#close-chat` is `<button>` | ✓ |
| `#export-chat` is `<button>` | ✓ |
| No positive tabindex | ✓ |
| `#chat-toggle` reachable via Tab | ✓ |
| Enter key opens `#chatbot-box` | ✓ |
| Enter on `#close-chat` closes overlay | ✓ |
| No uncaught JS errors | ✓ |

## Tool Versions

- Node.js: v26.13.1
- Playwright: latest (see package.json)
- Browser: Chromium (headless)

## Run

```bash
node tests/course/r60-t041.mjs
```
