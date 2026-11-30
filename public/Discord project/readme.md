# Discord Landing Page

A static Discord-inspired landing page built with HTML and Tailwind CSS.

## UI Regression Test

Run from the repository root:

```bash
node tests/course/r60-t050.mjs
```

## What the Test Checks

- Hero Download for Windows button starts with a white background.
- Hover changes its background to light blue (`rgb(96, 165, 250)`).
- A temporary broken fixture disables the hover styling.
- The regression assertion detects the broken behaviour.
- Unexpected browser page errors fail the test.

## Expected Behaviour

- Normal: `rgb(255, 255, 255)`
- Hover: `rgb(96, 165, 250)`

The deliberate mutation is test-only. Original application files remain unchanged.

## Prerequisites

- Node.js
- Playwright with Chromium
