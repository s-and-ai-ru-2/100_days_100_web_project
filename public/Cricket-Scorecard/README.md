# Live Cricket Scoreboard 🏏

A web application to track live cricket scores and upcoming fixtures across the globe.

## Features
- **Live Match Tracking:** View current scores and status of ongoing matches.
- **Upcoming Fixtures:** Check the schedule for upcoming international and domestic games.
- **Responsive Design:** Optimized for both desktop and mobile viewing.

## Tech Stack
- HTML
- CSS
- JavaScript

## Setup Instructions
1. Open `index.html` in your web browser.
2. The project currently uses mock data for demonstration.
3. **To use real live data:** - Sign up for a free API key at [CricAPI](https://api.cricapi.com/).
   - Open `script.js`.
   - Replace `YOUR_API_KEY_HERE` with your actual key.
   - Set `const USE_MOCK_DATA = false;`.

## Author
@madhavcodes25

## Empty / error state check (R60-T023)
The page shows a "No matches" message when a search finds nothing, and a "Try again" button if the API request fails. Run the automated check from the repository root:

```bash
npm i --no-save playwright && npx playwright install chromium
node tests/course/r60-t023.mjs
```

The test starts its own local static server and serves API responses from `tests/course/fixtures/r60-t023/`, so no API key or network is needed. It exits non-zero if any assertion fails.
