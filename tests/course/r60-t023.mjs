#!/usr/bin/env node
// R60-T023 — Empty / error display regression for public/Cricket-Scorecard/index.html
//
// Fixtures (no real network, no API key):
//   * mock mode + a search that matches nothing        → "No matches" empty state, recovers on clear
//   * API mode + HTTP 500 from api.cricapi.com          → error state with "Try again"; recent still shown
//   * restored fixture (tests/course/fixtures/r60-t023/current-matches.json) → retry recovers
//   * API mode + empty data (fixtures/r60-t023/empty.json) → "No live / upcoming" messages
//   * search typed while matches are still loading      → applied once they arrive
// API mode is selected with window.CRICKET_CONFIG = { useMockData:false, apiKey:'test-key' }.
//
// Run from the repository root:
//   npm i --no-save playwright && npx playwright install chromium
//   node tests/course/r60-t023.mjs
// Optional: EVIDENCE_DIR=work/R60-T023 saves screenshots + a JSON report there.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PAGE = '/public/Cricket-Scorecard/index.html';
const PORT = Number(process.env.PORT || 4723);
const EVIDENCE_DIR = process.env.EVIDENCE_DIR ? path.resolve(ROOT, process.env.EVIDENCE_DIR) : null;
const FIXTURES = path.join(HERE, 'fixtures/r60-t023');
const MATCHES_FIXTURE = readFileSync(path.join(FIXTURES, 'current-matches.json'), 'utf8');
const EMPTY_FIXTURE = readFileSync(path.join(FIXTURES, 'empty.json'), 'utf8');
const API = /^https:\/\/api\.cricapi\.com\//;
const SECTIONS = ['live-matches', 'upcoming-matches', 'recent-matches'];

// ---------- local static server (same role as `npx serve .`) ----------
const SERVER_SRC = `
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[1], port = Number(process.argv[2]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json' };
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

/**
 * @param {object} opts
 * @param {boolean} [opts.apiMode]  select the fetch path via window.CRICKET_CONFIG
 * @param {(route) => any} [opts.api] handler for api.cricapi.com requests
 */
async function openPage(browser, { apiMode = false, api } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light',
  });
  // Any request leaving 127.0.0.1 is either the API fixture or a test failure.
  const stray = [];
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const url = route.request().url();
    if (API.test(url) && api) return api(route);
    stray.push(url);
    return route.abort();
  });
  if (apiMode) {
    await context.addInitScript(() => {
      window.CRICKET_CONFIG = { useMockData: false, apiKey: 'test-key' };
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  return { context, page, errors, stray };
}

const sectionState = (page) =>
  page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
    const c = document.getElementById(id);
    const shown = (el) => el.getBoundingClientRect().height > 0 && getComputedStyle(el).display !== 'none';
    return [id, {
      cards: [...c.querySelectorAll('.match-card')].filter(shown).map((e) => e.querySelector('.match-teams').textContent.trim()),
      messages: [...c.querySelectorAll('.state-message, p')].filter((p) => !p.closest('.match-card') && shown(p))
        .map((p) => ({ text: p.textContent.trim(), role: p.getAttribute('role') })),
      buttons: [...c.querySelectorAll('button')].filter(shown).map((b) => b.textContent.trim()),
    }];
  })), SECTIONS);

const waitForCards = (page) => page.waitForFunction(() => document.querySelectorAll('.match-card').length > 0);

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
}
const shot = async (page, name) => { if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, name), fullPage: true }); };

let server, browser;
try {
  server = await startServer();
  browser = await chromium.launch();
  if (EVIDENCE_DIR) mkdirSync(EVIDENCE_DIR, { recursive: true });

  // ---------- 1. empty search result (mock data) ----------
  console.log('fixture: search with no matches (mock data)');
  {
    const { context, page, errors, stray } = await openPage(browser);
    await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
    await waitForCards(page);

    await check('baseline data renders 9 cards (4 live/upcoming + 5 recent)', async () => {
      const s = await sectionState(page);
      assert.equal(s['live-matches'].cards.length + s['upcoming-matches'].cards.length + s['recent-matches'].cards.length, 9);
    });

    await check('search "zzzz" shows a "No matches" message in every section', async () => {
      await page.fill('#searchInput', 'zzzz');
      const s = await sectionState(page);
      for (const id of SECTIONS) {
        assert.deepEqual(s[id].cards, [], `${id} still shows cards`);
        assert.ok(s[id].messages.some((m) => m.text === 'No matches for "zzzz".' && m.role === 'status'),
          `${id} has no empty-state message: ${JSON.stringify(s[id].messages)}`);
      }
      await shot(page, 'search-empty.png');
    });

    await check('a partial match shows the message only where nothing matches', async () => {
      await page.fill('#searchInput', 'india');
      const s = await sectionState(page);
      assert.deepEqual(s['live-matches'].cards, ['India vs Australia, 1st Test']);
      assert.deepEqual(s['recent-matches'].cards, ['India vs England, 2nd ODI']);
      assert.deepEqual(s['upcoming-matches'].cards, []);
      assert.equal(s['upcoming-matches'].messages.length, 1);
      assert.equal(s['live-matches'].messages.length, 0);
    });

    await check('clearing the search recovers all cards and removes the messages', async () => {
      await page.fill('#searchInput', '');
      const s = await sectionState(page);
      for (const id of SECTIONS) assert.deepEqual(s[id].messages, [], `${id} kept a message`);
      assert.equal(Object.values(s).reduce((n, v) => n + v.cards.length, 0), 9);
    });

    await check('#toggleTheme still toggles the theme', async () => {
      const before = await page.evaluate(() => document.body.className);
      await page.click('#toggleTheme');
      assert.notEqual(await page.evaluate(() => document.body.className), before);
    });

    await check('mock mode: no page errors and no network requests', async () => {
      assert.deepEqual(errors, []);
      assert.deepEqual(stray, []);
    });
    await context.close();
  }

  // ---------- 2. failed request, then restored fixture ----------
  console.log('fixture: API returns HTTP 500, then the restored fixture');
  {
    let apiCalls = 0;
    let fail = true;
    const { context, page, errors, stray } = await openPage(browser, {
      apiMode: true,
      api: (route) => {
        apiCalls++;
        return fail
          ? route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' })
          : route.fulfill({ status: 200, contentType: 'application/json', body: MATCHES_FIXTURE });
      },
    });
    await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
    await page.waitForFunction(() => !document.querySelector('#live-matches .loading'));

    await check('live and upcoming show an error alert with a "Try again" button', async () => {
      const s = await sectionState(page);
      assert.equal(apiCalls, 1, 'API mode was not used');
      for (const id of ['live-matches', 'upcoming-matches']) {
        assert.ok(s[id].messages.some((m) => /^Failed to load/.test(m.text) && m.role === 'alert'),
          `${id}: ${JSON.stringify(s[id].messages)}`);
        assert.deepEqual(s[id].buttons, ['Try again'], `${id} has no retry button`);
      }
      await shot(page, 'api-500.png');
    });

    await check('recent matches are not stuck on "Loading…" after the failure', async () => {
      const s = await sectionState(page);
      assert.ok(!s['recent-matches'].messages.some((m) => /Loading/.test(m.text)), JSON.stringify(s['recent-matches'].messages));
      assert.equal(s['recent-matches'].cards.length, 5);
    });

    await check('only the expected, handled errors are logged (no uncaught error)', async () => {
      assert.ok(!errors.some((e) => e.startsWith('pageerror')), errors.join('\n'));
      const unexpected = errors.filter((e) => !/status of 500/.test(e) && !/Failed to fetch data/.test(e));
      assert.deepEqual(unexpected, []);
      errors.length = 0;
    });

    await check('"Try again" with the restored fixture recovers', async () => {
      fail = false;
      await page.locator('#live-matches .retry-btn').focus();
      await page.keyboard.press('Enter');
      await waitForCards(page);
      await page.waitForFunction(() => !document.querySelector('.state-error'));
      const s = await sectionState(page);
      assert.equal(apiCalls, 2);
      assert.deepEqual(s['live-matches'].cards, ['Nepal vs Scotland, 2nd T20I']);
      assert.deepEqual(s['upcoming-matches'].cards, ['Ireland vs Netherlands, 1st ODI']);
      assert.equal(s['recent-matches'].cards.length, 5);
      assert.deepEqual(errors, [], 'errors after recovery');
      await shot(page, 'api-recovered.png');
    });

    await check('API mode: no requests other than the API fixture', async () => assert.deepEqual(stray, []));
    await context.close();
  }

  // ---------- 3. empty API result ----------
  console.log('fixture: API returns an empty list');
  {
    const { context, page, errors } = await openPage(browser, {
      apiMode: true,
      api: (route) => route.fulfill({ status: 200, contentType: 'application/json', body: EMPTY_FIXTURE }),
    });
    await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
    await page.waitForFunction(() => !document.querySelector('#live-matches .loading'));
    await check('empty data shows "No live matches" and "No upcoming fixtures"', async () => {
      const s = await sectionState(page);
      assert.deepEqual(s['live-matches'].messages.map((m) => m.text), ['No live matches available.']);
      assert.deepEqual(s['upcoming-matches'].messages.map((m) => m.text), ['No upcoming fixtures available.']);
      assert.equal(s['recent-matches'].cards.length, 5);
    });
    await check('empty data: no page errors', async () => assert.deepEqual(errors, []));
    await context.close();
  }

  // ---------- 4. search typed during loading ----------
  console.log('fixture: search typed while loading (mock data)');
  {
    const { context, page, errors } = await openPage(browser);
    await page.goto(`http://127.0.0.1:${PORT}${PAGE}`);
    await page.fill('#searchInput', 'australia'); // mock data arrives after ~800 ms
    await waitForCards(page);
    await check('a search typed before data arrives is applied to the rendered cards', async () => {
      const s = await sectionState(page);
      const visible = SECTIONS.flatMap((id) => s[id].cards);
      assert.deepEqual(visible, ['India vs Australia, 1st Test', 'Australia vs South Africa, 1st T20I']);
    });
    await check('search-during-load: no page errors', async () => assert.deepEqual(errors, []));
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
  writeFileSync(path.join(EVIDENCE_DIR, 'result.json'),
    JSON.stringify({ page: PAGE, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
}
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
