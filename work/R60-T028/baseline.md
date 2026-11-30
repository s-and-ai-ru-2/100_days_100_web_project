# R60-T028 — Baseline (before any change)

**Student:** Pratham Kumar (2601010265) · **Page:** `public/Personal_website/index.html` · **Base:** `Main` @ `038e8b76`

## Anchors

| Anchor | What it is |
|---|---|
| `#about` | Static "identity" section (bio paragraphs, image) |
| `#experience` | Static timeline of two roles |
| `#projects` | "Featured Projects" section |
| `#projects-container` | `.projects-grid` with **6 hard-coded** `<article class="project-card">` |

## Trace of user/fixture text

- `script.js` only toggles the mobile menu (`classList`, `aria-expanded`, `body.style.overflow`). It never writes HTML: no `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write`.
- There is no fixture/JSON data. Every card is static markup.
- The contact form (`#name`, `#email`, `#message`, `action="#" method="POST"`) never displays what is typed.

**So the real page inserts no user or fixture text.** Following the task ("If the example has no text input, add a small isolated text-rendering companion example instead of changing unrelated markup"), the fix adds a companion example rather than editing the portfolio.

## Baseline run (`run-baseline.txt` → 7/13, exit 1)

Test string: `"><img src=x onerror="window.__r60Pwned=1"><script>window.__r60Pwned=2</script> & <b>bold</b>`

- ✅ Portfolio: anchors present, 6 static cards, no HTML-writing code. Typing the string into the contact inputs keeps it as the input value, creates no element and runs no handler. No page errors.
- ❌ Companion: does not exist yet (404), so the fixture/form checks fail.

Verdict: the real page is **already correct**, so it gets regression checks only. The companion covers the text-rendering behaviour the task asks for.
