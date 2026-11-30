# Glassmorphism Login Page

A glassmorphism-style login page built with HTML, CSS and JavaScript.

## Project Files

- `index.html` — Original login page with email and password inputs.
- `safe-text-demo.html` — Companion example demonstrating safe text rendering.
- `style.css` — Shared glassmorphism styling.

## Run Locally

Prerequisites: Node.js and npm.

From the repository root:

```bash
npm install
npm run dev
```

Original login page:

http://localhost:3000/public/glassmorphism_login_page/

Safe text demo:

http://localhost:3000/public/glassmorphism_login_page/safe-text-demo.html

Stop the server using `Ctrl + C`.

## Safe Text Rendering

The companion example renders user-provided text using:

```js
fixtureOutput.textContent = fixtureInput.value;
```

This treats the input as text rather than parsing it as HTML.

### Test Fixture

```text
Fixture v1.0: <img src=x onerror=alert(1)>
```

Expected behaviour:

- The entire fixture appears as literal text.
- No injected image element is created.
- No event handler executes.
- No alert is triggered.

## Original Password Toggle

The original page uses:

- `#password`
- `#togglePassword`

The eye icon changes the input type from `password` to `text` and back, while preserving the entered value.

## Baseline Findings

The original password input already accepted the HTML-like fixture. Its visibility toggle preserved the value, and no alert was observed during manual testing.

The companion example adds a separate safe text-rendering demonstration without changing the original login functionality.

## Automated Browser Regression Test

From the repository root, run:

```bash
node tests/course/r60-t048.mjs
```

The Playwright test checks:

- Password value preservation and visibility toggling.
- Literal rendering of HTML-like text.
- Absence of injected HTML elements.
- Prevention of the fixture's event handler execution.
- Computed layout and text wrapping.
- Unexpected browser page errors.

Screenshots and recorded results are saved in:

`work/R60-T048/`