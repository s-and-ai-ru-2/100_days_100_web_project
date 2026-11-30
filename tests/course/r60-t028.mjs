#!/usr/bin/env node
/**
 * R60-T028 — Keep fixture text as text: public/Personal_website
 *
 * Anchors on the real page: #about, #experience, #projects, #projects-container.
 * Trace result: the portfolio's project cards are static markup, script.js only
 * toggles the mobile menu, and the contact form never renders what is typed.
 * So, as the task says, a small isolated companion example
 * (public/Personal_website/text-rendering-companion/) builds the same cards from
 * fixture/user text, with a plain-text contract (textContent only).
 *
 * The checks prove a string containing markup appears as text, creates no
 * element, triggers no request and runs no handler, on the real page's inputs
 * and in the companion (fixture + form, 1280px and 375px).
 *
 * Run: node tests/course/r60-t028.mjs     (exit 0 = all pass, 1 = any failure)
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
const PORTFOLIO = "/public/Personal_website/index.html";
const COMPANION = "/public/Personal_website/text-rendering-companion/index.html";
const LABEL = process.env.R60_RUN_LABEL || "after";
const NEGATIVE = process.env.R60_NEGATIVE_CONTROL === "1";
const PYTHON = process.env.R60_PYTHON || "python3";
const WORK_DIR = path.join(ROOT, "work", "R60-T028");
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
  const url = base + PORTFOLIO;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited early: ${stderr}`);
    try { if ((await fetch(url)).ok) return { child, base }; } catch { /* not ready */ }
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

// The test string: markup that would create an element and run a handler if
// it were ever treated as HTML.
const TEST_STRING = `"><img src=x onerror="window.__r60Pwned=1"><script>window.__r60Pwned=2</script> & <b>bold</b>`;
const TEST_STRING_EXPECTED = NEGATIVE ? TEST_STRING + "!" : TEST_STRING;

async function openPage(pathname, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(5000);
  await context.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
  page.on("dialog", async (d) => { errors.push(`dialog: ${d.message()}`); await d.dismiss(); });
  page.on("request", (r) => { if (/\/x$/.test(new URL(r.url()).pathname)) errors.push(`injected request: ${r.url()}`); });
  const res = await page.goto(server.base + pathname, { waitUntil: "load" });
  return { context, page, errors, status: res?.status() };
}

const injected = (page, scope) => page.evaluate((sel) => {
  const root = document.querySelector(sel) || document;
  return {
    img: root.querySelectorAll("img").length,
    script: root.querySelectorAll("script").length,
    b: root.querySelectorAll("b").length,
    pwned: window.__r60Pwned ?? null,
    fixtureInjected: window.__fixtureInjected ?? null,
  };
}, scope);

const cards = (page) => page.locator("#projects-container > .project-card");

/* ── 1. Trace the real portfolio page ── */
async function portfolioTrace() {
  const S = "portfolio-trace";
  const { context, page, errors } = await openPage(PORTFOLIO);
  await check(S, "anchors present", "page load", { about: 1, experience: 1, projects: 1, container: 1 },
    () => page.evaluate(() => Object.fromEntries(
      [["about", "#about"], ["experience", "#experience"], ["projects", "#projects"], ["container", "#projects-container"]]
        .map(([k, s]) => [k, document.querySelectorAll(s).length]))));
  await check(S, "#projects-container holds the 6 static cards", "page load", 6, () => cards(page).count());
  const js = readFileSync(path.join(ROOT, "public/Personal_website/script.js"), "utf8");
  await check(S, "script.js inserts no HTML strings (static trace)", "scan script.js",
    { innerHTML: false, outerHTML: false, insertAdjacentHTML: false, documentWrite: false },
    async () => ({
      innerHTML: /\.innerHTML\s*=/.test(js), outerHTML: /\.outerHTML\s*=/.test(js),
      insertAdjacentHTML: /insertAdjacentHTML/.test(js), documentWrite: /document\.write/.test(js),
    }));
  const before = await injected(page, "body");
  await page.fill("#name", TEST_STRING);
  await page.fill("#message", TEST_STRING);
  await check(S, "contact inputs keep the string as their value", "type test string (not submitted)",
    { name: TEST_STRING_EXPECTED, message: TEST_STRING },
    async () => ({ name: await page.inputValue("#name"), message: await page.inputValue("#message") }));
  await check(S, "typing creates no element and runs no handler", "type test string", before, () => injected(page, "body"));
  await page.locator("#projects-container").screenshot({ path: path.join(SHOT_DIR, `${S}-projects.png`) });
  await check(S, "no unexpected page/console errors or dialogs", "whole scenario", [], async () => errors);
  await context.close();
}

/* ── 2. Companion: fixture text renders as text ── */
async function companionFixture() {
  const S = "companion-fixture";
  const { context, page, errors, status } = await openPage(COMPANION);
  await check(S, "companion page exists", "GET companion", 200, async () => status);
  await check(S, "fixture cards rendered", "page load", 2, () => cards(page).count());
  await check(S, "fixture markup shown literally", "fixture card 2",
    { title: "Tags & <b>bold</b> claims", description: 'Fixture text with markup: <img src=x onerror="window.__fixtureInjected=true">' },
    async () => ({
      title: await cards(page).nth(1).locator("h3").textContent(),
      description: await cards(page).nth(1).locator("p").textContent(),
    }));
  await check(S, "fixture created no element, ran no handler", "page load",
    { img: 0, script: 0, b: 0, pwned: null, fixtureInjected: null }, () => injected(page, "#projects-container"));
  await check(S, "no unexpected page/console errors or dialogs", "whole scenario", [], async () => errors);
  await context.close();
}

/* ── 3. Companion: user input renders as text (desktop + phone) ── */
async function companionInput(width) {
  const S = `companion-input-${width}`;
  const { context, page, errors } = await openPage(COMPANION, { width, height: 900 });
  await page.click("#projectForm button[type=submit]");
  await check(S, "empty title is refused with a message", "submit empty",
    { cards: 2, status: "Please enter a project title." },
    async () => ({ cards: await cards(page).count(), status: await page.textContent("#formStatus") }));
  await page.fill("#projectTitle", TEST_STRING);
  await page.fill("#projectDescription", "plain <i>description</i>");
  await page.click("#projectForm button[type=submit]");
  const card = cards(page).nth(2);
  await check(S, "new card shows the exact string as text", "submit test string",
    { title: TEST_STRING_EXPECTED, description: "plain <i>description</i>" },
    async () => ({ title: await card.locator("h3").textContent(), description: await card.locator("p").textContent() }));
  await check(S, "status echoes as text", "submit test string", "Added: " + TEST_STRING, () => page.textContent("#formStatus"));
  await check(S, "no element injected, no handler executed", "after submit",
    { img: 0, script: 0, b: 0, i: 0, pwned: null, fixtureInjected: null },
    async () => ({ ...(await injected(page, "#projects-container")), i: await page.locator("#projects-container i").count() }));
  await check(S, "form reset after adding", "after submit", "", () => page.inputValue("#projectTitle"));
  await check(S, "long text wraps inside the card (layout)", "after submit",
    { cardInsideViewport: true, textOverflows: false, pageScrollsSideways: false },
    () => card.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const h3 = el.querySelector("h3");
      return {
        cardInsideViewport: r.left >= 0 && r.right <= document.documentElement.clientWidth,
        textOverflows: h3.scrollWidth > h3.clientWidth + 1,
        pageScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    }));
  await card.screenshot({ path: path.join(SHOT_DIR, `${S}-card.png`) });
  await check(S, "no unexpected page/console errors or dialogs", "whole scenario", [], async () => errors);
  await context.close();
}

function toolVersions(bv) {
  let python = "unknown";
  try { python = execFileSync(PYTHON, ["--version"], { encoding: "utf8" }).trim(); } catch { /* ignore */ }
  return { node: process.version, playwright: require("playwright/package.json").version, chromium: bv, python, os: `${os.type()} ${os.release()} ${os.arch()}` };
}

/** Run a scenario; a crash in one (e.g. a missing page) is recorded as a failure, not an abort. */
async function run(name, fn) {
  try { await fn(); } catch (err) {
    const msg = String(err.message).split("\n")[0];
    results.push({ scenario: name, check: "scenario completed", input: "-", expected: "no crash", actual: msg, pass: false });
    log(`  FAIL  [${name}] scenario crashed: ${msg}`);
  }
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });
  log(`R60-T028 check — run label "${LABEL}"${NEGATIVE ? " (NEGATIVE CONTROL)" : ""}`);
  log(`test string: ${TEST_STRING}`);
  server = await startServer();
  log(`server ready: ${server.base}`);
  browser = await chromium.launch();
  await run("portfolio-trace", portfolioTrace);
  await run("companion-fixture", companionFixture);
  await run("companion-input-1280", () => companionInput(1280));
  await run("companion-input-375", () => companionInput(375));
  const failed = results.filter((r) => !r.pass);
  const summary = {
    task: "R60-T028", pages: [PORTFOLIO, COMPANION], testString: TEST_STRING, label: LABEL, negativeControl: NEGATIVE,
    timestamp: new Date().toISOString(), toolVersions: toolVersions(browser.version()),
    totals: { checks: results.length, passed: results.length - failed.length, failed: failed.length },
    optionalRealDevice: "Not applicable: no permission or hardware feature involved.",
    results,
  };
  writeFileSync(path.join(WORK_DIR, `results-${LABEL}.json`), JSON.stringify(summary, null, 2) + "\n");
  log(`\n${summary.totals.passed}/${summary.totals.checks} checks passed → work/R60-T028/results-${LABEL}.json`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode = 1;
const cleanup = async () => { try { await browser?.close(); } catch { /* ignore */ } stopServer(); };
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
try { exitCode = await main(); } catch (err) { console.error("R60-T028 check crashed:", err); exitCode = 1; } finally { await cleanup(); }
process.exit(exitCode);
