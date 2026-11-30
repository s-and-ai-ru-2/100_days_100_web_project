#!/usr/bin/env node
/**
 * R60-T029 — Respect motion and focus preferences: public/Holo Button
 *
 * Anchors: #container (page grid + animated background), #canvas3d (Spline 3D
 * scene canvas), #holo-title (heading), #statusText (live status line).
 *
 * For prefers-reduced-motion = no-preference and = reduce, at 1280px and 375px:
 *  - motion: which CSS animations run, and whether the animated 3D scene loads
 *  - information and controls stay usable (theme switch, keyboard activation,
 *    status text, toast, hologram:activated event)
 *  - every control shows a visible keyboard focus indicator when tabbed to,
 *    and is not covered by other elements
 *
 * Stubs (no network/hardware needed): the Spline runtime module from esm.sh is
 * replaced by a tiny module, and Web Audio (feedback tone) by a recorder.
 *
 * Run: node tests/course/r60-t029.mjs      (exit 0 = all pass, 1 = any failure)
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
const PAGE_PATH = "/public/Holo%20Button/index.html";
const LABEL = process.env.R60_RUN_LABEL || "after";
const NEGATIVE = process.env.R60_NEGATIVE_CONTROL === "1";
const PYTHON = process.env.R60_PYTHON || "python3";
const WORK_DIR = path.join(ROOT, "work", "R60-T029");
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

/* Stub for https://esm.sh/@splinetool/runtime: records that the 3D scene was
 * requested and fails the load, which the page handles by hiding #canvas3d. */
const SPLINE_STUB = `
export class Application {
  constructor(canvas) { window.__splineCreated = (window.__splineCreated || 0) + 1; }
  async load(url) { window.__splineLoadUrl = url; throw new Error("Spline stubbed by R60-T029 test"); }
}`;

/* Web Audio stub: counts feedback tones instead of playing sound. */
const AUDIO_STUB = () => {
  window.__tones = 0;
  class FakeParam { setValueAtTime() {} exponentialRampToValueAtTime() {} }
  class FakeNode { connect() {} }
  class FakeOsc extends FakeNode { constructor() { super(); this.frequency = new FakeParam(); this.type = "sine"; } start() { window.__tones++; } stop() {} }
  class FakeGain extends FakeNode { constructor() { super(); this.gain = new FakeParam(); } }
  class FakeAudioContext { constructor() { this.currentTime = 0; this.destination = {}; } createOscillator() { return new FakeOsc(); } createGain() { return new FakeGain(); } }
  window.AudioContext = FakeAudioContext;
  window.webkitAudioContext = FakeAudioContext;
};

const FOCUS_ORDER = [
  { name: "back link", sel: ".project-back-button" },
  { name: "hologram button", sel: "#holoButton" },
  { name: "cyan theme", sel: '.theme-option[data-theme="cyan"]' },
  { name: "violet theme", sel: '.theme-option[data-theme="violet"]' },
  { name: "amber theme", sel: '.theme-option[data-theme="amber"]' },
  { name: "demo action", sel: "#demoAction" },
  { name: "navigation demo", sel: "#navigationDemo" },
];

async function openPage(motion, width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: motion });
  context.setDefaultTimeout(5000);
  const spline = { requests: 0 };
  await context.route(/esm\.sh\//, (route) => {
    spline.requests++;
    route.fulfill({ status: 200, contentType: "application/javascript", headers: { "access-control-allow-origin": "*" }, body: SPLINE_STUB });
  });
  await context.route(/prod\.spline\.design/, (route) => route.abort());
  await context.addInitScript(AUDIO_STUB);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  await page.goto(server.url, { waitUntil: "load" });
  // Give the module script time to run its (stubbed) scene loader.
  await page.waitForFunction(() => document.querySelector("#statusText")?.textContent.trim().length > 0);
  await page.waitForTimeout(300);
  return { context, page, errors, spline };
}

/** Motion facts measured from the rendered page. */
const motionFacts = (page) => page.evaluate(() => {
  const anim = (sel) => getComputedStyle(document.querySelector(sel)).animationName;
  const running = document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity);
  return {
    backgroundAnimation: anim(".animated-image-bg"),
    ringAnimation: anim(".button-ring"),
    infiniteAnimationsRunning: running.length,
  };
});

async function scenario(motion, width) {
  const S = `${motion}-${width}`;
  const reduce = motion === "reduce";
  const { context, page, errors, spline } = await openPage(motion, width);

  await check(S, "anchors present with expected content", "page load",
    { container: true, canvas: true, title: "Hologram Button", status: "Standby mode. Choose a theme or activate the assistant." },
    () => page.evaluate(() => ({
      container: !!document.querySelector("#container"),
      canvas: document.querySelector("#canvas3d") instanceof HTMLCanvasElement,
      title: document.querySelector("#holo-title").textContent.trim(),
      status: document.querySelector("#statusText").textContent.trim(),
    })));

  // ── Motion ──
  await check(S, reduce ? "reduce: no looping CSS animation runs" : "no-preference: decorative animations run", `prefers-reduced-motion: ${motion}`,
    reduce ? { backgroundAnimation: "none", ringAnimation: "none", infiniteAnimationsRunning: 0 }
           : { backgroundAnimation: "moveBackground", ringAnimation: "spin", infiniteAnimationsRunning: 2 },
    () => motionFacts(page));
  await check(S, reduce ? "reduce: animated 3D scene is not loaded" : "no-preference: 3D scene loader runs (stubbed)", `prefers-reduced-motion: ${motion}`,
    reduce ? { moduleRequests: 0, sceneCreated: 0, canvasHidden: true } : { moduleRequests: 1, sceneCreated: 1, canvasHidden: true },
    async () => ({
      moduleRequests: spline.requests,
      sceneCreated: await page.evaluate(() => window.__splineCreated || 0),
      canvasHidden: await page.evaluate(() => document.querySelector("#canvas3d").hidden),
    }));

  // ── Keyboard focus is visible on every control ──
  // Fresh page: nothing focused yet, so Tab walks the controls in DOM order.
  for (const [i, item] of FOCUS_ORDER.entries()) {
    await page.keyboard.press("Tab");
    await check(S, `focus ${i + 1}: ${item.name} is visibly focused`, `Tab x${i + 1}`,
      { focused: true, focusVisible: true, outlineVisible: true, notCovered: true, inViewport: true },
      () => page.evaluate((sel) => {
        const el = document.querySelector(sel);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        return {
          focused: document.activeElement === el,
          focusVisible: el.matches(":focus-visible"),
          // "auto" is the browser's default ring; the demo should draw its own solid, contrasting indicator.
          outlineVisible: ["solid", "dashed", "double"].includes(cs.outlineStyle) && parseFloat(cs.outlineWidth) >= 2,
          notCovered: !!top && (top === el || el.contains(top)),
          inViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
        };
      }, item.sel));
  }

  // ── Information and controls stay usable ──
  await page.focus('.theme-option[data-theme="violet"]');
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#toast")).opacity === "1", null, { timeout: 2000 }).catch(() => {});
  await check(S, "keyboard: violet theme applies with status + toast", "Enter on violet theme",
    { theme: "violet", status: "violet theme applied.", toastVisible: true, toastText: "violet hologram theme applied." },
    async () => ({
      theme: await page.evaluate(() => document.body.dataset.theme),
      status: (await page.textContent("#statusText")).trim(),
      toastVisible: await page.evaluate(() => document.querySelector("#toast").classList.contains("is-visible") && getComputedStyle(document.querySelector("#toast")).opacity === "1"),
      toastText: await page.textContent("#toastMessage"),
    }));

  await page.evaluate(() => {
    window.__activations = [];
    document.addEventListener("hologram:activated", (e) => window.__activations.push(e.detail));
  });
  await page.focus("#holoButton");
  await page.keyboard.press("Enter");
  await check(S, "keyboard: activation shows loading state", "Enter on #holoButton",
    { status: "Initializing secure hologram channel...", subtext: "Syncing", disabled: true },
    async () => ({
      status: (await page.textContent("#statusText")).trim(),
      subtext: await page.textContent("#holoButton .button-subtext"),
      disabled: await page.isDisabled("#holoButton"),
    }));
  await page.waitForFunction(() => document.querySelector("#holoButton").classList.contains("is-active"), null, { timeout: 5000 }).catch(() => {});
  await check(S, "keyboard: activation completes (status, event, tone stub)", "wait for active state",
    { status: NEGATIVE ? "wrong" : "AI assistant activated. This button can now trigger app logic.", subtext: "active",
      events: [{ action: "activate-assistant", theme: "violet" }], tones: 1 },
    async () => ({
      status: (await page.textContent("#statusText")).trim(),
      subtext: await page.textContent("#holoButton .button-subtext"),
      events: await page.evaluate(() => window.__activations),
      tones: await page.evaluate(() => window.__tones),
    }));
  await check(S, "layout: title, status and button inside the viewport width", `${width}px`,
    { titleFits: true, statusFits: true, buttonFits: true, sideScroll: false },
    () => page.evaluate(() => {
      const fits = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth && r.width > 0; };
      return { titleFits: fits("#holo-title"), statusFits: fits("#statusText"), buttonFits: fits("#holoButton"),
               sideScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    }));

  await page.focus("#holoButton");
  await page.screenshot({ path: path.join(SHOT_DIR, `${S}-focus.png`) });
  await check(S, "no unexpected page/console errors", "whole scenario", [], async () => errors);
  await context.close();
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
  log(`R60-T029 check — run label "${LABEL}"${NEGATIVE ? " (NEGATIVE CONTROL)" : ""}`);
  server = await startServer();
  log(`server ready: ${server.url}`);
  browser = await chromium.launch();
  for (const motion of ["no-preference", "reduce"]) {
    for (const width of [1280, 375]) await run(`${motion}-${width}`, () => scenario(motion, width));
  }
  const failed = results.filter((r) => !r.pass);
  const summary = {
    task: "R60-T029", page: PAGE_PATH, label: LABEL, negativeControl: NEGATIVE,
    timestamp: new Date().toISOString(), toolVersions: toolVersions(browser.version()),
    totals: { checks: results.length, passed: results.length - failed.length, failed: failed.length },
    stubs: ["Spline runtime (esm.sh) replaced by a stub module; scene URL aborted", "Web Audio replaced by a tone counter"],
    optionalRealDevice: "None recorded. Real 3D scene and audio output are optional and not part of the required regression.",
    results,
  };
  writeFileSync(path.join(WORK_DIR, `results-${LABEL}.json`), JSON.stringify(summary, null, 2) + "\n");
  log(`\n${summary.totals.passed}/${summary.totals.checks} checks passed → work/R60-T029/results-${LABEL}.json`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode = 1;
const cleanup = async () => { try { await browser?.close(); } catch { /* ignore */ } stopServer(); };
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
try { exitCode = await main(); } catch (err) { console.error("R60-T029 check crashed:", err); exitCode = 1; } finally { await cleanup(); }
process.exit(exitCode);
