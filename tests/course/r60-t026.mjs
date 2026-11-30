#!/usr/bin/env node
/**
 * R60-T026 — Cute Calculator: localStorage-backed history, feature-present and
 * feature-absent regression check.
 *
 * Page:     public/cute-calculator/index.html
 * Anchors:  #expression, #display, #historyPanel, #clearHistoryBtn
 * Feature:  calculation history is persisted with window.localStorage.
 *
 * Run:      node tests/course/r60-t026.mjs
 *
 * - Starts the README-documented local server (`python3 -m http.server`) from
 *   the repository root, waits until the page answers, and always stops it.
 * - Every scenario runs in a fresh browser context (no shared storage).
 * - "Feature absent" is simulated with init scripts (storage access throws a
 *   SecurityError, as in browsers with site data blocked). No real permission
 *   or hardware is needed.
 * - Any uncaught page error or console error fails the run.
 * - Exit code is 0 only when every required check passes, 1 otherwise.
 *
 * Optional env vars:
 *   R60_RUN_LABEL=baseline|after   names the evidence files (default "after")
 *   R60_NEGATIVE_CONTROL=1         deliberately expects a wrong result to prove
 *                                  the script exits non-zero on failure
 *   R60_PYTHON=python3             python executable used for the server
 */

import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE_PATH = "/public/cute-calculator/index.html";
const STORAGE_KEY = "cuteCalculatorHistory";
const LABEL = process.env.R60_RUN_LABEL || "after";
const NEGATIVE = process.env.R60_NEGATIVE_CONTROL === "1";
const PYTHON = process.env.R60_PYTHON || "python3";
const WORK_DIR = path.join(ROOT, "work", "R60-T026");
const SHOT_DIR = path.join(WORK_DIR, "screenshots", LABEL);

const results = [];
let server;
let browser;

/* ───────────────────────── helpers ───────────────────────── */

function log(msg) {
  process.stdout.write(msg + "\n");
}

async function check(scenario, name, input, expected, getActual) {
  let actual;
  let pass = false;
  let error;
  try {
    actual = await getActual();
    assert.deepStrictEqual(actual, expected);
    pass = true;
  } catch (err) {
    error = err instanceof assert.AssertionError ? "assertion failed" : String(err?.message || err);
  }
  results.push({ scenario, check: name, input, expected, actual, pass, ...(error ? { error } : {}) });
  log(`  ${pass ? "PASS" : "FAIL"}  [${scenario}] ${name}` + (pass ? "" : `  expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}${error ? " (" + error + ")" : ""}`));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  // Documented in README.md ("Or use a local server (recommended)").
  const child = spawn(PYTHON, ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "pipe"],
    detached: process.platform !== "win32",
  });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const url = `http://127.0.0.1:${port}${PAGE_PATH}`;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited early: ${stderr}`);
    try {
      const res = await fetch(url);
      if (res.ok) return { child, url };
    } catch {
      /* not ready yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server not ready within 20s at ${url}`);
}

function stopServer() {
  if (!server?.child || server.child.exitCode !== null) return;
  try {
    if (process.platform !== "win32") process.kill(-server.child.pid, "SIGTERM");
    else server.child.kill();
  } catch {
    try { server.child.kill("SIGKILL"); } catch { /* already gone */ }
  }
}

/** Fresh context + page, external font requests stubbed so runs are offline-safe. */
async function openPage(initScript) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" })
  );
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  await page.goto(server.url, { waitUntil: "load" });
  return { context, page, errors };
}

const btn = (page, name) => page.getByRole("button", { name, exact: true });

async function pressSequence(page, keys) {
  for (const k of keys) await btn(page, k).click();
}

async function openHistory(page) {
  if (!(await page.locator("#historyPanel").evaluate((el) => el.classList.contains("open")))) {
    await page.getByTitle("History", { exact: true }).click();
  }
}

const historyItems = (page) => page.locator("#historyPanel .history-item").allTextContents();

/** Layout facts for the anchors, measured from the rendered page. */
function layout(page) {
  return page.evaluate(() => {
    const r = (sel) => {
      const b = document.querySelector(sel).getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right };
    };
    const calc = r(".calculator");
    const panel = r("#historyPanel");
    const disp = r(".display-wrapper");
    const inside = (a, o) => a.x >= o.x - 0.5 && a.y >= o.y - 0.5 && a.right <= o.right + 0.5 && a.bottom <= o.bottom + 0.5;
    const overlap = (a, b) => !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);
    return {
      panelDisplay: getComputedStyle(document.querySelector("#historyPanel")).display,
      panelHasSize: panel.w > 0 && panel.h > 0,
      panelInsideCalculator: inside(panel, calc),
      panelOverlapsDisplay: overlap(panel, disp),
      panelBelowDisplay: panel.y >= disp.bottom - 0.5,
      calculatorInViewport: calc.x >= 0 && calc.y >= 0 && calc.right <= innerWidth && calc.bottom <= innerHeight,
      gridColumns: getComputedStyle(document.querySelector(".buttons")).gridTemplateColumns.split(" ").length,
    };
  });
}

/* Init scripts that remove the feature. */
const STORAGE_THROWS_ON_ACCESS = () => {
  // Like Chrome/Safari with "block all site data": touching window.localStorage throws.
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() { throw new DOMException("The operation is insecure.", "SecurityError"); },
  });
};
const STORAGE_METHODS_THROW = () => {
  // Storage object exists but every read/write is refused (e.g. quota 0 / private mode).
  const deny = () => { throw new DOMException("Storage disabled", "SecurityError"); };
  Storage.prototype.getItem = deny;
  Storage.prototype.setItem = deny;
  Storage.prototype.removeItem = deny;
};

/* ───────────────────────── scenarios ───────────────────────── */

async function scenarioFeaturePresent() {
  const S = "feature-present";
  const { context, page, errors } = await openPage();

  await check(S, "anchors exist and #expression/#display visible", "page load", true, async () =>
    (await page.locator("#expression").count()) === 1 &&
    (await page.locator("#historyPanel").count()) === 1 &&
    (await page.locator("#clearHistoryBtn").count()) === 1 &&
    (await page.locator("#display").isVisible())
  );
  await check(S, "initial state: empty display, clear disabled", "page load", { display: "", expression: "", clearDisabled: true },
    async () => ({
      display: await page.inputValue("#display"),
      expression: await page.textContent("#expression"),
      clearDisabled: await page.isDisabled("#clearHistoryBtn"),
    }));

  await pressSequence(page, ["7", "+", "8"]);
  await check(S, "#expression previews typed input", "click 7 + 8", "7+8", () => page.textContent("#expression"));
  await btn(page, "=").click();
  await check(S, "#display shows result", "click 7 + 8 =", NEGATIVE ? "16" : "15", () => page.inputValue("#display"));
  await check(S, "#expression shows finished expression", "click 7 + 8 =", "7+8 =", () => page.textContent("#expression"));

  await page.keyboard.type("9*3");
  await page.keyboard.press("Enter");
  await check(S, "keyboard input calculates", "type 9*3 Enter", "27", () => page.inputValue("#display"));

  await check(S, "history persisted to localStorage", "after two calculations",
    [{ expr: "9*3", result: "27" }, { expr: "7+8", result: "15" }],
    async () => JSON.parse(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)));

  await openHistory(page);
  await check(S, "#historyPanel lists entries (newest first)", "open history", ["9×3 = 27", "7+8 = 15"], () => historyItems(page));
  await check(S, "no storage fallback note when storage works", "open history", false,
    () => page.locator("#historyStorageNote").isVisible().catch(() => false));
  await check(S, "computed layout of open panel", "open history",
    { panelDisplay: "block", panelHasSize: true, panelInsideCalculator: true, panelOverlapsDisplay: false,
      panelBelowDisplay: true, calculatorInViewport: true, gridColumns: 4 },
    () => layout(page));
  await page.locator(".calculator").screenshot({ path: path.join(SHOT_DIR, `${S}-history-open.png`) });

  // Persistence across reload in the same context.
  await page.reload({ waitUntil: "load" });
  await openHistory(page);
  await check(S, "history survives reload", "reload page", ["9×3 = 27", "7+8 = 15"], () => historyItems(page));

  // Clear history via confirmation dialog.
  await page.click("#clearHistoryBtn");
  await check(S, "clear opens confirmation dialog", "click #clearHistoryBtn", "false",
    () => page.getAttribute("#clearHistoryOverlay", "aria-hidden"));
  await page.click("#confirmClearHistory");
  await check(S, "clear empties panel, storage and disables button", "confirm clear",
    { items: [], stored: null, clearDisabled: true, emptyVisible: true },
    async () => ({
      items: await historyItems(page),
      stored: await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY),
      clearDisabled: await page.isDisabled("#clearHistoryBtn"),
      emptyVisible: await page.isVisible("#historyEmpty"),
    }));

  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

async function scenarioFeatureAbsent(variant, initScript) {
  const S = `feature-absent:${variant}`;
  const { context, page, errors } = await openPage(initScript);

  await check(S, "storage really is unavailable (stub active)", "init script", true, () =>
    page.evaluate(() => { try { localStorage.setItem("__probe", "1"); return false; } catch { return true; } }));

  await pressSequence(page, ["1", "2", "×", "3"]);
  await btn(page, "=").click();
  await check(S, "calculator core still works", "click 1 2 × 3 =", NEGATIVE ? "37" : "36", () => page.inputValue("#display"));
  await check(S, "#expression still updates", "click 1 2 × 3 =", "12×3 =", () => page.textContent("#expression"));

  await openHistory(page);
  await check(S, "session history still listed", "open history", ["12×3 = 36"], () => historyItems(page));
  await check(S, "explicit fallback text is shown", "open history", true,
    () => page.locator("#historyStorageNote").isVisible().catch(() => false));
  await check(S, "fallback text explains session-only history", "open history", true, async () =>
    /session/i.test((await page.locator("#historyStorageNote").textContent().catch(() => "")) || ""));
  await check(S, "panel marks storage as unavailable", "open history", "unavailable",
    () => page.getAttribute("#historyPanel", "data-storage"));
  await check(S, "computed layout of open panel", "open history",
    { panelDisplay: "block", panelHasSize: true, panelInsideCalculator: true, panelOverlapsDisplay: false,
      panelBelowDisplay: true, calculatorInViewport: true, gridColumns: 4 },
    () => layout(page));
  await page.locator(".calculator").screenshot({ path: path.join(SHOT_DIR, `${S.replace(":", "-")}-history-open.png`) });

  await page.click("#clearHistoryBtn");
  await check(S, "confirm dialog does not promise permanent storage removal", "click #clearHistoryBtn", false,
    async () => /saved calculations/i.test(await page.textContent("#clearHistoryMessage")));
  await page.click("#confirmClearHistory");
  await check(S, "session clear still works", "confirm clear", { items: [], clearDisabled: true },
    async () => ({ items: await historyItems(page), clearDisabled: await page.isDisabled("#clearHistoryBtn") }));

  await page.reload({ waitUntil: "load" });
  await openHistory(page);
  await check(S, "nothing pretends to persist after reload", "reload page", { items: [], noteVisible: true },
    async () => ({
      items: await historyItems(page),
      noteVisible: await page.locator("#historyStorageNote").isVisible().catch(() => false),
    }));

  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

/* ───────────────────────── main ───────────────────────── */

function toolVersions(browserVersion) {
  let python = "unknown";
  try { python = execFileSync(PYTHON, ["--version"], { encoding: "utf8" }).trim(); } catch { /* ignore */ }
  return {
    node: process.version,
    playwright: require("playwright/package.json").version,
    chromium: browserVersion,
    python,
    os: `${os.type()} ${os.release()} ${os.arch()}`,
  };
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });
  log(`R60-T026 check — run label "${LABEL}"${NEGATIVE ? " (NEGATIVE CONTROL: expects wrong values)" : ""}`);
  server = await startServer();
  log(`server ready: ${server.url}`);
  browser = await chromium.launch();

  await scenarioFeaturePresent();
  await scenarioFeatureAbsent("localStorage-getter-throws", STORAGE_THROWS_ON_ACCESS);
  await scenarioFeatureAbsent("storage-methods-throw", STORAGE_METHODS_THROW);

  const failed = results.filter((r) => !r.pass);
  const summary = {
    task: "R60-T026",
    page: PAGE_PATH,
    label: LABEL,
    negativeControl: NEGATIVE,
    timestamp: new Date().toISOString(),
    toolVersions: toolVersions(browser.version()),
    totals: { checks: results.length, passed: results.length - failed.length, failed: failed.length },
    optionalRealDevice: "Not required: storage loss is stubbed. No real-device results recorded.",
    results,
  };
  writeFileSync(path.join(WORK_DIR, `results-${LABEL}.json`), JSON.stringify(summary, null, 2) + "\n");
  log(`\n${summary.totals.passed}/${summary.totals.checks} checks passed → work/R60-T026/results-${LABEL}.json`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode = 1;
const cleanup = async () => {
  try { await browser?.close(); } catch { /* ignore */ }
  stopServer();
};
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });

try {
  exitCode = await main();
} catch (err) {
  console.error("R60-T026 check crashed:", err);
  exitCode = 1;
} finally {
  await cleanup();
}
process.exit(exitCode);
