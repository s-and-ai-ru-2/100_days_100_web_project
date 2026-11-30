#!/usr/bin/env node
// R60-T022 — Layout regression for "public/Mood Tracker/index.html" at 360×800 and 1280×800.
//
// Asserts on rendered layout (not screenshots):
//   * no unintended horizontal overflow in any section, including with a journal
//     fixture that contains long unbroken text (body{overflow-x:hidden} would hide it)
//   * controls are not clipped and keep usable sizes; mood buttons stay compact
//   * content order: stats → section header → card; sidebar beside main on desktop,
//     off-canvas drawer (#sidebar / #mobileOverlay) on mobile
//   * the same content is visible at both widths
//   * the only scroll region (desktop sidebar) scrolls vertically, never horizontally
//
// Bootstrap 5.3.3 is served from the local npm package; Chart.js is stubbed; fonts and
// icon CSS are replaced with empty stylesheets. The clock is frozen so #currentDate /
// #currentTime and the "today" filter are deterministic. No network is used.
//
// Run from the repository root:
//   npm i --no-save playwright bootstrap@5.3.3 && npx playwright install chromium
//   node tests/course/r60-t022.mjs
// Optional: EVIDENCE_DIR=work/R60-T022 saves screenshots + a JSON report there.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = '/public/Mood%20Tracker/index.html';
const PORT = Number(process.env.PORT || 4722);
const EVIDENCE_DIR = process.env.EVIDENCE_DIR ? path.resolve(ROOT, process.env.EVIDENCE_DIR) : null;
const NOW = new Date('2026-11-30T10:00:00Z');
const SECTIONS = ['mood', 'analysis', 'journal', 'insights', 'trends'];

let BOOTSTRAP_CSS;
try {
  const require = createRequire(path.join(ROOT, 'package.json'));
  BOOTSTRAP_CSS = readFileSync(require.resolve('bootstrap/dist/css/bootstrap.min.css'), 'utf8');
} catch {
  console.error('Missing local Bootstrap. Run: npm i --no-save bootstrap@5.3.3');
  process.exit(2);
}

// Long unbroken strings are the realistic overflow trigger (pasted URLs, keyboard mash).
const LONG = 'https://example.com/' + 'averyveryverylongunbrokenwordwithoutspaces'.repeat(4);
const FIXTURE_ENTRIES = [
  { mood: 'Calm', energy: 3, stress: 3, journal: 'Quiet day.', highlight: '', ts: NOW.getTime() - 3_600_000 },
  { mood: 'Happy ' + LONG, energy: 5, stress: 1, journal: 'Journal ' + LONG, highlight: LONG, ts: NOW.getTime() - 600_000 },
];

// ---------- local static server (same role as `npx serve .`) ----------
const SERVER_SRC = `
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[1], port = Number(process.argv[2]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png',
  '.jpg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.json':'application/json' };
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
    proc.stdout.on('data', (d) => {
      if (String(d).includes('ready')) { clearTimeout(timer); resolve(proc); }
    });
    proc.on('exit', (code) => reject(new Error(`server exited early (${code})`)));
  });
}

async function openPage(browser, viewport, entries) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.clock.install({ time: NOW });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const url = route.request().url();
    if (url.includes('bootstrap')) return route.fulfill({ contentType: 'text/css', body: BOOTSTRAP_CSS });
    if (url.includes('chart.js'))
      return route.fulfill({ contentType: 'text/javascript', body: 'window.Chart=class{constructor(){}destroy(){}update(){}};' });
    if (url.includes('fonts.googleapis.com') || url.includes('font-awesome'))
      return route.fulfill({ contentType: 'text/css', body: '' });
    return route.abort();
  });
  await context.addInitScript((data) => {
    localStorage.clear();
    if (data) localStorage.setItem('moodEntries', JSON.stringify(data));
  }, entries);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
  await page.waitForFunction(() => document.getElementById('currentTime')?.textContent.length > 0);
  return { context, page, errors };
}

// Elements in .main whose box leaves the viewport horizontally, plus scroll widths.
const overflowReport = (page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const main = document.querySelector('.main');
    const offenders = [...main.querySelectorAll('*')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.right > vw + 0.5 || r.left < -0.5);
      })
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].join('.') : ''} [${Math.round(el.getBoundingClientRect().left)}..${Math.round(el.getBoundingClientRect().right)}]`);
    return {
      vw,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      mainScrollWidth: main.scrollWidth,
      mainClientWidth: main.clientWidth,
      offenders: offenders.slice(0, 10),
    };
  });

// Visible text "fingerprint" for the active section and stats; used to compare widths.
const visibleContent = (page) =>
  page.evaluate(() => {
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const sec = document.querySelector('.section.active');
    return {
      stats: [...document.querySelectorAll('.stat-card span')].filter(shown).map((e) => e.textContent.trim()),
      heading: sec.querySelector('.section-header h1').textContent.trim(),
      controls: [...sec.querySelectorAll('button, input, select, textarea')].filter(shown)
        .map((e) => e.id || e.textContent.trim() || e.placeholder),
    };
  });

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
}

const shot = async (page, name) => {
  if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, name), fullPage: true });
};

let server, browser;
const contentByWidth = {};
try {
  server = await startServer();
  browser = await chromium.launch();
  if (EVIDENCE_DIR) mkdirSync(EVIDENCE_DIR, { recursive: true });

  for (const viewport of [{ width: 360, height: 800 }, { width: 1280, height: 800 }]) {
    const W = viewport.width;
    console.log(`viewport ${W}x${viewport.height}`);

    for (const [label, entries] of [['empty storage', null], ['long-text journal fixture', FIXTURE_ENTRIES]]) {
      const { context, page, errors } = await openPage(browser, viewport, entries);
      for (const id of SECTIONS) {
        await page.evaluate((s) => window.switchSection(s), id);
        await check(`${W}px · ${label} · #${id}: no horizontal overflow`, async () => {
          const r = await overflowReport(page);
          assert.deepEqual(r.offenders, [], `elements outside viewport: ${r.offenders.join(', ')}`);
          assert.ok(r.mainScrollWidth <= r.mainClientWidth + 1, `.main scrollWidth ${r.mainScrollWidth} > ${r.mainClientWidth}`);
          assert.ok(r.bodyScrollWidth <= r.vw + 1, `body scrollWidth ${r.bodyScrollWidth} > viewport ${r.vw}`);
        });
        if (entries && id === 'journal') await shot(page, `${W}-journal-long-text.png`);
      }
      await check(`${W}px · ${label}: no unexpected page errors`, async () => assert.deepEqual(errors, []));
      await context.close();
    }

    const { context, page, errors } = await openPage(browser, viewport, FIXTURE_ENTRIES);
    await page.evaluate(() => window.switchSection('mood'));

    await check(`${W}px: mood buttons stay compact (≤ 64px) and are fully visible`, async () => {
      const boxes = await page.$$eval('.mood-btn', (els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      assert.equal(boxes.length, 5);
      for (const b of boxes) {
        assert.ok(b.width <= 64 && b.height <= 64, `mood button ${Math.round(b.width)}×${Math.round(b.height)}`);
        assert.ok(b.width >= 44 && b.height >= 44, `mood button too small ${b.width}×${b.height}`);
        assert.ok(b.left >= 0 && b.right <= W, `mood button clipped [${b.left}, ${b.right}]`);
      }
      const rows = new Set(boxes.map((b) => Math.round(b.top)));
      assert.ok(rows.size <= 2, `mood buttons spread over ${rows.size} rows`);
    });

    await check(`${W}px: form controls are inside the card and not clipped`, async () => {
      const r = await page.evaluate(() => {
        const card = document.querySelector('#mood .card').getBoundingClientRect();
        return [...document.querySelectorAll('#mood .card input, #mood .card select, #mood .card textarea, #mood .card > button')]
          .map((e) => ({ id: e.id || e.textContent.trim(), ...e.getBoundingClientRect().toJSON() }))
          .filter((b) => b.left < card.left - 0.5 || b.right > card.right + 0.5 || b.width < 120 || b.height < 30);
      });
      assert.deepEqual(r, []);
    });

    await check(`${W}px: content order is stats → section header → card → Save Entry`, async () => {
      const t = await page.evaluate(() => ({
        stats: document.querySelector('.stats-grid').getBoundingClientRect().top,
        header: document.querySelector('#mood .section-header').getBoundingClientRect().top,
        moods: document.querySelector('.mood-selector').getBoundingClientRect().top,
        input: document.getElementById('moodInput').getBoundingClientRect().top,
        save: document.querySelector('#mood .card > button').getBoundingClientRect().top,
      }));
      assert.ok(t.stats < t.header && t.header < t.moods && t.moods < t.input && t.input < t.save, JSON.stringify(t));
    });

    if (W === 1280) {
      await check('1280px: sidebar keeps its width beside main; stats in one row', async () => {
        const r = await page.evaluate(() => ({
          sidebar: document.getElementById('sidebar').getBoundingClientRect().toJSON(),
          main: document.querySelector('.main').getBoundingClientRect().toJSON(),
          statTops: [...document.querySelectorAll('.stat-card')].map((e) => Math.round(e.getBoundingClientRect().top)),
        }));
        assert.ok(r.sidebar.width >= 280, `sidebar width ${r.sidebar.width}`);
        assert.ok(r.sidebar.right <= r.main.left + 1, 'sidebar overlaps main');
        assert.equal(new Set(r.statTops).size, 1, `stat cards on rows ${r.statTops}`);
      });
      await check('1280px: sidebar is the only scroll region and scrolls vertically only', async () => {
        const r = await page.evaluate(() => {
          const s = document.getElementById('sidebar');
          return { oy: getComputedStyle(s).overflowY, sw: s.scrollWidth, cw: s.clientWidth };
        });
        assert.equal(r.oy, 'auto');
        assert.ok(r.sw <= r.cw + 1, `sidebar scrolls horizontally (${r.sw} > ${r.cw})`);
        await page.locator('.sidebar-actions button').last().scrollIntoViewIfNeeded();
        assert.ok(await page.locator('.sidebar-actions button').last().isVisible());
      });
    } else {
      await check('360px: #sidebar is an off-canvas drawer opened by ☰ and closed by #mobileOverlay', async () => {
        const closed = await page.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().right);
        assert.ok(closed <= 0, `closed sidebar visible (right=${closed})`);
        await page.click('.menu-btn');
        await page.waitForTimeout(400);
        const open = await page.evaluate(() => ({
          s: document.getElementById('sidebar').getBoundingClientRect().toJSON(),
          overlay: getComputedStyle(document.getElementById('mobileOverlay')).visibility,
          date: document.getElementById('currentDate').getBoundingClientRect().toJSON(),
          time: document.getElementById('currentTime').getBoundingClientRect().toJSON(),
        }));
        assert.ok(open.s.left >= -0.5 && open.s.right <= 360.5, `drawer outside viewport ${JSON.stringify(open.s)}`);
        assert.equal(open.overlay, 'visible');
        for (const k of ['date', 'time']) assert.ok(open[k].width > 0 && open[k].right <= open.s.right, `#current${k} clipped`);
        await shot(page, '360-drawer-open.png');
        await page.mouse.click(350, 400); // overlay area to the right of the 280px drawer
        await page.waitForTimeout(400);
        const after = await page.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().right);
        assert.ok(after <= 0, 'overlay click did not close the drawer');
      });
    }

    await check(`${W}px: #currentDate / #currentTime use the frozen clock`, async () => {
      const d = await page.textContent('#currentDate');
      assert.equal(d, NOW.toDateString());
    });

    contentByWidth[W] = {};
    for (const id of SECTIONS) {
      await page.evaluate((s) => window.switchSection(s), id);
      contentByWidth[W][id] = await visibleContent(page);
      await shot(page, `${W}-${id}.png`);
    }
    await check(`${W}px: no unexpected page errors`, async () => assert.deepEqual(errors, []));
    await context.close();
  }

  await check('both widths show the same content in every section', async () => {
    assert.deepEqual(contentByWidth[360], contentByWidth[1280]);
  });
} catch (e) {
  results.push({ name: 'harness', ok: false, error: e.stack || e.message });
  console.error(e);
} finally {
  await browser?.close().catch(() => {});
  server?.kill();
}

const failed = results.filter((r) => !r.ok);
if (EVIDENCE_DIR) {
  writeFileSync(path.join(EVIDENCE_DIR, 'result.json'),
    JSON.stringify({ page: PAGE, now: NOW.toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
}
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
