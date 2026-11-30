# ❌⭕ Tic Tac Toe Game

Tic Tac Toe is a classic two-player strategy game built using modern web technologies. Players take turns marking **X** and **O** on a 3×3 grid, with the objective of placing three of their symbols in a horizontal, vertical, or diagonal line before their opponent.

---

## ✨ Features

- ❌ Play as X against an unbeatable Minimax bot (O)
- ⭕ Interactive 3×3 game board
- 🏆 Automatic winner detection
- 🤝 Draw detection
- 🔄 Restart game functionality
- 📱 Responsive design
- ⚡ Fast and lightweight application

---

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript (ES6)

---

## 📂 Project Structure

```text
Tic_Tac_Toe/
│
├── index.html
├── style.css
├── script.js
└── README.md
```

---

## 🚀 Installation

Clone the repository

```bash
git clone <repository-url>
```

Navigate to the project folder

```bash
cd Tic_Tac_Toe
```

Open the application

- Open `index.html` in your browser
- OR use Live Server in Visual Studio Code

---

## ▶️ How to Play

1. Player X starts the game.
2. Players take turns placing their symbols.
3. The first player to align three symbols horizontally, vertically, or diagonally wins.
4. If all cells are filled without a winner, the game ends in a draw.
5. Click the restart button to play again.

---

## 🔮 Future Enhancements

- Single-player mode with AI
- Difficulty levels
- Scoreboard
- Sound effects
- Animations
- Online multiplayer
- Dark mode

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

---

## 🧪 Behaviour check

From the repository root: `node tests/course/r60-t030.mjs`. It records the main flow (menu → Challenge AI → game → Back), the bot's reply, and the board layout at 1280px and 375px. It also includes a regression for pressing Back/Reset while the bot is thinking. Two deliberately broken copies of the page are served **only to the test browser** (Back listener removed; `pointer-events: all` removed from `.screen.active`), and the check proves that its assertions catch both.
