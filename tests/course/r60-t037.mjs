/**
 * R60-T037 — Publish a tested walkthrough: public/Markdown_Editor
 *
 * Verifies:
 *   1. Baseline fresh load on public/Markdown_Editor/index.html (#word-count, #char-count, #read-time, #theme-toggle).
 *   2. Markdown editing & live analytics update + rendered DOM in #preview-output.
 *   3. Formatting toolbar interaction (bold button) & localStorage persistence.
 *   4. Theme toggle (#theme-toggle) DOM, computed backgroundColor, and localStorage state.
 *   5. Stubbed clipboard copy (#copy-btn) toast feedback.
 *   6. Computed responsive layout (.workspace row on desktop 1280x800, column on mobile 375x812).
 *
 * Run:  node tests/course/r60-t037.mjs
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
const WORK_DIR = path.join(ROOT, "work", "R60-T037");
const PAGE_PATH = "/public/Markdown_Editor/index.html";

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

const PORT = 4137;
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

  // ── 1. Baseline load in fresh context ──────────────────────────────────────
  {
    console.log("Check 1: Baseline load & anchor presence");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const words = await page.locator("#word-count").textContent();
    const chars = await page.locator("#char-count").textContent();
    const readTime = await page.locator("#read-time").textContent();
    const themeBtnText = (await page.locator("#theme-toggle").textContent()).trim();
    const bodyTheme = await page.evaluate(() => document.body.getAttribute("data-theme"));

    try {
      assert.strictEqual(words, "0");
      assert.strictEqual(chars, "0");
      assert.strictEqual(readTime, "1m");
      assert.ok(themeBtnText.includes("Light Mode"), `Expected Light Mode label, got "${themeBtnText}"`);
      assert.strictEqual(bodyTheme, null);
      record("Baseline anchors & initial state", { words: "0", chars: "0", readTime: "1m", themeBtnText: "Light Mode", bodyTheme: null }, { words, chars, readTime, themeBtnText, bodyTheme }, true);
    } catch (e) {
      record("Baseline anchors & initial state", { words: "0", chars: "0", readTime: "1m" }, { words, chars, readTime, themeBtnText, bodyTheme }, false, e.message);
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

  // ── 2. Markdown editing, live preview, analytics & formatting toolbar ─────
  {
    console.log("Check 2: Markdown editing, live analytics & formatting toolbar");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const sampleInput = "# Hello MarkCraft\n\nThis is **bold** text.";
    await page.locator("#markdown-input").fill(sampleInput);
    // Wait for 250ms debounce + render
    await page.waitForFunction(
      () => document.querySelector("#word-count")?.textContent === "7",
      null,
      { timeout: 3000 },
    );

    const words = await page.locator("#word-count").textContent();
    const chars = await page.locator("#char-count").textContent();
    const readTime = await page.locator("#read-time").textContent();
    const h1Text = await page.locator("#preview-output h1").textContent();
    const strongText = await page.locator("#preview-output strong").textContent();
    const cached = await page.evaluate(() => localStorage.getItem("markcraft_cache"));

    try {
      assert.strictEqual(words, "7");
      assert.strictEqual(chars, String(sampleInput.length));
      assert.strictEqual(readTime, "1m");
      assert.strictEqual(h1Text, "Hello MarkCraft");
      assert.strictEqual(strongText, "bold");
      assert.strictEqual(cached, sampleInput);
      record(
        "Live preview & analytics update",
        { words: "7", chars: String(sampleInput.length), readTime: "1m", h1Text: "Hello MarkCraft", strongText: "bold" },
        { words, chars, readTime, h1Text, strongText },
        true,
      );
    } catch (e) {
      record("Live preview & analytics update", { words: "7" }, { words, chars, readTime, h1Text, strongText }, false, e.message);
    }

    // Formatting toolbar bold button appends **bold text** when collapsed at end
    await page.locator('.fmt-btn[data-action="bold"]').click();
    const afterBoldChars = await page.locator("#char-count").textContent();
    const strongCount = await page.locator("#preview-output strong").count();
    try {
      assert.ok(Number(afterBoldChars) > sampleInput.length);
      assert.strictEqual(strongCount, 2);
      record("Formatting toolbar bold action", { strongCount: 2 }, { strongCount, afterBoldChars }, true);
    } catch (e) {
      record("Formatting toolbar bold action", { strongCount: 2 }, { strongCount, afterBoldChars }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (editing)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (editing)", 0, pageErrors.length, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "02-markdown-preview.png"), fullPage: true });
    await context.close();
  }

  // ── 3. Theme toggle (#theme-toggle) & computed styles ─────────────────────
  {
    console.log("Check 3: Theme toggle & computed styles");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.locator("#theme-toggle").click();
    await page.waitForFunction(
      () =>
        document.body.getAttribute("data-theme") === "light" &&
        getComputedStyle(document.body).backgroundColor === "rgb(248, 250, 252)",
      null,
      { timeout: 3000 },
    );

    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const lightLabel = (await page.locator("#theme-toggle").textContent()).trim();
    const storedTheme = await page.evaluate(() => localStorage.getItem("markcraft_theme"));

    try {
      assert.strictEqual(darkBg, "rgb(18, 19, 28)");
      assert.strictEqual(lightBg, "rgb(248, 250, 252)");
      assert.ok(lightLabel.includes("Dark Mode"), `Expected Dark Mode label, got "${lightLabel}"`);
      assert.strictEqual(storedTheme, "light");
      record(
        "Theme toggle dark -> light",
        { darkBg: "rgb(18, 19, 28)", lightBg: "rgb(248, 250, 252)", lightLabel: "Dark Mode", storedTheme: "light" },
        { darkBg, lightBg, lightLabel, storedTheme },
        true,
      );
    } catch (e) {
      record("Theme toggle dark -> light", { darkBg: "rgb(18, 19, 28)", lightBg: "rgb(248, 250, 252)" }, { darkBg, lightBg, lightLabel, storedTheme }, false, e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "03-light-theme.png"), fullPage: true });

    // Toggle back to dark
    await page.locator("#theme-toggle").click();
    const restoredAttr = await page.evaluate(() => document.body.getAttribute("data-theme"));
    const restoredStored = await page.evaluate(() => localStorage.getItem("markcraft_theme"));
    try {
      assert.strictEqual(restoredAttr, null);
      assert.strictEqual(restoredStored, "dark");
      record("Theme toggle light -> dark", { dataTheme: null, storedTheme: "dark" }, { dataTheme: restoredAttr, storedTheme: restoredStored }, true);
    } catch (e) {
      record("Theme toggle light -> dark", { dataTheme: null, storedTheme: "dark" }, { dataTheme: restoredAttr, storedTheme: restoredStored }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (theme toggle)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (theme toggle)", 0, pageErrors.length, false, e.message);
    }

    await context.close();
  }

  // ── 4. Stubbed Clipboard API & Toast feedback ─────────────────────────────
  {
    console.log("Check 4: Stubbed clipboard copy & toast feedback");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.addInitScript(() => {
      window.__copiedText = null;
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (txt) => {
            window.__copiedText = txt;
          },
        },
        configurable: true,
      });
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
    await page.locator("#markdown-input").fill("Copy me!");
    await page.locator("#copy-btn").click();
    await page.locator("#toast.show").waitFor({ state: "visible", timeout: 2000 });

    const toastText = (await page.locator("#toast").textContent()).trim();
    const copiedText = await page.evaluate(() => window.__copiedText);

    try {
      assert.strictEqual(copiedText, "Copy me!");
      assert.ok(toastText.includes("copied"), `Expected copy toast, got "${toastText}"`);
      record("Stubbed clipboard copy", { copiedText: "Copy me!" }, { copiedText, toastText }, true);
    } catch (e) {
      record("Stubbed clipboard copy", { copiedText: "Copy me!" }, { copiedText, toastText }, false, e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, pageErrors.join("; "));
      record("No page errors (clipboard)", 0, pageErrors.length, true);
    } catch (e) {
      record("No page errors (clipboard)", 0, pageErrors.length, false, e.message);
    }

    await context.close();
  }

  // ── 5. Computed responsive layout (desktop row vs mobile column) ──────────
  {
    console.log("Check 5: Computed responsive workspace layout");
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const desktopPage = await desktopCtx.newPage();
    await desktopPage.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const desktopFlex = await desktopPage.evaluate(() => getComputedStyle(document.querySelector(".workspace")).flexDirection);
    const dEditorBox = await desktopPage.locator(".editor-pane").boundingBox();
    const dPreviewBox = await desktopPage.locator(".preview-pane").boundingBox();

    try {
      assert.strictEqual(desktopFlex, "row");
      assert.ok(dEditorBox && dPreviewBox && dEditorBox.x < dPreviewBox.x, "Editor pane should be left of preview pane on desktop");
      record("Desktop split-pane layout (1280x800)", { flexDirection: "row" }, { flexDirection: desktopFlex, editorX: dEditorBox.x, previewX: dPreviewBox.x }, true);
    } catch (e) {
      record("Desktop split-pane layout (1280x800)", { flexDirection: "row" }, { flexDirection: desktopFlex }, false, e.message);
    }
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    const mobileFlex = await mobilePage.evaluate(() => getComputedStyle(document.querySelector(".workspace")).flexDirection);
    const mEditorBox = await mobilePage.locator(".editor-pane").boundingBox();
    const mPreviewBox = await mobilePage.locator(".preview-pane").boundingBox();

    try {
      assert.strictEqual(mobileFlex, "column");
      assert.ok(mEditorBox && mPreviewBox && mEditorBox.y < mPreviewBox.y, "Editor pane should be above preview pane on mobile");
      record("Mobile stacked layout (375x812)", { flexDirection: "column" }, { flexDirection: mobileFlex, editorY: mEditorBox.y, previewY: mPreviewBox.y }, true);
    } catch (e) {
      record("Mobile stacked layout (375x812)", { flexDirection: "column" }, { flexDirection: mobileFlex }, false, e.message);
    }

    await mobilePage.screenshot({ path: path.join(WORK_DIR, "04-mobile-layout.png"), fullPage: true });
    await mobileCtx.close();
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
    task: "R60-T037",
    description: "Publish a tested walkthrough: public/Markdown_Editor",
    page: "public/Markdown_Editor/index.html",
    anchors: ["#word-count", "#char-count", "#read-time", "#theme-toggle"],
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
  console.log(`Evidence saved to work/R60-T037/`);
  console.log(`${"═".repeat(60)}\n`);

  process.exit(results.failed > 0 ? 1 : 0);
}
