#!/usr/bin/env node
// R60-T025 — Deterministic browser test for "public/Carousel Solar System/index.html"
//
// Every source of variation is replaced with an explicit local fixture:
//   * three.js r128 CDN script → served from the local npm package `three@0.128.0`
//   * Google Fonts @import      → empty stylesheet (fallback fonts are locked)
//   * Math.random (star field)  → seeded PRNG (mulberry32, seed 0x5eed)
//   * clock / requestAnimationFrame / THREE.Clock → Playwright fake clock at a fixed time
//   * GPU → software WebGL (SwiftShader); a second run disables WebGL entirely
//   * viewport 1280×800 @1x, reduced motion, en-US / UTC; window.open is recorded, not opened
// Any other request leaving 127.0.0.1 fails the test, so no public API/CDN is needed.
//
// The same interaction script (#next, #prev, ArrowRight, mini-planet menu, #theme-toggle)
// runs in two fresh browser contexts; the asserted DOM state and a screenshot hash must match
// (the WebGL canvas is excluded from the hash: software-GPU rasterisation noise, see below).
//
// Run from the repository root:
//   npm i --no-save playwright three@0.128.0 && npx playwright install chromium
//   node tests/course/r60-t025.mjs
// Optional: EVIDENCE_DIR=work/R60-T025 saves screenshots + a JSON report there.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = '/public/Carousel%20Solar%20System/index.html';
const PORT = Number(process.env.PORT || 4725);
const EVIDENCE_DIR = process.env.EVIDENCE_DIR ? path.resolve(ROOT, process.env.EVIDENCE_DIR) : null;
const NOW = new Date('2026-11-30T10:00:00Z');
const SEED = 0x5eed;

let THREE_JS;
try {
  const require = createRequire(path.join(ROOT, 'package.json'));
  const version = require('three/package.json').version;
  if (version !== '0.128.0') throw new Error(`found three@${version}, need 0.128.0 (r128, same as the CDN URL)`);
  THREE_JS = readFileSync(require.resolve('three/build/three.min.js'), 'utf8');
} catch (e) {
  console.error(`Missing local three.js r128 (${e.message}). Run: npm i --no-save three@0.128.0`);
  process.exit(2);
}

// ---------- local static server (same role as `npx serve .`) ----------
const SERVER_SRC = `
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[1], port = Number(process.argv[2]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png',
  '.webp':'image/webp', '.ico':'image/x-icon', '.svg':'image/svg+xml' };
http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log('ready'));
`;

function startServer() {
  const proc = spawn(process.execPath, ['-e', SERVER_SRC, ROOT, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server not ready in 10s')), 10000);
    proc.stdout.on('data', (d) => { if (String(d).includes('ready')) { clearTimeout(timer); resolve(proc); } });
    proc.on('exit', (code) => reject(new Error(`server exited early (${code})`)));
  });
}

// Seeded Math.random + window.open recorder, installed before any page script.
const DETERMINISM = (seed) => {
  let a = seed >>> 0;
  let calls = 0;
  let sum = 0;
  Math.random = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    calls++;
    sum += v;
    return v;
  };
  window.__random = () => ({ calls, sum: Number(sum.toFixed(9)) });
  window.__opened = [];
  window.open = (url, target) => { window.__opened.push([url, target]); return null; };
};

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce',
    locale: 'en-US', timezoneId: 'UTC', colorScheme: 'dark',
  });
  await context.clock.install({ time: NOW });
  // Time only moves when the test calls clock.runFor(): page load speed cannot leak in.
  await context.clock.pauseAt(new Date(NOW.getTime() + 1000));
  const external = [];
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const url = route.request().url();
    external.push(url);
    if (url === 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js')
      return route.fulfill({ contentType: 'text/javascript', body: THREE_JS });
    if (url.startsWith('https://fonts.googleapis.com/'))
      return route.fulfill({ contentType: 'text/css', body: '/* fonts locked to fallback */' });
    return route.abort();
  });
  await context.addInitScript(DETERMINISM, SEED);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
  await page.waitForFunction(() => document.querySelector('.slide.active'));
  await assetsSettled(page);
  return { context, page, errors, external };
}

// Images decoded and fonts settled, so a screenshot cannot race asset loading.
async function assetsSettled(page) {
  await page.waitForFunction(() => [...document.images].every((img) => img.complete));
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    await document.fonts.ready;
  });
}

const snapshot = (page) =>
  page.evaluate(() => {
    const slides = [...document.querySelectorAll('.slide')];
    const active = slides.findIndex((s) => s.classList.contains('active'));
    const canvas = document.getElementById('three-canvas');
    return {
      activeSlide: active,
      activeCount: slides.filter((s) => s.classList.contains('active')).length,
      activeTitle: slides[active]?.querySelector('h1, h2')?.textContent.trim(),
      activeMini: [...document.querySelectorAll('.mini-planet')].findIndex((m) => m.classList.contains('active')),
      bodyClass: document.body.className,
      themeButton: document.getElementById('theme-toggle').textContent.trim(),
      storedTheme: localStorage.getItem('theme'),
      menuOpen: document.querySelector('.planet-mini-list').classList.contains('active'),
      scrollY: window.scrollY,
      canvas: canvas ? { w: canvas.width, h: canvas.height } : null,
      random: window.__random(),
      opened: window.__opened,
      now: Date.now(),
    };
  });

// The same script for every context. Clock advances are explicit.
async function scenario(page, clock) {
  const steps = [];
  const step = async (label, fn) => {
    await fn();
    await clock.runFor(500); // fixed animation time between steps (rAF + THREE.Clock)
    await assetsSettled(page);
    steps.push({ label, state: await snapshot(page) });
  };
  await step('load', async () => {});
  await step('#next ×3', async () => { for (let i = 0; i < 3; i++) await page.click('#next'); });
  await step('#prev', async () => page.click('#prev'));
  await step('ArrowRight', async () => page.keyboard.press('ArrowRight'));
  await step('#prev wraps from first slide', async () => {
    await page.evaluate(() => document.querySelectorAll('.planet-item')[0].click());
    await page.click('#prev');
  });
  await step('menu → 6th planet', async () => {
    await page.click('.hamburger-icon');
    await page.locator('.planet-item').nth(5).click();
  });
  await step('#theme-toggle', async () => page.click('#theme-toggle'));
  await step('LEARN MORE (recorded, not opened)', async () =>
    page.locator('.slide.active .learn-more').click());
  return steps;
}

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
}

let server;
const browsers = [];
try {
  server = await startServer();
  if (EVIDENCE_DIR) mkdirSync(EVIDENCE_DIR, { recursive: true });

  // ---------- two fresh contexts, software WebGL ----------
  console.log('software WebGL: two fresh contexts');
  const swBrowser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  browsers.push(swBrowser);
  const runs = [];
  for (const n of [1, 2]) {
    const { context, page, errors, external } = await openPage(swBrowser);
    const steps = await scenario(page, page.clock);
    // Evidence shot including the WebGL star field.
    if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, `context-${n}.png`), animations: 'disabled' });
    // Compared shot: the WebGL canvas is hidden because software-GPU rasterisation adds
    // small per-pixel noise (≤ 32/255) between runs even with identical scene input.
    // The star field's input is checked separately via the seeded random sequence.
    await page.addStyleTag({ content: '#three-canvas{visibility:hidden !important}' });
    const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    runs.push({ steps, errors, external, hash: createHash('sha256').update(png).digest('hex') });
    await context.close();
  }

  const [a, b] = runs;
  await check('expected DOM state after each step', async () => {
    const by = Object.fromEntries(a.steps.map((s) => [s.label, s.state]));
    assert.equal(by.load.activeSlide, 0);
    assert.equal(by['#next ×3'].activeSlide, 3);
    assert.equal(by['#prev'].activeSlide, 2);
    assert.equal(by.ArrowRight.activeSlide, 3);
    assert.equal(by['#prev wraps from first slide'].activeSlide, 8);
    assert.equal(by['menu → 6th planet'].activeSlide, 5);
    for (const s of a.steps) {
      assert.equal(s.state.activeCount, 1, `${s.label}: ${s.state.activeCount} active slides`);
      assert.equal(s.state.activeMini, s.state.activeSlide, `${s.label}: mini-planet out of sync`);
      assert.equal(s.state.scrollY, 0, `${s.label}: scrollY ${s.state.scrollY}`);
    }
    assert.equal(by['#theme-toggle'].bodyClass, 'light-theme');
    assert.equal(by['#theme-toggle'].storedTheme, 'light');
    assert.equal(by['#theme-toggle'].themeButton, '☀️');
    assert.deepEqual(by['LEARN MORE (recorded, not opened)'].opened, [['https://science.nasa.gov/jupiter/', '_blank']]);
  });

  await check('star field consumed the seeded random sequence (canvas rendered)', async () => {
    const s = a.steps[0].state;
    assert.deepEqual(s.canvas, { w: 1280, h: 800 });
    assert.ok(s.random.calls > 1000, `Math.random calls: ${s.random.calls}`);
    assert.deepEqual(b.steps[0].state.random, s.random, 'contexts drew different star fields');
  });

  await check('two fresh contexts produce the same asserted DOM state at every step', async () => {
    assert.deepEqual(b.steps, a.steps);
  });

  await check('two fresh contexts produce byte-identical screenshots (page layer, WebGL canvas hidden)', async () => {
    assert.equal(b.hash, a.hash);
  });

  await check('no request depends on a public CDN/API (only the two local fixtures)', async () => {
    for (const r of runs) {
      assert.deepEqual([...new Set(r.external)].sort(), [
        'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
        'https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;700&family=Poppins:wght@300;400;500;600&display=swap',
      ]);
    }
  });

  await check('software WebGL: no unexpected page errors', async () => {
    assert.deepEqual(a.errors, []);
    assert.deepEqual(b.errors, []);
  });

  // ---------- no WebGL at all (hardware-dependent feature stubbed off) ----------
  console.log('WebGL disabled');
  const noGl = await chromium.launch({ args: ['--disable-3d-apis'] });
  browsers.push(noGl);
  {
    const { context, page, errors } = await openPage(noGl);
    const steps = await scenario(page, page.clock);
    await check('without WebGL the star field is skipped and the carousel still works', async () => {
      const by = Object.fromEntries(steps.map((s) => [s.label, s.state]));
      assert.equal(by.load.canvas, null);
      assert.deepEqual(steps.map((s) => s.state.activeSlide), a.steps.map((s) => s.state.activeSlide));
    });
    await check('without WebGL there is no uncaught error', async () => {
      assert.ok(!errors.some((e) => e.startsWith('pageerror')), errors.join(' | '));
      const unexpected = errors.filter((e) => !/Error creating WebGL context/.test(e));
      assert.deepEqual(unexpected, []);
    });
    await context.close();
  }

  if (EVIDENCE_DIR) writeFileSync(path.join(EVIDENCE_DIR, 'steps-context-1.json'), JSON.stringify(a.steps, null, 2));
} catch (e) {
  results.push({ name: 'harness', ok: false, error: e.stack || e.message });
  console.error(e);
} finally {
  for (const br of browsers) await br.close().catch(() => {});
  server?.kill();
}

const failed = results.filter((r) => !r.ok);
if (EVIDENCE_DIR) {
  writeFileSync(path.join(EVIDENCE_DIR, 'result.json'),
    JSON.stringify({ page: PAGE, now: NOW.toISOString(), seed: SEED, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
}
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
