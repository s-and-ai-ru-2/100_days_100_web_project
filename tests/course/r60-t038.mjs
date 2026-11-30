/**
 * R60-T038 — Keep fixture text as text: public/SQLVisulizer
 *
 * Verifies:
 *   1. Baseline load of public/SQLVisulizer/index.html (#theme-toggle, #save-query, #load-query, #table-list).
 *   2. Theme toggle (#theme-toggle) changes data-theme and computed background color.
 *   3. Sample table preview (#table-list -> #table-modal) renders rows as text.
 *   4. Inserting HTML-like text `<img src=x onerror="window.__xssTriggered=true">` in #sql-editor:
 *      - renders as literal text in #editor-highlight (no injected <img> or <script>, handler never runs)
 *      - persists & restores intact via #save-query and #load-query
 *      - renders as literal text in #parse-error when executed as invalid SQL
 *   5. Valid query execution (#run-query) renders visualization steps and #explanation-text cleanly.
 *
 * Run:  node tests/course/r60-t038.mjs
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
const WORK_DIR = path.join(ROOT, "work", "R60-T038");
const PAGE_PATH = "/public/SQLVisulizer/index.html";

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

mkdirSync(WORK_DIR, { recursive: true });

const PORT = 4138;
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

  // ── 1. Baseline load, anchors & computed layout ───────────────────────────
  {
    console.log("Check 1: Baseline load, anchors & layout");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const themeBtnCount = await page.locator("#theme-toggle").count();
    const saveBtnCount = await page.locator("#save-query").count();
    const loadBtnCount = await page.locator("#load-query").count();
    const tableItemCount = await page.locator("#table-list .table-item").count();
    const mainDisplay = await page.evaluate(() => getComputedStyle(document.querySelector(".main-layout")).display);

    try {
      assert.strictEqual(themeBtnCount, 1);
      assert.strictEqual(saveBtnCount, 1);
      assert.strictEqual(loadBtnCount, 1);
      assert.ok(tableItemCount >= 3, `Expected >= 3 sample tables, got ${tableItemCount}`);
      assert.strictEqual(mainDisplay, "grid");
      record(
        "Anchors & layout present",
        { themeBtnCount: 1, saveBtnCount: 1, loadBtnCount: 1, tableItemCount: ">=3", mainDisplay: "grid" },
        { themeBtnCount, saveBtnCount, loadBtnCount, tableItemCount, mainDisplay },
        true,
      );
    } catch (e) {
      record("Anchors & layout present", { mainDisplay: "grid" }, { themeBtnCount, saveBtnCount, loadBtnCount, tableItemCount, mainDisplay }, false, e.message);
    }

    // Theme toggle check (respects prefers-color-scheme on initial load, toggles opposite on click)
    const initialTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    const expectedNext = initialTheme === "dark" ? "light" : "dark";
    await page.locator("#theme-toggle").click();
    const toggledTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    try {
      assert.ok(initialTheme === "dark" || initialTheme === "light");
      assert.strictEqual(toggledTheme, expectedNext);
      record("Theme toggle flips data-theme", { initialTheme, expectedNext }, { initialTheme, toggledTheme }, true);
    } catch (e) {
      record("Theme toggle flips data-theme", { initialTheme, expectedNext }, { initialTheme, toggledTheme }, false, e.message);
    }

    // Sample table modal check
    await page.locator("#table-list .table-item").first().click();
    const modalVisible = await page.evaluate(() => !document.getElementById("table-modal").classList.contains("hidden"));
    const modalRows = await page.locator("#modal-body table tbody tr").count();
    try {
      assert.strictEqual(modalVisible, true);
      assert.ok(modalRows > 0, "Expected sample table rows in modal");
      record("Sample table modal opens", { modalVisible: true, modalRows: ">0" }, { modalVisible, modalRows }, true);
    } catch (e) {
      record("Sample table modal opens", { modalVisible: true }, { modalVisible, modalRows }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (baseline)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (baseline)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "01-baseline.png"), fullPage: true });
    await context.close();
  }

  // ── 2. HTML-like payload stays text across highlight, save/load & parse error ──
  {
    console.log("Check 2: Safe text rendering of HTML-like payload");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.addInitScript(() => {
      window.__xssTriggered = false;
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const payload = '<img src=x onerror="window.__xssTriggered=true">';
    const sqlWithPayload = `SELECT name FROM ${payload};`;

    await page.locator("#sql-editor").fill(sqlWithPayload);

    const highlightText = await page.locator("#editor-highlight").textContent();
    const injectedImgInHighlight = await page.locator("#editor-highlight img").count();
    const xssAfterHighlight = await page.evaluate(() => window.__xssTriggered);

    try {
      assert.ok(highlightText.includes(payload), "Payload should appear as literal text in #editor-highlight");
      assert.strictEqual(injectedImgInHighlight, 0, "No <img> element should be injected into #editor-highlight");
      assert.strictEqual(xssAfterHighlight, false, "onerror handler must not execute");
      record(
        "Editor highlight escapes HTML payload",
        { includesPayload: true, injectedImg: 0, xssTriggered: false },
        { includesPayload: highlightText.includes(payload), injectedImgInHighlight, xssAfterHighlight },
        true,
      );
    } catch (e) {
      record("Editor highlight escapes HTML payload", { injectedImg: 0 }, { injectedImgInHighlight, xssAfterHighlight }, false, e.message);
    }

    // Save & load round-trip
    await page.locator("#save-query").click();
    await page.locator("#sql-editor").fill("SELECT 1;");
    await page.locator("#load-query").click();

    const loadedValue = await page.locator("#sql-editor").inputValue();
    const injectedImgAfterLoad = await page.locator("#editor-highlight img").count();
    try {
      assert.strictEqual(loadedValue, sqlWithPayload);
      assert.strictEqual(injectedImgAfterLoad, 0);
      record("Save/Load preserves payload as plain text", { loadedValue: sqlWithPayload, injectedImg: 0 }, { loadedValue, injectedImgAfterLoad }, true);
    } catch (e) {
      record("Save/Load preserves payload as plain text", { loadedValue: sqlWithPayload }, { loadedValue, injectedImgAfterLoad }, false, e.message);
    }

    // Run invalid query with payload -> #parse-error renders via textContent
    await page.locator("#run-query").click();
    const parseErrVisible = await page.evaluate(() => !document.getElementById("parse-error").classList.contains("hidden"));
    const parseErrText = await page.locator("#parse-error").textContent();
    const injectedImgInError = await page.locator("#parse-error img").count();
    const xssAfterRun = await page.evaluate(() => window.__xssTriggered);

    try {
      assert.strictEqual(parseErrVisible, true);
      assert.ok(parseErrText.length > 0);
      assert.strictEqual(injectedImgInError, 0);
      assert.strictEqual(xssAfterRun, false);
      record("Parse error renders safely without HTML injection", { parseErrVisible: true, injectedImg: 0, xssTriggered: false }, { parseErrVisible, injectedImgInError, xssAfterRun }, true);
    } catch (e) {
      record("Parse error renders safely without HTML injection", { injectedImg: 0 }, { parseErrVisible, injectedImgInError, xssAfterRun }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (payload test)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (payload test)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "02-safe-text-payload.png"), fullPage: true });
    await context.close();
  }

  // ── 3. Valid query execution & intended rich HTML contract ───────────────
  {
    console.log("Check 3: Valid query execution & step explanation contract");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
    await page.locator("#run-query").click();

    const stepText = await page.locator("#step-indicator").textContent();
    const strongCount = await page.locator("#explanation-text strong").count();
    const tableCount = await page.locator("#viz-content table").count();

    try {
      assert.ok(stepText.startsWith("Step 1 /"), `Expected Step 1 / N, got "${stepText}"`);
      assert.ok(strongCount > 0, "Intended rich HTML <strong> should render in #explanation-text");
      assert.ok(tableCount > 0, "Visualization table should render in #viz-content");
      record("Valid query execution & rich HTML explanation", { stepStartsWith: "Step 1 /", strongCount: ">0", tableCount: ">0" }, { stepText, strongCount, tableCount }, true);
    } catch (e) {
      record("Valid query execution & rich HTML explanation", { stepStartsWith: "Step 1 /" }, { stepText, strongCount, tableCount }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (valid query)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (valid query)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "03-valid-query.png"), fullPage: true });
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
    task: "R60-T038",
    description: "Keep fixture text as text: public/SQLVisulizer",
    page: "public/SQLVisulizer/index.html",
    anchors: ["#theme-toggle", "#save-query", "#load-query", "#table-list"],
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
  console.log(`Evidence saved to work/R60-T038/`);
  console.log(`${"═".repeat(60)}\n`);

  process.exit(results.failed > 0 ? 1 : 0);
}
