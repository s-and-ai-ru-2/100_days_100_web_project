# Text-rendering companion (Personal Website)

The portfolio page (`../index.html`) has static project cards, and its contact form does not render what you type. This small, isolated example shows how to build those **same cards from data** safely. It leaves the portfolio markup unchanged.

## Contract

- A card's title and description are **plain text**. `render-projects.js` sets them with `textContent` only.
- A string such as `<img src=x onerror=alert(1)>` therefore appears **as text** in the card. It creates no element and runs no handler.
- Rich HTML in cards is **not supported**. If it is ever needed, it must go through a separate, sanitised code path with its own tests.

## Run

From the repository root:

```bash
python3 -m http.server 8000
# open http://localhost:8000/public/Personal_website/text-rendering-companion/index.html
```

The fixture list in `render-projects.js` already contains markup characters. You can also type a title into the form and select **Add project card**.

Test: `node tests/course/r60-t028.mjs`
