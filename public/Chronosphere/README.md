# Chronosphere

## 📖 Description

Chronosphere is an interactive timeline-style project that loads event data from JSON and presents it with custom visuals.

## ✨ Features

- Uses structured event data from `events.json`
- Includes image assets for timeline presentation
- Provides interactive behavior through JavaScript

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript
- JSON

## 📂 Project Structure

```text
Chronosphere/
├── images/
├── events.json
├── index.html
├── script.js
└── style.css
```

## 🚀 Getting Started

### Installation

No installation is required.

### Run

Open `index.html` in a browser. If JSON loading is restricted by the browser, run the folder with a local static server.

## 🎯 Learning Objectives

This project demonstrates structured data loading, timeline-style UI design, asset organization, and JavaScript-driven rendering.

## 🔮 Future Enhancements

- Add event filtering by era or category
- Include search across timeline entries
- Add animations between events
- Provide editable event data controls

## 🤝 Contributing

Contributions are welcome. Feel free to fork the project and submit a pull request.

---

## 🧪 Automated Deterministic Fixture Checks

From the repository root, run the Playwright deterministic fixture regression test (locks viewport, local JSON/image fixtures, and deterministic PRNG across two fresh browser contexts, and verifies `#aboutLink`, `#aboutModal`, `#aboutClose`, and `#aboutTitle`):

```bash
node tests/course/r60-t035.mjs
```
