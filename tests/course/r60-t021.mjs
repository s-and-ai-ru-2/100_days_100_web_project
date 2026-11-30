#!/usr/bin/env node
// R60-T021 — Keyboard regression for public/Planet_gesture_formation/index.html
//
// Checks Tab traversal, visible focus and keyboard activation for the page's
// real interactive controls (#navbar menu headers, the tracking toggle inside
// the "Camera & Tracking" dropdown, the mobile hamburger / close buttons).
//
// The camera / MediaPipe CDN scripts are stubbed so the test needs no webcam,
// no camera permission and no network. Exits non-zero on any failed assertion
// or unexpected page error.
//
// Run from the repository root:
//   npm i --no-save playwright && npx playwright install chromium
//   node tests/course/r60-t021.mjs
// Optional: EVIDENCE_DIR=work/R60-T021 saves screenshots + a JSON report there.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = '/public/Planet_gesture_formation/index.html';
const PORT = Number(process.env.PORT || 4721);
const EVIDENCE_DIR = process.env.EVIDENCE_DIR
  ? path.resolve(ROOT, process.env.EVIDENCE_DIR)
  : null;

// ---------- local static server (same role as `npx serve .`) ----------
const SERVER_SRC = `
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[1], port = Number(process.argv[2]);
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.json':'application/json', '.ico':'image/x-icon' };
http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log('ready'));
`;

function startServer() {
  const proc = spawn(process.execPath, ['-e', SERVER_SRC, ROOT, String(PORT)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server not ready in 10s')), 10000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('ready')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.on('exit', (code) => reject(new Error(`server exited early (${code})`)));
  });
}

// ---------- stubs for hardware / network ----------
const MEDIAPIPE_STUB = `
window.Hands = class { setOptions(){} onResults(){} send(){ return Promise.resolve(); } };
window.Camera = class { start(){ return Promise.resolve(); } stop(){} };
window.__mediapipeStubbed = true;
`;

async function newPage(browser, viewport, isMobile = false) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch: isMobile });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const url = route.request().url();
    if (url.includes('@mediapipe')) {
      return route.fulfill({ contentType: 'text/javascript', body: MEDIAPIPE_STUB });
    }
    if (url.includes('fonts.googleapis.com')) {
      return route.fulfill({ contentType: 'text/css', body: '/* font stub */' });
    }
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
  await page.waitForFunction(() => window.__mediapipeStubbed === true && window.__Aevai);
  return { context, page, errors };
}

const focusInfo = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    let hidden = false;
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === 'hidden' || s.display === 'none') hidden = true;
    }
    return {
      id: el.id,
      cls: el.className,
      text: (el.textContent || '').trim().slice(0, 30),
      outlineStyle: cs.outlineStyle,
      outlineWidth: parseFloat(cs.outlineWidth),
      rendered: !hidden && r.width > 0 && r.height > 0,
    };
  });

const assertVisibleFocus = (f, label) => {
  assert.ok(f.rendered, `${label}: focused element is not rendered (${JSON.stringify(f)})`);
  assert.ok(
    f.outlineStyle !== 'none' && f.outlineWidth > 0,
    `${label}: no visible focus indicator (${JSON.stringify(f)})`
  );
};

const dropdownOpen = (page, id) =>
  page.evaluate((id) => {
    const d = document.getElementById(id);
    const s = getComputedStyle(d);
    return s.visibility !== 'hidden' && d.getBoundingClientRect().height > 20;
  }, id);

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.log(`  ✗ ${name}\n      ${e.message}`);
  }
}

let server, browser;
try {
  server = await startServer();
  browser = await chromium.launch();
  if (EVIDENCE_DIR) mkdirSync(EVIDENCE_DIR, { recursive: true });

  // ---------------- desktop 1280×800 ----------------
  console.log('desktop 1280x800');
  {
    const { context, page, errors } = await newPage(browser, { width: 1280, height: 800 });

    await check('no positive tabindex on the page', async () => {
      const bad = await page.$$eval('[tabindex]', (els) =>
        els.filter((e) => Number(e.getAttribute('tabindex')) > 0).map((e) => e.outerHTML.slice(0, 80))
      );
      assert.deepEqual(bad, []);
    });

    await check('Tab reaches "Camera & Tracking" header with visible focus', async () => {
      await page.keyboard.press('Tab');
      const f = await focusInfo(page);
      assert.match(f.text, /Camera/, `focused: ${JSON.stringify(f)}`);
      assertVisibleFocus(f, 'camera header');
      if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'desktop-focus-camera.png') });
    });

    await check('Tab reaches "Instructions" header next (closed dropdown content is skipped)', async () => {
      await page.keyboard.press('Tab');
      const f = await focusInfo(page);
      assert.match(f.text, /Instructions/, `focused: ${JSON.stringify(f)}`);
      assertVisibleFocus(f, 'instructions header');
      await page.keyboard.press('Shift+Tab');
      assert.match((await focusInfo(page)).text, /Camera/);
    });

    await check('Enter opens the camera dropdown and sets aria-expanded', async () => {
      assert.equal(await page.getAttribute('#cameraNavItem .nav-trigger', 'aria-expanded'), 'false');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350); // max-height transition
      assert.equal(await page.getAttribute('#cameraNavItem .nav-trigger', 'aria-expanded'), 'true');
      assert.ok(await dropdownOpen(page, 'cameraDropdown'), 'camera dropdown did not open');
    });

    await check('Tab reaches the tracking toggle; Space operates it', async () => {
      await page.keyboard.press('Tab');
      const f = await focusInfo(page);
      assert.equal(f.id, 'trackingToggle', `focused: ${JSON.stringify(f)}`);
      assertVisibleFocus(f, 'tracking toggle');
      if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'desktop-focus-toggle.png') });
      const before = await page.isChecked('#trackingToggle');
      await page.keyboard.press('Space');
      assert.equal(await page.isChecked('#trackingToggle'), !before);
      await page.keyboard.press('Space');
      assert.equal(await page.isChecked('#trackingToggle'), before);
    });

    await check('Escape closes the dropdown and returns focus to its header', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      assert.equal(await dropdownOpen(page, 'cameraDropdown'), false);
      assert.equal(await page.getAttribute('#cameraNavItem .nav-trigger', 'aria-expanded'), 'false');
      assert.match((await focusInfo(page)).text, /Camera/);
    });

    await check('Space opens Instructions; only one dropdown is open at a time', async () => {
      await page.keyboard.press('Enter'); // reopen camera
      await page.waitForTimeout(350);
      await page.keyboard.press('Tab'); // -> tracking toggle
      await page.keyboard.press('Tab'); // -> Instructions header
      assert.match((await focusInfo(page)).text, /Instructions/);
      await page.keyboard.press('Space');
      await page.waitForTimeout(350);
      assert.ok(await dropdownOpen(page, 'instructionsDropdown'), 'instructions did not open');
      assert.equal(await page.getAttribute('#instructionsNavItem .nav-trigger', 'aria-expanded'), 'true');
      assert.equal(await page.getAttribute('#cameraNavItem .nav-trigger', 'aria-expanded'), 'false');
      if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'desktop-instructions-open.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      assert.equal(await dropdownOpen(page, 'instructionsDropdown'), false);
    });

    await check('mouse hover still opens a dropdown (teaching behaviour kept)', async () => {
      await page.hover('#instructionsNavItem .nav-trigger');
      await page.waitForTimeout(350);
      assert.ok(await dropdownOpen(page, 'instructionsDropdown'));
      await page.mouse.move(640, 600);
    });

    await check('desktop: no unexpected page errors', async () => {
      assert.deepEqual(errors, []);
    });
    await context.close();
  }

  // ---------------- mobile 375×812 ----------------
  console.log('mobile 375x812');
  {
    const { context, page, errors } = await newPage(browser, { width: 375, height: 812 }, true);

    await check('Tab reaches the hamburger button with visible focus', async () => {
      let f;
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab');
        f = await focusInfo(page);
        if (f.id === 'mobileMenuBtn') break;
      }
      assert.equal(f.id, 'mobileMenuBtn', `focused: ${JSON.stringify(f)}`);
      assertVisibleFocus(f, 'hamburger');
    });

    await check('Enter opens the mobile menu; headers are reachable and toggle the accordion', async () => {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      assert.equal(await page.getAttribute('#mobileMenuBtn', 'aria-expanded'), 'true');
      await page.focus('#cameraNavItem .nav-trigger');
      assertVisibleFocus(await focusInfo(page), 'mobile camera header');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      assert.equal(await page.getAttribute('#cameraNavItem .nav-trigger', 'aria-expanded'), 'true');
      assert.ok(await dropdownOpen(page, 'cameraDropdown'), 'accordion did not open');
      await page.keyboard.press('Tab');
      assert.equal((await focusInfo(page)).id, 'trackingToggle');
      if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'mobile-menu-open.png') });
    });

    await check('Escape closes the mobile menu', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      assert.equal(await page.getAttribute('#mobileMenuBtn', 'aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.getElementById('navMenu').classList.contains('mobile-open')), false);
    });

    await check('mobile: no unexpected page errors', async () => {
      assert.deepEqual(errors, []);
    });
    await context.close();
  }
} catch (e) {
  results.push({ name: 'harness', ok: false, error: e.stack || e.message });
  console.error(e);
} finally {
  await browser?.close().catch(() => {});
  server?.kill();
}

const failed = results.filter((r) => !r.ok);
if (EVIDENCE_DIR) {
  writeFileSync(
    path.join(EVIDENCE_DIR, 'result.json'),
    JSON.stringify({ page: PAGE, passed: results.length - failed.length, failed: failed.length, results }, null, 2)
  );
}
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
