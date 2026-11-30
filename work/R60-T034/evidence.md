# R60-T034 Verification Evidence

- **Student:** Praakriti Gupta (2601010253)
- **Target Page:** `public/snakeladder/index.html`
- **Source Anchors:** `#confetti-container`, `#setup-screen`, `#p1-name`, `#p2-name`
- **Tool Versions:**
  - Node.js: v26.13.1
  - npm: 11.20.0
  - Playwright: Version 1.65.1

## Baseline vs. Changed Behavior

| Lifecycle Action / Anchor | Baseline Behavior | Changed Behavior |
| :--- | :--- | :--- |
| `startGame()` & `restartGame()` called twice | Created un-tracked `setTimeout` callbacks; calling twice queued duplicate initialization timers and duplicate log entries, and `aiEnabled` lacked an explicit module-level declaration. | Declared `let aiEnabled = false;` and tracked `startTimerId` / `aiTurnTimerId`; calling `startGame()` or `restartGame()` cancels any pending timers and clears `#history-log` before scheduling one clean initialization. |
| `#confetti-container` & `launchConfetti()` | Scheduled an un-tracked 4-second `setTimeout` to clear `#confetti-container`; calling twice left the first timer active to prematurely clear the second launch, and `newGame()`/`restartGame()` left confetti nodes active. | Added `clearConfetti()` tracking `confettiTimerId`; repeated `launchConfetti()` cancels prior timers and renders exactly 120 `.confetti-piece` nodes, and `newGame()` / `restartGame()` clear both timer and container. |
| `#setup-screen`, `#p1-name`, `#p2-name`, `#board-grid` | `newGame()` left `#game-screen` and `#board-grid` tokens in the DOM when returning to `#setup-screen`, and `renderTokens()` omitted the `.token` class on rendered player tokens. | `newGame()` clears all game timers/confetti, deactivates `#game-screen`, clears `#board-grid`, resets `#p1-name`/`#p2-name`, and `renderTokens()` applies `tok.className = 'token'`. |
| `#themeToggle` repeated clicks | Toggled `body.light-theme` and `localStorage("lightMode")`. | Verified two consecutive clicks toggle and restore state idempotently without duplicate listeners. |

## Native Feature Stubbing & Error Handling
- Web Audio API (`AudioContext` / `webkitAudioContext`) is stubbed in `tests/course/r60-t034.mjs`, and `window.setTimeout` / `window.clearTimeout` are instrumented to verify zero active timers remain after initialization and cleanup.
- Any assertion failure, unexpected `pageerror`, or `console.error` causes `node tests/course/r60-t034.mjs` to exit non-zero.

## Automated Check Command & Result
- **Command:** `node tests/course/r60-t034.mjs`
- **Result:** `PASS: R60-T034 DOM lifecycle, timer cleanup, and duplicate-node prevention checks passed.` (Exit code 0)
- **Screenshot:** `work/R60-T034/verified-lifecycle.png`
