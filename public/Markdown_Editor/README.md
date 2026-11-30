# 📝 Markdown Editor

Markdown Editor is a responsive web application that enables users to write, edit, and preview Markdown content in real time. It provides a distraction-free writing environment with instant rendering, making it suitable for notes, blogs, documentation, and technical writing.

---

## ✨ Features

- 📝 Live Markdown editing
- 👀 Instant preview rendering
- 📋 Clean and minimal interface
- ⚡ Real-time updates
- 📱 Responsive layout
- 🎨 Modern user experience

---

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript (ES6)

---

## 📂 Project Structure

```text
Markdown_Editor/
│
├── index.html
├── style.css
├── app.js
└── README.md
```

---

## 🚀 Entry Point & Setup

- **Page entry point:** `public/Markdown_Editor/index.html`
- **Setup command (from repository root):**

```bash
npm run dev
```

Then open `http://localhost:3000/public/Markdown_Editor/index.html` in your browser.

---

## 🧪 Tested Walkthrough & Expected Results

1. **Initial Load (Fresh Context)**
   - **Anchors:** `#word-count`, `#char-count`, `#read-time`, `#theme-toggle`
   - **Expected:** Editor `#markdown-input` is empty, `#word-count` is `0`, `#char-count` is `0`, `#read-time` is `1m` (`Math.max(1, Math.ceil(words / 200))`), and `#theme-toggle` displays `☀️ Light Mode` (default dark theme).
2. **Markdown Editing & Live Analytics**
   - **Action:** Type Markdown (e.g., `# Hello MarkCraft\n\nThis is **bold** text.`) into `#markdown-input`.
   - **Expected:** After the 250ms debounce, `#preview-output` renders `<h1>Hello MarkCraft</h1>` and `<p>This is <strong>bold</strong> text.</p>`, while `#word-count` updates to `7`, `#char-count` updates to `40`, and `#read-time` remains `1m`.
3. **Theme Toggle (`#theme-toggle`)**
   - **Action:** Click `#theme-toggle`.
   - **Expected:** `document.body` receives `data-theme="light"`, computed `body` background color switches from `#12131c` (`rgb(18, 19, 28)`) to `#f8fafc` (`rgb(248, 250, 252)`), `#theme-toggle` text changes to `🌙 Dark Mode`, and `localStorage.getItem('markcraft_theme')` stores `"light"`. Clicking again restores dark mode.
4. **Responsive Split-Pane Layout**
   - **Expected:** On desktop (`1280×800`), `.workspace` uses `flex-direction: row` with `.editor-pane` left of `.preview-pane`. On mobile (`375×812`), `.workspace` switches to `flex-direction: column` with `.editor-pane` above `.preview-pane`.

### Run Automated Walkthrough Check

```bash
node tests/course/r60-t037.mjs
```

Exits `0` when all DOM, event, layout, and error-free assertions pass; exits non-zero on failure.

---

## ▶️ Usage

1. Launch the application.
2. Enter Markdown syntax in the editor.
3. View the rendered preview instantly.
4. Edit and format content in real time.
5. Use it for documentation, blogs, or notes.

---

## 🎯 Features Demonstrated

- Live Preview
- Markdown Rendering
- DOM Manipulation
- Responsive Design
- Interactive User Interface

---

## 🔮 Future Enhancements

- Export as PDF
- Export as HTML
- Syntax highlighting
- Dark mode
- Auto-save
- File upload/download
- Split-screen editing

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