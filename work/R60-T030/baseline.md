# R60-T030 — Baseline (before any change)

**Student:** Pratham Kumar (2601010265) · **Page:** `public/Tic Tac Toe game/index.html` · **Base:** `Main` @ `038e8b76`

## Anchors

| Anchor | What it is |
|---|---|
| `#menuScreen` | `.screen.active` on load: title, "Man vs. Machine", Start button. Screens switch by toggling `.active` (opacity 0→1, `pointer-events` none→all, 0.3s transition) |
| `#btnStart` | "🤖 Challenge AI" → `startGame()`: scores reset, `switchScreen('game')`, `resetBoard()` |
| `#gameScreen` | Header (Back, scores, Reset), turn text, 3×3 `#board` of `.cell` divs |
| `#btnBack` | "⬅" → `backToMenu()`: game inactive, menu shown |

## Main visible behaviour (recorded at 1280 px and 375 px)

Menu shown and clickable → Start shows the game (empty board, "Your Turn", 0–0) → clicking cell 0 places **X** and shows "Bot is thinking..." → after 600 ms the bot plays **O in the centre** → Back returns to the menu → Start again gives a clean board. The board is 3×3 with equal square cells (107 px at 1280 px, 98 px at 375 px) and no sideways scroll. No page errors.

## Baseline run (`run-baseline.txt` → 32/36, exit 1)

- ✅ All main-behaviour and layout checks pass at both widths.
- ✅ Both fixture mutations are **detected** by the assertions (see `after.md`).
- ❌ **Real bug: a stale bot move survives Back/Reset.** `placeMark` schedules `setTimeout(makeBotMove, 600)`, which is never cancelled. Press Back→Start, or ↻ Reset, while the bot is thinking, and 600 ms later the old move lands on the **new** board. Because it is "X's turn" at that point, the swap makes it O's turn again, so the bot moves **twice**. The new board shows `O` in cell 0 **and** cell 4 before the player has played. Cell 0 is then blocked, so the player's first click does nothing.
