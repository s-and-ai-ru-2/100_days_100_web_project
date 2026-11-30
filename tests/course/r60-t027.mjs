#!/usr/bin/env node
/**
 * R60-T027 — Tested walkthrough: public/video-synthesis-engine
 *
 * Executes the walkthrough in public/video-synthesis-engine/WALKTHROUGH.md:
 *   entry point  public/video-synthesis-engine/index.html
 *   setup        python3 -m http.server 8000   (from the repository root)
 *   anchors      #dashboard-layout, #synthesisCanvas, #metric-latency, #metric-frame
 *
 * Interaction checked: with noise 0 and "step" interpolation, scrubbing the
 * timeline to 250 pauses the render loop, the frame counter freezes and the
 * top-left canvas pixel equals the value the engine's formula predicts
 * (R=0, G=35, B=128). Releasing the scrubber resumes the loop.
 * Layout checked at 1280px (side-by-side) and 375px (stacked, no sideways scroll).
 *
 * Run: node tests/course/r60-t027.mjs      (exit 0 = all checks pass, 1 = any failure)
 * Env: R60_RUN_LABEL=baseline|after, R60_NEGATIVE_CONTROL=1, R60_PYTHON=python3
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
const PAGE_PATH = "/public/video-synthesis-engine/index.html";
const LABEL = process.env.R60_RUN_LABEL || "after";
const NEGATIVE = process.env.R60_NEGATIVE_CONTROL === "1";
const PYTHON = process.env.R60_PYTHON || "python3";
const WORK_DIR = path.join(ROOT, "work", "R60-T027");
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
  const url = `http://127.0.0.1:${port}${PAGE_PATH}`;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited early: ${stderr}`);
    try { if ((await fetch(url)).ok) return { child, url }; } catch { /* not ready */ }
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

async function openPage(viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  await page.goto(server.url, { waitUntil: "load" });
  return { context, page, errors };
}

/** Move a slider like a user dragging it: value + "input" event, no "change" yet. */
const setRange = (page, sel, value) => page.locator(sel).evaluate((el, v) => {
  el.value = v;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, value);

const frameNo = (page) => page.textContent("#metric-frame").then(Number);

/* ── Scenario 1: walkthrough steps at desktop width ── */
async function walkthroughDesktop() {
  const S = "walkthrough-1280";
  const { context, page, errors } = await openPage({ width: 1280, height: 900 });

  await check(S, "step 1: entry page title", "open index.html", "High-Throughput AI Video Frame-Synthesizer", () => page.title());
  await check(S, "step 1: anchors present", "page load",
    { layout: 1, canvas: 1, latency: 1, frame: 1, canvasSize: "480x360" },
    () => page.evaluate(() => ({
      layout: document.querySelectorAll("#dashboard-layout").length,
      canvas: document.querySelectorAll("#synthesisCanvas").length,
      latency: document.querySelectorAll("#metric-latency").length,
      frame: document.querySelectorAll("#metric-frame").length,
      canvasSize: `${document.querySelector("#synthesisCanvas").width}x${document.querySelector("#synthesisCanvas").height}`,
    })));

  // Step 2: the loop runs by itself.
  const f0 = await frameNo(page);
  await page.waitForFunction((n) => Number(document.querySelector("#metric-frame").textContent) >= n + 5, f0, { timeout: 10_000 }).catch(() => {});
  await check(S, "step 2: frame counter advances on its own", "wait for ≥5 frames", true, async () => (await frameNo(page)) >= f0 + 5);
  await check(S, "step 2: latency shows ms with 2 decimals", "read #metric-latency", true,
    async () => /^\d+\.\d{2}$/.test(await page.textContent("#metric-latency")));

  // Step 3: deterministic controls, then scrub.
  await check(S, "step 3: every control has a programmatic label", "label[for] → control",
    { interpolationMode: "Timeline Interpolation Mode", motionFrequency: "Motion Vector Frequency",
      noiseDensity: "Render Noise Density", timelineScrub: "Timeline Scrub" },
    () => page.evaluate(() => Object.fromEntries(
      ["interpolationMode", "motionFrequency", "noiseDensity", "timelineScrub"].map((id) => [
        id, document.getElementById(id).labels?.[0]?.textContent.trim() ?? null]))));
  await setRange(page, "#noiseDensity", "0");
  await page.selectOption("#interpolationMode", "step");
  await setRange(page, "#timelineScrub", "250"); // "input" event → pauses the loop
  const paused = await frameNo(page);
  await page.waitForTimeout(400);
  await check(S, "step 3: scrubbing pauses the loop (frame frozen)", "scrub to 250, wait 400ms", NEGATIVE ? paused + 1 : paused, () => frameNo(page));
  await check(S, "step 3: scrubber keeps the chosen value", "scrub to 250", "250", () => page.inputValue("#timelineScrub"));
  await check(S, "step 3: top-left pixel matches the formula (t=0.25, step, noise 0)", "getImageData(0,0)",
    [0, 35, 128, 255],
    () => page.evaluate(() => Array.from(document.querySelector("#synthesisCanvas").getContext("2d").getImageData(0, 0, 1, 1).data)));

  // Step 4: releasing the scrubber resumes.
  await page.locator("#timelineScrub").dispatchEvent("change");
  await page.waitForFunction((n) => Number(document.querySelector("#metric-frame").textContent) >= n + 3, paused, { timeout: 10_000 }).catch(() => {});
  await check(S, "step 4: release resumes the loop", "dispatch change", true, async () => (await frameNo(page)) >= paused + 3);

  await check(S, "layout: canvas left, console right, same row", "1280px viewport",
    { canvasW: 480, canvasH: 360, sideBySide: true, hScroll: false },
    () => page.evaluate(() => {
      const [a, b] = document.querySelectorAll("#dashboard-layout > .panel");
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const cv = document.querySelector("#synthesisCanvas");
      return {
        canvasW: cv.clientWidth, canvasH: cv.clientHeight, // drawing area, border excluded
        sideBySide: rb.left >= ra.right && Math.abs(rb.top - ra.top) < 1,
        hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    }));
  await page.screenshot({ path: path.join(SHOT_DIR, `${S}.png`) });
  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

/* ── Scenario 2: layout observation on a phone-sized viewport ── */
async function layoutNarrow() {
  const S = "layout-375";
  const { context, page, errors } = await openPage({ width: 375, height: 800 });
  await check(S, "panels stack and nothing scrolls sideways", "375px viewport",
    { stacked: true, hScroll: false, canvasFits: true, aspect: "1.33" },
    () => page.evaluate(() => {
      const [a, b] = document.querySelectorAll("#dashboard-layout > .panel");
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const c = document.querySelector("#synthesisCanvas").getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      return {
        stacked: rb.top >= ra.bottom,
        hScroll: document.documentElement.scrollWidth > vw,
        canvasFits: c.left >= 0 && c.right <= vw,
        aspect: (c.width / c.height).toFixed(2),
      };
    }));
  await check(S, "metrics still update", "wait for frames", true, async () => {
    const f = await frameNo(page);
    await page.waitForFunction((n) => Number(document.querySelector("#metric-frame").textContent) > n, f, { timeout: 10_000 }).catch(() => {});
    return (await frameNo(page)) > f;
  });
  await page.screenshot({ path: path.join(SHOT_DIR, `${S}.png`), fullPage: true });
  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
}

function toolVersions(bv) {
  let python = "unknown";
  try { python = execFileSync(PYTHON, ["--version"], { encoding: "utf8" }).trim(); } catch { /* ignore */ }
  return { node: process.version, playwright: require("playwright/package.json").version, chromium: bv, python, os: `${os.type()} ${os.release()} ${os.arch()}` };
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });
  log(`R60-T027 check — run label "${LABEL}"${NEGATIVE ? " (NEGATIVE CONTROL)" : ""}`);
  server = await startServer();
  log(`server ready: ${server.url}`);
  browser = await chromium.launch();
  await walkthroughDesktop();
  await layoutNarrow();
  const failed = results.filter((r) => !r.pass);
  const summary = {
    task: "R60-T027", page: PAGE_PATH, label: LABEL, negativeControl: NEGATIVE,
    timestamp: new Date().toISOString(), toolVersions: toolVersions(browser.version()),
    totals: { checks: results.length, passed: results.length - failed.length, failed: failed.length },
    optionalRealDevice: "Not applicable: canvas rendering needs no permission or hardware.",
    results,
  };
  writeFileSync(path.join(WORK_DIR, `results-${LABEL}.json`), JSON.stringify(summary, null, 2) + "\n");
  log(`\n${summary.totals.passed}/${summary.totals.checks} checks passed → work/R60-T027/results-${LABEL}.json`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode = 1;
const cleanup = async () => { try { await browser?.close(); } catch { /* ignore */ } stopServer(); };
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
try { exitCode = await main(); } catch (err) { console.error("R60-T027 check crashed:", err); exitCode = 1; } finally { await cleanup(); }
process.exit(exitCode);
