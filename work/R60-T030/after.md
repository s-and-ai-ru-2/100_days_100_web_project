# R60-T030 — After the change

## Changes

| File | Change |
|---|---|
| `public/Tic Tac Toe game/script.js` | The bot timer is kept in `botTimer` and cancelled in `resetBoard()` and `backToMenu()`. `makeBotMove()` returns early unless the game is active and it is O's turn |
| `public/Tic Tac Toe game/README.md` | Describes the vs-bot mode accurately and documents the check |
| `tests/course/r60-t030.mjs` | **New.** Browser check with fixture mutations |
| `package.json` | `playwright` devDependency, `npm run test:r60-t030` |

## Before vs after

| Check | Baseline | After |
|---|---|---|
| Main flow, bot reply and layout at 1280 px and 375 px | ✅ | ✅ |
| Back + Start while bot thinks → new board empty, your turn | ❌ `O` at 0 and 4 | ✅ |
| Reset while bot thinks → board empty, your turn | ❌ `O` at 0 and 4 | ✅ |
| Normal play afterwards (X at 0 → O at 4) | ❌ cell 0 blocked | ✅ |
| Fixture mutations detected (below) | ✅ | ✅ |
| App files on disk contain no mutation | ✅ | ✅ |
| **Total / exit** | **32/36, exit 1** | **36/36, exit 0** |
| Negative control (`R60_NEGATIVE_CONTROL=1`) | | **34/36, exit 1** |

## Deliberate fixture mutations

These are applied with `context.route()` to the **served copy only**. The files on disk are checked to be unchanged.

| Mutation | What breaks | Assertion that distinguishes it | Result on mutation |
|---|---|---|---|
| **Event binding**: `DOM.buttons.back.addEventListener('click', backToMenu)` removed | Back does nothing | After Back: `#menuScreen` active, opacity 1, pointer-events all; `#gameScreen` inactive | ❌ as intended: game screen still active, menu hidden |
| **Style rule**: `pointer-events: all` removed from `.screen.active` | The visible menu ignores the mouse | The centre of `#btnStart` hit-tests to the button (`elementFromPoint`) | ❌ as intended: Start can't be clicked, and a real click never starts the game |

On the real page the same assertions pass. That is the "correct vs broken" distinction the task asks for.

## Notes

- Google Fonts is stubbed with empty CSS so the run works offline. There is no Lighthouse requirement and no permission or hardware, so there are no real-device results.
- Tools: Node v22.23.5, Playwright 1.63.0, Chromium 158.0.8127.36, Python 3.13.18 (`python3 -m http.server`), Linux x64.
