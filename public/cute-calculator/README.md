# Cute Calculator

## Description

A themed calculator with button animations, keyboard support, expression preview, percentage handling, and a reusable calculation history panel.

## Features

* Supports arithmetic operations, parentheses, decimals, and percentages.
* Shows a formatted expression preview above the input.
* Provides clear, delete, and equals controls.
* Saves the last ten calculations in `localStorage`, so history survives a page reload.
* If browser storage is unavailable (blocked site data, private mode, zero quota), the history panel says so and keeps history for the current session only.
* Lets users reuse a previous result by selecting it from history.
* Includes keyboard shortcuts for numbers, operators, Enter, Backspace, and Escape.

## Technologies Used

* HTML5
* CSS3
* JavaScript
* Google Fonts

## Folder Structure

```text
cute-calculator/
|-- index.html
|-- style.css
|-- script.js
`-- preview.png
```

## How to Run

1. Clone the repository.
2. Navigate to `public/cute-calculator`.
3. Open `index.html` in a browser.

## Tests

A Playwright regression check covers the history feature with storage available and unavailable:

```bash
node tests/course/r60-t026.mjs
```

## Screenshots

> Screenshots can be added here.

## Future Enhancements

* Add scientific calculator functions such as square root and powers.

## Author / Contributor

Developed as part of the GSSoC project collection.
