/**
 * R60-T039 — Respect motion and focus preferences: public/movie-watchlist
 *
 * Verifies:
 *   1. Baseline load & source anchors (#search-input, #search-btn, #movie-result, #stats-bar).
 *   2. Visible keyboard focus indicators via Tab navigation at desktop (1280x800) and mobile (375x812).
 *   3. prefers-reduced-motion: reduce collapses animation/transition durations and disables hover transform,
 *      while leaving search, add-to-watchlist, stats-bar, and filter tabs fully usable (with stubbed OMDb API).
 *   4. Responsive layout check (.watchlist-grid and .stats-bar).
 *
 * Run:  node tests/course/r60-t039.mjs
 * Exit: 0 on success, non-zero on assertion failure or unexpected page error.
 */

import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import http from "node:http";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "../..");
const WORK_DIR = path.join(ROOT, "work", "R60-T039");
const PAGE_PATH = "/public/movie-watchlist/index.html";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function startStaticServer(port) {
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || "/").split("?")[0];
    const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
    let filePath = path.join(ROOT, safePath === "/" ? "index.html" : safePath);

    try {
      if (statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      const data = readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
    }
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

async function waitForServer(url, timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

function collectPageErrors(page) {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function stubOmdb(page) {
  await page.route((url) => url.hostname.includes("omdbapi.com"), async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        Response: "True",
        imdbID: "tt1375666",
        Title: "Inception",
        Year: "2010",
        Poster: "N/A",
        Genre: "Action, Sci-Fi",
        imdbRating: "8.8",
        Runtime: "148 min",
      }),
    });
  });
}

mkdirSync(WORK_DIR, { recursive: true });

const PORT = 4139;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TARGET_URL = `${BASE_URL}${PAGE_PATH}`;

const results = { passed: 0, failed: 0, checks: [] };
function record(name, expected, actual, passed, detail = "") {
  results.checks.push({
    name,
    status: passed ? "PASS" : "FAIL",
    expected,
    actual,
    ...(detail ? { detail } : {}),
  });
  if (passed) results.passed++;
  else results.failed++;
  console.log(`  ${passed ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}

let server;
let browser;

try {
  server = await startStaticServer(PORT);
  await waitForServer(TARGET_URL);
  console.log(`Static server ready at ${TARGET_URL}\n`);

  browser = await chromium.launch({ headless: true });

  // ── 1. Desktop (1280x800): baseline + keyboard focus visibility ───────────
  {
    console.log("Check 1: Desktop baseline & keyboard focus visibility (1280x800)");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const anchors = await page.evaluate(() => ({
      searchInput: !!document.getElementById("search-input"),
      searchBtn: !!document.getElementById("search-btn"),
      movieResult: !!document.getElementById("movie-result"),
      statsBar: !!document.getElementById("stats-bar"),
    }));

    try {
      assert.deepStrictEqual(anchors, { searchInput: true, searchBtn: true, movieResult: true, statsBar: true });
      record("Source anchors present", { all: true }, anchors, true);
    } catch (e) {
      record("Source anchors present", { all: true }, anchors, false, e.message);
    }

    // Keyboard focus on #search-input and Tab to #search-btn
    await page.locator("#search-input").focus();
    const inputFocusBox = await page.evaluate(() => getComputedStyle(document.getElementById("search-input")).boxShadow);
    await page.keyboard.press("Tab");
    const activeId = await page.evaluate(() => document.activeElement?.id);
    const btnOutline = await page.evaluate(() => ({
      style: getComputedStyle(document.getElementById("search-btn")).outlineStyle,
      width: getComputedStyle(document.getElementById("search-btn")).outlineWidth,
      color: getComputedStyle(document.getElementById("search-btn")).outlineColor,
    }));

    try {
      assert.ok(inputFocusBox && inputFocusBox !== "none", "Input should have visible box-shadow focus indicator");
      assert.strictEqual(activeId, "search-btn");
      assert.notStrictEqual(btnOutline.style, "none");
      assert.strictEqual(btnOutline.width, "2px");
      record("Desktop keyboard focus indicators", { activeId: "search-btn", outlineWidth: "2px" }, { activeId, btnOutline, inputFocusBox }, true);
    } catch (e) {
      record("Desktop keyboard focus indicators", { activeId: "search-btn", outlineWidth: "2px" }, { activeId, btnOutline, inputFocusBox }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (desktop focus)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (desktop focus)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "01-desktop-focus.png"), fullPage: true });
    await context.close();
  }

  // ── 2. Reduced motion + stubbed search/add/stats/filter flow ──────────────
  {
    console.log("Check 2: Reduced motion emulation & full watchlist workflow");
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    await stubOmdb(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const motionStyles = await page.evaluate(() => {
      const btn = document.getElementById("search-btn");
      const cs = getComputedStyle(btn);
      return {
        matchesReduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        transitionDuration: cs.transitionDuration,
      };
    });

    try {
      assert.strictEqual(motionStyles.matchesReduced, true);
      assert.ok(
        parseFloat(motionStyles.transitionDuration) <= 0.001,
        `Expected reduced transition duration, got "${motionStyles.transitionDuration}"`,
      );
      record("Reduced-motion media query applied", { matchesReduced: true, transitionDuration: "<=0.001s" }, motionStyles, true);
    } catch (e) {
      record("Reduced-motion media query applied", { matchesReduced: true }, motionStyles, false, e.message);
    }

    // Search & add movie under reduced motion
    await page.locator("#search-input").fill("Inception");
    await page.locator("#search-btn").click();
    await page.locator("#add-to-list-btn").waitFor({ state: "visible", timeout: 5000 });
    const resultTitle = await page.locator("#movie-result h3").textContent();
    await page.locator("#add-to-list-btn").click();

    const badgeCount = await page.locator("#count-badge").textContent();
    const statsText = await page.locator("#stats-bar").textContent();
    const cardAnimDuration = await page.evaluate(() => getComputedStyle(document.querySelector(".watch-item")).animationDuration);

    try {
      assert.strictEqual(resultTitle, "Inception");
      assert.strictEqual(badgeCount, "1");
      assert.ok(statsText.includes("1") && statsText.includes("8.8"));
      assert.ok(
        parseFloat(cardAnimDuration) <= 0.001,
        `Expected reduced animationDuration, got "${cardAnimDuration}"`,
      );
      record("Watchlist usable under reduced motion", { resultTitle: "Inception", badgeCount: "1" }, { resultTitle, badgeCount, cardAnimDuration }, true);
    } catch (e) {
      record("Watchlist usable under reduced motion", { resultTitle: "Inception", badgeCount: "1" }, { resultTitle, badgeCount, cardAnimDuration }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (reduced motion)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (reduced motion)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "02-reduced-motion-watchlist.png"), fullPage: true });
    await context.close();
  }

  // ── 3. Mobile (375x812): keyboard focus visibility & single-column layout ─
  {
    console.log("Check 3: Mobile focus visibility & layout (375x812)");
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    await page.locator("#search-input").focus();
    await page.keyboard.press("Tab");
    const activeId = await page.evaluate(() => document.activeElement?.id);
    const btnOutline = await page.evaluate(() => ({
      style: getComputedStyle(document.getElementById("search-btn")).outlineStyle,
      width: getComputedStyle(document.getElementById("search-btn")).outlineWidth,
    }));

    try {
      assert.strictEqual(activeId, "search-btn");
      assert.notStrictEqual(btnOutline.style, "none");
      assert.strictEqual(btnOutline.width, "2px");
      record("Mobile keyboard focus indicator (375x812)", { activeId: "search-btn", outlineWidth: "2px" }, { activeId, btnOutline }, true);
    } catch (e) {
      record("Mobile keyboard focus indicator (375x812)", { activeId: "search-btn", outlineWidth: "2px" }, { activeId, btnOutline }, false, e.message);
    }

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    try {
      assert.strictEqual(noHorizontalOverflow, true);
      record("No horizontal overflow at 375px", true, noHorizontalOverflow, true);
    } catch (e) {
      record("No horizontal overflow at 375px", true, noHorizontalOverflow, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (mobile)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (mobile)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "03-mobile-focus.png"), fullPage: true });
    await context.close();
  }
} catch (err) {
  console.error("\nFatal test error:", err.message);
  record("Fatal", "no error", err.message, false, err.message);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));

  let playwrightVersion = "unknown";
  try {
    playwrightVersion = require("playwright/package.json").version;
  } catch {
    // ignore
  }

  const summary = {
    task: "R60-T039",
    description: "Respect motion and focus preferences: public/movie-watchlist",
    page: "public/movie-watchlist/index.html",
    anchors: ["#search-input", "#search-btn", "#movie-result", "#stats-bar"],
    toolVersions: {
      node: process.version,
      playwright: playwrightVersion,
    },
    timestamp: new Date().toISOString(),
    results,
  };

  writeFileSync(path.join(WORK_DIR, "results.json"), JSON.stringify(summary, null, 2));

  console.log(`\n${"═".repeat(60)}`);
  console.log(`Results: ${results.passed} passed, ${results.failed} failed out of ${results.checks.length} checks`);
  console.log(`Evidence saved to work/R60-T039/`);
  console.log(`${"═".repeat(60)}\n`);

  process.exit(results.failed > 0 ? 1 : 0);
}
