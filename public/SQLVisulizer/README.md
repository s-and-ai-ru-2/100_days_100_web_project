# 🗄️ SQL Visualiser

SQL Visualiser is an interactive web application that helps users understand SQL queries through visual representations. It simplifies database concepts by illustrating how different SQL operations affect tables and datasets, making learning SQL easier for beginners and students.

---

## ✨ Features

- 📊 Visual representation of SQL queries
- 🗃️ Supports common SQL operations
- 🔍 Query execution visualization
- 💡 Beginner-friendly interface
- ⚡ Fast and responsive
- 📱 Responsive design

---

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript (ES6)

---

## 📂 Project Structure

```text
SQLVisulizer/
│
├── index.html
├── css/styles.css
├── js/
│   ├── app.js
│   ├── data/
│   ├── engine/
│   ├── parser/sqlParser.js
│   ├── ui/
│   └── visualizer/
├── package.json
└── README.md
```

---

## 🚀 Run & Test Locally

- **Page entry point:** `public/SQLVisulizer/index.html`
- **Start local server (from `public/SQLVisulizer` or repo root):**

```bash
npm start
```

Then open `http://localhost:3000/index.html` (or `http://localhost:3000/public/SQLVisulizer/index.html` from repo root).

### Safe Text Rendering Contract
- User SQL text in `#sql-editor` is escaped (`&`, `<`, `>`) by `highlightSQL()` before rendering `<span class="hl-*">` tokens in `#editor-highlight`.
- Error messages (`#parse-error`), toast notifications, table titles (`#table-list` modal), and table cell values (`#viz-content`) are inserted via `textContent`, so HTML-like strings such as `<img src=x onerror="window.__xss=1">` appear strictly as text without injecting elements or executing handlers.
- Intended rich HTML is restricted to `highlightSQL()` span wrappers in `#editor-highlight` and engine-generated `<strong>` tags in `#explanation-text`.

### Run Automated Regression

```bash
node tests/course/r60-t038.mjs
```

Exits `0` when all assertions pass; exits non-zero on failure or unexpected page errors.

---

## ▶️ Usage

1. Open the application.
2. Enter or select an SQL query.
3. Execute the query.
4. Observe the visual representation of how the query affects the data.
5. Experiment with different SQL statements to understand their behavior.

---

## 🎯 Supported Concepts

- SELECT
- WHERE
- ORDER BY
- GROUP BY
- JOIN
- INSERT
- UPDATE
- DELETE
- Aggregate Functions

---

## 🔮 Future Enhancements

- Database import support
- Interactive ER diagrams
- Query history
- Syntax highlighting
- Export visualizations
- Dark mode
- More SQL examples

---

## 🤝 Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Push your branch.
5. Open a Pull Request.

---

## 📄 License

This project is part of the **100 Days 100 Web Projects** repository and is intended for educational purposes.