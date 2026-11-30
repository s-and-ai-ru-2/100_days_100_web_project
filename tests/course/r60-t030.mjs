#!/usr/bin/env node
/**
 * R60-T030 — Catch a plausible UI regression: public/Tic Tac Toe game
 *
 * Anchors: #menuScreen, #btnStart, #gameScreen, #btnBack.
 *
 * 1. Main visible behaviour on the real page (1280px and 375px): the menu shows,
 *    Start switches to the game screen, X/O play, Back returns to the menu.
 * 2. Regression: Back or Reset pressed while the bot is "thinking" must not let
 *    the old bot move land on the new board.
 * 3. Deliberate fixture mutations, applied ONLY to the copy of the file served
 *    to this browser (the files on disk are never changed):
 *      - event binding: Back button's click listener removed (script.js)
 *      - style rule: `pointer-events: all` removed from `.screen.active` (style.css)
 *    The same assertions that pass on the real page must fail on each mutation,
 *    for the intended behavioural reason.
 *
 * Run: node tests/course/r60-t030.mjs      (exit 0 = all pass, 1 = any failure)
 * Env: R60_RUN_LABEL=baseline|after, R60_NEGATIVE_CONTROL=1, R60_PYTHON=python3
 */

import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE_PATH = "/public/Tic%20Tac%20Toe%20game/index.html";
const APP_DIR = path.join(ROOT, "public", "Tic Tac Toe game");
const LABEL = process.env.R60_RUN_LABEL || "after";
const NEGATIVE = process.env.R60_NEGATIVE_CONTROL === "1";
const PYTHON = process.env.R60_PYTHON || "python3";
const WORK_DIR = path.join(ROOT, "work", "R60-T030");
const SHOT_DIR = path.join(WORK_DIR, "screenshots", LABEL);

const results = [];
let server;
let browser;

const log = (m) => process.stdout.write(m + "\n");

async function check(scenario, name, input, expected, getActual) {
  let actual, pass = false, error;
  try {
    actual = await getActual();
    assert.deepStrictEqual(actual, expected);
    pass = true;
  } catch (err) {
    error = err instanceof assert.AssertionError ? "assertion failed" : String(err?.message || err);
  }
  results.push({ scenario, check: name, input, expected, actual, pass, ...(error ? { error } : {}) });
  log(`  ${pass ? "PASS" : "FAIL"}  [${scenario}] ${name}` +
    (pass ? "" : `  expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)} (${error})`));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function startServer() {
  const port = await freePort();
  const child = spawn(PYTHON, ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: ROOT, stdio: ["ignore", "ignore", "pipe"], detached: process.platform !== "win32",
  });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const base = `http://127.0.0.1:${port}`;
  const url = base + PAGE_PATH;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited early: ${stderr}`);
    try { if ((await fetch(url)).ok) return { child, base, url }; } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server not ready within 20s at ${url}`);
}

function stopServer() {
  if (!server?.child || server.child.exitCode !== null) return;
  try {
    if (process.platform !== "win32") process.kill(-server.child.pid, "SIGTERM");
    else server.child.kill();
  } catch { try { server.child.kill("SIGKILL"); } catch { /* gone */ } }
}

/* ── Fixture mutations (served copy only) ── */
const MUTATIONS = {
  "unbound-back-button": {
    file: "script.js",
    from: "DOM.buttons.back.addEventListener('click', backToMenu);",
    to: "/* R60-T030 fixture: Back button listener removed */",
  },
  "screen-pointer-events-removed": {
    file: "style.css",
    from: "    pointer-events: all;\n",
    to: "    /* R60-T030 fixture: pointer-events: all removed */\n",
  },
};

async function openPage({ width = 1280, mutation = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  context.setDefaultTimeout(5000);
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }));
  let applied = false;
  if (mutation) {
    const m = MUTATIONS[mutation];
    await context.route(new RegExp(`/Tic%20Tac%20Toe%20game/${m.file.replace(".", "\\.")}`), async (route) => {
      const original = readFileSync(path.join(APP_DIR, m.file), "utf8").replace(/\r\n/g, "\n");
      applied = original.includes(m.from);
      await route.fulfill({
        status: 200,
        contentType: m.file.endsWith(".js") ? "application/javascript" : "text/css",
        body: original.replace(m.from, m.to),
      });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  await page.goto(server.url, { waitUntil: "load" });
  return { context, page, errors, wasApplied: () => applied };
}

/** Which screen is really shown and usable (class, opacity after the 0.3s transition, hit-testing). */
async function screens(page) {
  await page.waitForTimeout(400); // let the 0.3s screen transition finish
  return page.evaluate(() => {
    const info = (id) => {
      const el = document.getElementById(id);
      const cs = getComputedStyle(el);
      return { active: el.classList.contains("active"), opacity: cs.opacity, pointerEvents: cs.pointerEvents };
    };
    const hit = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && (top === el || el.contains(top));
    };
    return { menu: info("menuScreen"), game: info("gameScreen"), startClickable: hit("btnStart"), backClickable: hit("btnBack") };
  });
}

const MENU_SHOWN = {
  menu: { active: true, opacity: "1", pointerEvents: "all" },
  game: { active: false, opacity: "0", pointerEvents: "none" },
  startClickable: true, backClickable: false,
};
const GAME_SHOWN = {
  menu: { active: false, opacity: "0", pointerEvents: "none" },
  game: { active: true, opacity: "1", pointerEvents: "all" },
  startClickable: false, backClickable: true,
};

const boardState = (page) => page.evaluate(() => ({
  cells: [...document.querySelectorAll("#board .cell")].map((c) => c.textContent),
  turn: document.getElementById("turnText").textContent,
  scores: [document.getElementById("scoreX").textContent, document.getElementById("scoreO").textContent],
}));

/** Click a cell like a user would (the cells are divs). */
const clickCell = (page, i) => page.click(`#board .cell[data-index="${i}"]`);

/* 1 ── Main visible behaviour ── */
async function mainBehaviour(width) {
  const S = `main-${width}`;
  const { context, page, errors } = await openPage({ width });

  await check(S, "menu is shown first, Start is clickable", "page load", MENU_SHOWN, () => screens(page));
  await check(S, "menu content", "page load", { title: "TIC TAC TOE", start: "🤖 Challenge AI" },
    async () => ({ title: (await page.textContent(".game-title")).replace(/\s+/g, " ").trim(),
                   start: (await page.textContent("#btnStart")).replace(/\s+/g, " ").trim() }));

  await page.click("#btnStart");
  await check(S, "Start shows the game screen, Back is clickable", "click #btnStart", GAME_SHOWN, () => screens(page));
  await check(S, "fresh board, your turn, scores 0-0", "click #btnStart",
    { cells: Array(9).fill(""), turn: "Your Turn", scores: ["0", "0"] }, () => boardState(page));

  await clickCell(page, 0);
  await check(S, "X placed, bot thinking", "click cell 0", { cell0: "X", turn: "Bot is thinking..." },
    async () => { const b = await boardState(page); return { cell0: b.cells[0], turn: b.turn }; });
  await page.waitForFunction(() => document.getElementById("turnText").textContent === "Your Turn", null, { timeout: 3000 }).catch(() => {});
  await check(S, "bot answers in the centre, turn returns", "wait for bot",
    { cells: ["X", "", "", "", NEGATIVE ? "X" : "O", "", "", "", ""], turn: "Your Turn", scores: ["0", "0"] }, () => boardState(page));

  await check(S, "layout: 3x3 board of equal square cells inside the viewport", `${width}px`,
    { columns: 3, cells: 9, square: true, equal: true, fits: true, sideScroll: false },
    () => page.evaluate(() => {
      const board = document.getElementById("board");
      // offsetWidth/Height = layout size, unaffected by the pop-in transform animation
      const sizes = [...board.querySelectorAll(".cell")].map((c) => [c.offsetWidth, c.offsetHeight]);
      const b = board.getBoundingClientRect();
      return {
        columns: getComputedStyle(board).gridTemplateColumns.split(" ").length,
        cells: sizes.length,
        square: sizes.every(([w, h]) => w === h),
        equal: sizes.every(([w, h]) => w === sizes[0][0] && h === sizes[0][1]),
        fits: b.left >= 0 && b.right <= document.documentElement.clientWidth,
        sideScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    }));
  await page.screenshot({ path: path.join(SHOT_DIR, `${S}-game.png`) });

  await page.click("#btnBack");
  await check(S, "Back returns to the menu", "click #btnBack", MENU_SHOWN, () => screens(page));
  await page.click("#btnStart");
  await check(S, "Start again gives a clean board", "click #btnStart again",
    { cells: Array(9).fill(""), turn: "Your Turn", scores: ["0", "0"] }, () => boardState(page));
  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

/* 2 ── Regression: stale bot move after Back or Reset ── */
async function staleBotMove(action) {
  const S = `stale-bot-move-${action}`;
  const { context, page, errors } = await openPage();
  await page.click("#btnStart");
  await clickCell(page, 0);                       // bot is now "thinking" (600ms timer)
  if (action === "back") {
    await page.click("#btnBack");                 // leave mid-move…
    await page.click("#btnStart");                // …and start a new game at once
  } else {
    await page.click("#btnReset");                // restart mid-move
  }
  await page.waitForTimeout(1500);                // longer than the bot's 600ms delay
  await check(S, `${action === "back" ? "Back + Start" : "Reset"} while bot thinks: new board stays empty, your turn`,
    `cell 0, ${action === "back" ? "Back, Start" : "Reset"}, wait 1.5s`,
    { cells: Array(9).fill(""), turn: "Your Turn", scores: ["0", "0"] }, () => boardState(page));

  await clickCell(page, 0);
  await page.waitForFunction(() => document.getElementById("turnText").textContent === "Your Turn", null, { timeout: 3000 }).catch(() => {});
  await check(S, "normal play still works afterwards", "cell 0, wait for bot",
    { cells: ["X", "", "", "", "O", "", "", "", ""], turn: "Your Turn" },
    async () => { const b = await boardState(page); return { cells: b.cells, turn: b.turn }; });
  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

/* 3 ── Deliberate fixture mutations must be caught ── */
async function mutation(name) {
  const S = `fixture-${name}`;
  const { context, page, errors, wasApplied } = await openPage({ mutation: name });
  let facts;
  if (name === "unbound-back-button") {
    await page.click("#btnStart");
    await page.click("#btnBack");
    facts = await screens(page);
    await check(S, "mutation was applied to the served copy", "route script.js", true, async () => wasApplied());
    await check(S, "Back assertion FAILS on the mutation (detected)", "click #btnStart, #btnBack",
      { detected: true, reason: "menu not shown after Back; game screen still active" },
      async () => ({
        detected: JSON.stringify(facts) !== JSON.stringify(MENU_SHOWN),
        reason: !facts.menu.active && facts.game.active ? "menu not shown after Back; game screen still active" : JSON.stringify(facts),
      }));
  } else {
    facts = await screens(page);
    await check(S, "mutation was applied to the served copy", "route style.css", true, async () => wasApplied());
    await check(S, "menu assertion FAILS on the mutation (detected)", "page load",
      { detected: true, reason: "active menu ignores the pointer, so Start cannot be clicked" },
      async () => ({
        detected: JSON.stringify(facts) !== JSON.stringify(MENU_SHOWN),
        reason: facts.menu.pointerEvents === "none" && !facts.startClickable
          ? "active menu ignores the pointer, so Start cannot be clicked" : JSON.stringify(facts),
      }));
    await page.click("#btnStart", { timeout: 1500 }).catch(() => {});
    await check(S, "user click on Start does nothing (game never starts)", "try click #btnStart", false,
      () => page.evaluate(() => document.getElementById("gameScreen").classList.contains("active")));
  }
  await check(S, "no page errors from the mutation itself", "whole scenario", [], async () => errors);
  await context.close();
}

/* 4 ── The application on disk contains no mutation ── */
async function noMutationOnDisk() {
  const S = "app-on-disk";
  await check(S, "script.js still binds the Back button", "read script.js", true,
    async () => readFileSync(path.join(APP_DIR, "script.js"), "utf8").includes(MUTATIONS["unbound-back-button"].from));
  await check(S, "style.css .screen.active still has pointer-events: all", "read style.css", true,
    async () => /\.screen\.active\s*\{[^}]*pointer-events:\s*all;/.test(readFileSync(path.join(APP_DIR, "style.css"), "utf8")));
  await check(S, "no fixture marker in the app files", "grep R60-T030", false,
    async () => ["script.js", "style.css", "index.html"].some((f) => readFileSync(path.join(APP_DIR, f), "utf8").includes("R60-T030 fixture")));
}

function toolVersions(bv) {
  let python = "unknown";
  try { python = execFileSync(PYTHON, ["--version"], { encoding: "utf8" }).trim(); } catch { /* ignore */ }
  return { node: process.version, playwright: require("playwright/package.json").version, chromium: bv, python, os: `${os.type()} ${os.release()} ${os.arch()}` };
}

async function run(name, fn) {
  try { await fn(); } catch (err) {
    const msg = String(err.message).split("\n")[0];
    results.push({ scenario: name, check: "scenario completed", input: "-", expected: "no crash", actual: msg, pass: false });
    log(`  FAIL  [${name}] scenario crashed: ${msg}`);
  }
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });
  log(`R60-T030 check — run label "${LABEL}"${NEGATIVE ? " (NEGATIVE CONTROL)" : ""}`);
  server = await startServer();
  log(`server ready: ${server.url}`);
  browser = await chromium.launch();
  await run("main-1280", () => mainBehaviour(1280));
  await run("main-375", () => mainBehaviour(375));
  await run("stale-bot-move-back", () => staleBotMove("back"));
  await run("stale-bot-move-reset", () => staleBotMove("reset"));
  await run("fixture-unbound-back-button", () => mutation("unbound-back-button"));
  await run("fixture-screen-pointer-events-removed", () => mutation("screen-pointer-events-removed"));
  await run("app-on-disk", noMutationOnDisk);
  const failed = results.filter((r) => !r.pass);
  const summary = {
    task: "R60-T030", page: PAGE_PATH, label: LABEL, negativeControl: NEGATIVE,
    timestamp: new Date().toISOString(), toolVersions: toolVersions(browser.version()),
    totals: { checks: results.length, passed: results.length - failed.length, failed: failed.length },
    mutations: MUTATIONS,
    optionalRealDevice: "Not applicable: no permission or hardware feature involved.",
    results,
  };
  writeFileSync(path.join(WORK_DIR, `results-${LABEL}.json`), JSON.stringify(summary, null, 2) + "\n");
  log(`\n${summary.totals.passed}/${summary.totals.checks} checks passed → work/R60-T030/results-${LABEL}.json`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode = 1;
const cleanup = async () => { try { await browser?.close(); } catch { /* ignore */ } stopServer(); };
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
try { exitCode = await main(); } catch (err) { console.error("R60-T030 check crashed:", err); exitCode = 1; } finally { await cleanup(); }
process.exit(exitCode);
