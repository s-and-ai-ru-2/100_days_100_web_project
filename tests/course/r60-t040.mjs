/**
 * R60-T040 — Catch a plausible UI regression: public/StatisticsDashboard
 *
 * Verifies:
 *   1. Baseline load of public/StatisticsDashboard/index.html (#totalGamesInput, #xWinsInput, #oWinsInput, #drawsInput).
 *   2. Live input event updates summary displays & #winRateX, #saveStats persistence, validation, and #resetStats.
 *   3. Computed responsive layout (.stats-container grid on desktop & single-column on mobile <=480px).
 *   4. Deliberate temporary fixture mutation (disabling the `input` event listener in an isolated routed script.js)
 *      fails the exact same behavioral assertion for the intended reason, while leaving the real app unmutated.
 *
 * Run:  node tests/course/r60-t040.mjs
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
const WORK_DIR = path.join(ROOT, "work", "R60-T040");
const PAGE_PATH = "/public/StatisticsDashboard/index.html";
const SCRIPT_PATH = path.join(ROOT, "public", "StatisticsDashboard", "script.js");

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

/** Shared behavioral assertion: entering 10 total and 6 X wins updates summary & win rate. */
async function assertLiveSummaryWorks(page) {
  await page.locator("#totalGamesInput").fill("10");
  await page.locator("#xWinsInput").fill("6");
  await page.locator("#oWinsInput").fill("2");
  await page.locator("#drawsInput").fill("2");

  const totalDisplay = await page.locator("#totalGamesDisplay").textContent();
  const xDisplay = await page.locator("#xWinsDisplay").textContent();
  const oDisplay = await page.locator("#oWinsDisplay").textContent();
  const drawsDisplay = await page.locator("#drawsDisplay").textContent();
  const winRate = await page.locator("#winRateX").textContent();

  assert.strictEqual(totalDisplay, "10", `Expected totalGamesDisplay "10", got "${totalDisplay}"`);
  assert.strictEqual(xDisplay, "6", `Expected xWinsDisplay "6", got "${xDisplay}"`);
  assert.strictEqual(oDisplay, "2", `Expected oWinsDisplay "2", got "${oDisplay}"`);
  assert.strictEqual(drawsDisplay, "2", `Expected drawsDisplay "2", got "${drawsDisplay}"`);
  assert.strictEqual(winRate, "60.0%", `Expected winRateX "60.0%", got "${winRate}"`);

  return { totalDisplay, xDisplay, oDisplay, drawsDisplay, winRate };
}

mkdirSync(WORK_DIR, { recursive: true });

const PORT = 4140;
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

  // ── 1. Correct page: baseline, live summary, save, validation, reset ──────
  {
    console.log("Check 1: Correct application behavior (baseline, live update, save, reset)");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.addInitScript(() => {
      window.confirm = () => true;
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    // Baseline check
    const initial = await page.evaluate(() => ({
      total: document.getElementById("totalGamesInput")?.value,
      x: document.getElementById("xWinsInput")?.value,
      o: document.getElementById("oWinsInput")?.value,
      draws: document.getElementById("drawsInput")?.value,
      winRate: document.getElementById("winRateX")?.textContent,
    }));

    try {
      assert.deepStrictEqual(initial, { total: "0", x: "0", o: "0", draws: "0", winRate: "0%" });
      record("Baseline anchors & initial values", { total: "0", x: "0", o: "0", draws: "0", winRate: "0%" }, initial, true);
    } catch (e) {
      record("Baseline anchors & initial values", { total: "0", winRate: "0%" }, initial, false, e.message);
    }

    // Live summary update
    try {
      const actual = await assertLiveSummaryWorks(page);
      record("Live summary & win rate update", { totalDisplay: "10", winRate: "60.0%" }, actual, true);
    } catch (e) {
      record("Live summary & win rate update", { totalDisplay: "10", winRate: "60.0%" }, {}, false, e.message);
    }

    // Save & localStorage persistence
    await page.locator("#saveStats").click();
    const saveMsg = (await page.locator("#messageBox").textContent()).trim();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("stats") || "null"));
    try {
      assert.strictEqual(saveMsg, "Statistics saved successfully.");
      assert.deepStrictEqual(stored, { total: 10, xWins: 6, oWins: 2, draws: 2 });
      record("Save statistics & localStorage", { saveMsg: "Statistics saved successfully.", stored: { total: 10, xWins: 6, oWins: 2, draws: 2 } }, { saveMsg, stored }, true);
    } catch (e) {
      record("Save statistics & localStorage", { saveMsg: "Statistics saved successfully." }, { saveMsg, stored }, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "01-correct-saved.png"), fullPage: true });

    // Validation guard: total < wins + draws
    await page.locator("#totalGamesInput").fill("3");
    await page.locator("#saveStats").click();
    const errMsg = (await page.locator("#messageBox").textContent()).trim();
    try {
      assert.strictEqual(errMsg, "Total Games cannot be less than Wins + Draws.");
      record("Validation rejects total < wins + draws", "Total Games cannot be less than Wins + Draws.", errMsg, true);
    } catch (e) {
      record("Validation rejects total < wins + draws", "Total Games cannot be less than Wins + Draws.", errMsg, false, e.message);
    }

    // Reset statistics (confirm stubbed to true)
    await page.locator("#resetStats").click();
    const afterReset = await page.evaluate(() => ({
      total: document.getElementById("totalGamesInput").value,
      winRate: document.getElementById("winRateX").textContent,
    }));
    try {
      assert.deepStrictEqual(afterReset, { total: "0", winRate: "0%" });
      record("Reset statistics restores zeros", { total: "0", winRate: "0%" }, afterReset, true);
    } catch (e) {
      record("Reset statistics restores zeros", { total: "0", winRate: "0%" }, afterReset, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (correct page)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (correct page)", 0, pageErrors.length, false, e.message);
    }

    await context.close();
  }

  // ── 2. Computed responsive layout (desktop grid vs mobile 1fr) ────────────
  {
    console.log("Check 2: Computed responsive layout");
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dPage = await desktopCtx.newPage();
    await dPage.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
    const dDisplay = await dPage.evaluate(() => getComputedStyle(document.querySelector(".stats-container")).display);
    const dCols = await dPage.evaluate(() => getComputedStyle(document.querySelector(".stats-container")).gridTemplateColumns.split(" ").length);
    try {
      assert.strictEqual(dDisplay, "grid");
      assert.ok(dCols >= 2, `Expected >=2 columns on desktop, got ${dCols}`);
      record("Desktop grid layout (1280x800)", { display: "grid", cols: ">=2" }, { dDisplay, dCols }, true);
    } catch (e) {
      record("Desktop grid layout (1280x800)", { display: "grid", cols: ">=2" }, { dDisplay, dCols }, false, e.message);
    }
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const mPage = await mobileCtx.newPage();
    await mPage.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
    const mCols = await mPage.evaluate(() => getComputedStyle(document.querySelector(".stats-container")).gridTemplateColumns.split(" ").length);
    try {
      assert.strictEqual(mCols, 1, `Expected 1 column on 375px mobile, got ${mCols}`);
      record("Mobile single-column layout (375x812)", { cols: 1 }, { mCols }, true);
    } catch (e) {
      record("Mobile single-column layout (375x812)", { cols: 1 }, { mCols }, false, e.message);
    }
    await mobileCtx.close();
  }

  // ── 3. Deliberate fixture mutation: broken `input` event listener ─────────
  {
    console.log("Check 3: Deliberate temporary fixture mutation (broken input listener)");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    const originalScript = readFileSync(SCRIPT_PATH, "utf8");
    const mutatedScript = originalScript.replace(
      'input.addEventListener("input", () => {',
      'input.addEventListener("input_broken", () => {',
    );
    assert.notStrictEqual(mutatedScript, originalScript, "Mutation must modify script.js in memory");

    await page.route("**/public/StatisticsDashboard/script.js", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        body: mutatedScript,
      });
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    let caughtFailure = null;
    try {
      await assertLiveSummaryWorks(page);
    } catch (err) {
      caughtFailure = err.message;
    }

    try {
      assert.ok(caughtFailure !== null, "Mutated fixture MUST fail assertLiveSummaryWorks()");
      assert.ok(
        caughtFailure.includes('Expected totalGamesDisplay "10", got "0"'),
        `Expected failure due to stale "0" display, got: ${caughtFailure}`,
      );
      record(
        "Deliberate mutation fails for intended behavioral reason",
        'Assertion fails with totalGamesDisplay "0" instead of "10"',
        caughtFailure,
        true,
      );
    } catch (e) {
      record("Deliberate mutation fails for intended behavioral reason", "Assertion failure", caughtFailure, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (mutated fixture)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (mutated fixture)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "02-mutated-broken.png"), fullPage: true });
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
    task: "R60-T040",
    description: "Catch a plausible UI regression: public/StatisticsDashboard",
    page: "public/StatisticsDashboard/index.html",
    anchors: ["#totalGamesInput", "#xWinsInput", "#oWinsInput", "#drawsInput"],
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
  console.log(`Evidence saved to work/R60-T040/`);
  console.log(`${"═".repeat(60)}\n`);

  process.exit(results.failed > 0 ? 1 : 0);
}
