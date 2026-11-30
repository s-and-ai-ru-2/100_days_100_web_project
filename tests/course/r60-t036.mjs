/**
 * R60-T036 — Handle an unsupported browser feature: public/SnapScribe
 *
 * This test verifies that the SnapScribe page:
 *   1. Renders the #root React app correctly (feature-present baseline).
 *   2. Disables the camera button and shows a fallback when
 *      navigator.mediaDevices.getUserMedia is unavailable (feature-absent path).
 *   3. Shows the camera-unsupported notice inside the camera modal when the
 *      API is missing.
 *   4. Uses @supports CSS fallback for backdrop-filter.
 *   5. File upload (drag-and-drop zone) remains functional regardless of camera support.
 *
 * Run:  node tests/course/r60-t036.mjs
 * Exit: 0 on success, non-zero on assertion failure or unexpected page error.
 */

import { chromium } from "playwright";
import { execSync, spawn } from "node:child_process";
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "../..");
const WORK_DIR = path.join(ROOT, "work", "R60-T036");
const SNAPSCRIBE_DIR = path.join(ROOT, "public", "SnapScribe");

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Collect page errors so we can assert none fired unexpectedly. */
function collectPageErrors(page) {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

/** Wait for the dev server to be ready on a given URL. */
async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

// ── Setup ────────────────────────────────────────────────────────────────────

mkdirSync(WORK_DIR, { recursive: true });

// Install SnapScribe dependencies if needed
if (!existsSync(path.join(SNAPSCRIBE_DIR, "node_modules"))) {
  console.log("Installing SnapScribe dependencies…");
  execSync("npm install", { cwd: SNAPSCRIBE_DIR, stdio: "inherit" });
}

// Install Playwright browsers if needed
try {
  execSync("npx playwright install chromium --with-deps 2>/dev/null || npx playwright install chromium", {
    cwd: ROOT,
    stdio: "inherit",
    timeout: 120_000,
  });
} catch {
  console.warn("Playwright browser install had warnings — continuing anyway.");
}

// Start Vite dev server
const PORT = 5199;
const BASE_URL = `http://localhost:${PORT}`;

console.log(`Starting Vite dev server on port ${PORT}…`);
const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], {
  cwd: SNAPSCRIBE_DIR,
  stdio: "pipe",
  env: { ...process.env, BROWSER: "none" },
});

server.stderr.on("data", (d) => process.stderr.write(d));

let browser;
let results = { passed: 0, failed: 0, tests: [] };

function record(name, status, detail = "") {
  results.tests.push({ name, status, detail });
  if (status === "PASS") results.passed++;
  else results.failed++;
  console.log(`  ${status === "PASS" ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}

try {
  await waitForServer(BASE_URL);
  console.log("Dev server ready.\n");

  browser = await chromium.launch({ headless: true });

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 1 — Baseline: app renders with #root populated
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 1: Baseline — app renders with #root populated");
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(BASE_URL, { waitUntil: "networkidle" });

    const root = page.locator("#root");
    await root.waitFor({ state: "attached", timeout: 10_000 });

    const childCount = await root.evaluate((el) => el.children.length);
    try {
      assert.ok(childCount > 0, "#root should have children after React renders");
      record("Baseline render", "PASS");
    } catch (e) {
      record("Baseline render", "FAIL", e.message);
    }

    // Check no unexpected page errors
    try {
      assert.strictEqual(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
      record("No page errors (baseline)", "PASS");
    } catch (e) {
      record("No page errors (baseline)", "FAIL", e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "01-baseline.png"), fullPage: true });
    await context.close();
  }

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 2 — Feature-present: camera trigger button is enabled
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 2: Feature-present — camera trigger button is enabled");
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForSelector("#root > *", { timeout: 10_000 });

    const cameraTrigger = page.locator("[data-testid='camera-trigger']");
    const isPresent = (await cameraTrigger.count()) > 0;

    try {
      assert.ok(isPresent, "Camera trigger button should be present");
      const isDisabled = await cameraTrigger.getAttribute("disabled");
      // In a full browser with mediaDevices, the button should be enabled
      // (Playwright's Chromium supports mediaDevices, so it should NOT be disabled)
      assert.strictEqual(isDisabled, null, "Camera trigger should be enabled when getUserMedia is available");
      record("Camera trigger enabled (feature-present)", "PASS");
    } catch (e) {
      record("Camera trigger enabled (feature-present)", "FAIL", e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
      record("No page errors (feature-present)", "PASS");
    } catch (e) {
      record("No page errors (feature-present)", "FAIL", e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "02-feature-present.png"), fullPage: true });
    await context.close();
  }

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 3 — Feature-absent: camera button disabled + unsupported badge
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 3: Feature-absent — camera button disabled with fallback text");
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    // Stub out navigator.mediaDevices BEFORE the page loads
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: undefined,
        writable: false,
        configurable: true,
      });
    });

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForSelector("#root > *", { timeout: 10_000 });

    const cameraTrigger = page.locator("[data-testid='camera-trigger']");

    try {
      const isDisabled = await cameraTrigger.getAttribute("disabled");
      assert.strictEqual(isDisabled, "", "Camera trigger should be disabled when getUserMedia is unavailable");
      record("Camera trigger disabled (feature-absent)", "PASS");
    } catch (e) {
      record("Camera trigger disabled (feature-absent)", "FAIL", e.message);
    }

    // Check the unsupported badge text
    const badge = page.locator("[data-testid='camera-unsupported-badge']");
    try {
      const badgeCount = await badge.count();
      assert.ok(badgeCount > 0, "Unsupported badge should be visible");
      const badgeText = await badge.textContent();
      assert.ok(
        badgeText.toLowerCase().includes("unsupported"),
        `Badge text should contain "unsupported", got: "${badgeText}"`,
      );
      record("Unsupported badge shown", "PASS");
    } catch (e) {
      record("Unsupported badge shown", "FAIL", e.message);
    }

    // Check title attribute
    try {
      const title = await cameraTrigger.getAttribute("title");
      assert.ok(
        title && title.toLowerCase().includes("not supported"),
        `Title should indicate unsupported, got: "${title}"`,
      );
      record("Camera trigger title indicates unsupported", "PASS");
    } catch (e) {
      record("Camera trigger title indicates unsupported", "FAIL", e.message);
    }

    // No unexpected page errors even with stubbed API
    try {
      assert.strictEqual(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
      record("No page errors (feature-absent)", "PASS");
    } catch (e) {
      record("No page errors (feature-absent)", "FAIL", e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "03-feature-absent.png"), fullPage: true });
    await context.close();
  }

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 4 — Feature-absent: camera modal shows unsupported notice
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 4: Feature-absent — camera modal shows unsupported notice");
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForSelector("#root > *", { timeout: 10_000 });

    // Remove getUserMedia after initial render so we can click the enabled trigger
    // and verify CameraModal's own feature-detection fallback.
    await page.evaluate(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: { enumerateDevices: () => Promise.resolve([]) },
        writable: false,
        configurable: true,
      });
    });

    const cameraTrigger = page.locator("[data-testid='camera-trigger']");
    await cameraTrigger.click();

    const unsupportedNotice = page.locator("[data-testid='camera-unsupported']");
    try {
      await unsupportedNotice.waitFor({ state: "visible", timeout: 5_000 });
      const noticeText = await unsupportedNotice.textContent();
      assert.ok(
        noticeText.toLowerCase().includes("not support"),
        `Notice should mention lack of support, got: "${noticeText}"`,
      );
      record("Camera modal unsupported notice", "PASS");
    } catch (e) {
      record("Camera modal unsupported notice", "FAIL", e.message);
    }

    try {
      assert.strictEqual(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
      record("No page errors (modal unsupported)", "PASS");
    } catch (e) {
      record("No page errors (modal unsupported)", "FAIL", e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "04-modal-unsupported.png"), fullPage: true });
    await context.close();
  }

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 5 — File upload zone is always present (feature-agnostic)
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 5: File upload zone is always present regardless of camera support");
    const context = await browser.newContext();
    const page = await context.newPage();

    // Stub out mediaDevices entirely
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: undefined,
        writable: false,
        configurable: true,
      });
    });

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForSelector("#root > *", { timeout: 10_000 });

    const dropzone = page.locator(".dropzone");
    try {
      const count = await dropzone.count();
      assert.ok(count > 0, "Dropzone (file upload) should always be present");
      const isVisible = await dropzone.isVisible();
      assert.ok(isVisible, "Dropzone should be visible");
      record("Dropzone present when camera unsupported", "PASS");
    } catch (e) {
      record("Dropzone present when camera unsupported", "FAIL", e.message);
    }

    // Check dropzone has the expected instructional text
    const dropzoneText = page.locator(".dropzone-text");
    try {
      const text = await dropzoneText.first().textContent();
      assert.ok(
        text.toLowerCase().includes("drag") || text.toLowerCase().includes("browse"),
        `Dropzone should have instructional text, got: "${text}"`,
      );
      record("Dropzone has instructional text", "PASS");
    } catch (e) {
      record("Dropzone has instructional text", "FAIL", e.message);
    }

    await page.screenshot({ path: path.join(WORK_DIR, "05-dropzone-always-present.png"), fullPage: true });
    await context.close();
  }

  // ═════════════════════════════════════════════════════════════════════════
  // TEST 6 — @supports CSS fallback for backdrop-filter
  // ═════════════════════════════════════════════════════════════════════════
  {
    console.log("Test 6: @supports CSS fallback for backdrop-filter");
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForSelector("#root > *", { timeout: 10_000 });

    const appCard = page.locator(".app-card").first();
    try {
      const bgStyle = await appCard.evaluate((el) => getComputedStyle(el).backdropFilter);
      // In Chromium, backdrop-filter is supported, so it should be applied
      assert.ok(
        bgStyle && bgStyle !== "none",
        `backdrop-filter should be applied in supported browser, got: "${bgStyle}"`,
      );
      record("@supports backdrop-filter applied", "PASS");
    } catch (e) {
      record("@supports backdrop-filter applied", "FAIL", e.message);
    }

    await context.close();
  }

} catch (err) {
  console.error("\n💥 Fatal test error:", err.message);
  results.failed++;
  results.tests.push({ name: "Fatal", status: "FAIL", detail: err.message });
} finally {
  // ── Cleanup ──────────────────────────────────────────────────────────────
  if (browser) await browser.close().catch(() => {});
  if (server && !server.killed) {
    server.kill("SIGTERM");
    // Give it a moment to die
    await new Promise((r) => setTimeout(r, 500));
    if (!server.killed) server.kill("SIGKILL");
  }

  // ── Write results ────────────────────────────────────────────────────────
  const summary = {
    task: "R60-T036",
    description: "Handle unsupported browser feature: navigator.mediaDevices.getUserMedia",
    page: "public/SnapScribe/index.html",
    feature: "MediaDevices.getUserMedia (Camera API)",
    toolVersions: {
      node: process.version,
      playwright: "latest (via npx)",
    },
    timestamp: new Date().toISOString(),
    results,
  };

  writeFileSync(path.join(WORK_DIR, "results.json"), JSON.stringify(summary, null, 2));

  console.log(`\n${"═".repeat(60)}`);
  console.log(`Results: ${results.passed} passed, ${results.failed} failed out of ${results.tests.length} checks`);
  console.log(`Evidence saved to work/R60-T036/`);
  console.log(`${"═".repeat(60)}\n`);

  process.exit(results.failed > 0 ? 1 : 0);
}
