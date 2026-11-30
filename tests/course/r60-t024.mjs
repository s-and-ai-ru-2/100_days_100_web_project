#!/usr/bin/env node
// R60-T024 — Repeat-initialisation / repeat-interaction regression for
// public/minimalist-kanban-board/index.html
//
// Verifies that doing things twice produces exactly one intended update:
//   * initialising app.js a second time (duplicate <script>) — no error, and the
//     event-listener count on #themeToggleBtn, #addCardBtn, the modal buttons and each
//     lane (#todo-lane …) is unchanged (read via Chrome DevTools Protocol)
//   * one theme click flips the theme exactly once
//   * pressing Enter twice on "Confirm Task" creates one card (#todo-count +1)
//   * two cards created in the same millisecond get distinct ids; deleting one deletes one
//   * dragging the same card into the same lane twice keeps one DOM node
//   * a reload re-renders from storage without duplicates
//   * no page timers are left running and no test-created listener remains
//
// Run from the repository root:
//   npm i --no-save playwright && npx playwright install chromium
//   node tests/course/r60-t024.mjs
// Optional: EVIDENCE_DIR=work/R60-T024 saves screenshots + a JSON report there.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = '/public/minimalist-kanban-board/';
const PORT = Number(process.env.PORT || 4724);
const EVIDENCE_DIR = process.env.EVIDENCE_DIR ? path.resolve(ROOT, process.env.EVIDENCE_DIR) : null;
const NOW = new Date('2026-11-30T10:00:00Z');
const STORAGE_KEY = 'kanban_workspace_cards';
const SEED = [
  { id: 'seed_1', title: 'Plan sprint', tag: 'tag-blue', lane: 'todo' },
  { id: 'seed_2', title: 'Review PR', tag: 'tag-purple', lane: 'progress' },
];

// ---------- local static server (same role as `npx serve .`) ----------
const SERVER_SRC = `
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[1], port = Number(process.argv[2]);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' };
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

// Track timers and matchMedia listeners created by the page.
const INSTRUMENT = () => {
  const active = new Set();
  const wrap = (setName, clearName, repeat) => {
    const set = window[setName], clear = window[clearName];
    window[setName] = function (fn, ms, ...a) {
      let id;
      const cb = typeof fn === 'function' ? (...x) => { if (!repeat) active.delete(id); fn(...x); } : fn;
      id = set.call(window, cb, ms, ...a);
      active.add(id);
      return id;
    };
    window[clearName] = function (id) { active.delete(id); return clear.call(window, id); };
  };
  wrap('setTimeout', 'clearTimeout', false);
  wrap('setInterval', 'clearInterval', true);
  window.__activeTimers = () => active.size;
  let mq = 0;
  const add = MediaQueryList.prototype.addEventListener;
  MediaQueryList.prototype.addEventListener = function (...a) { mq++; return add.apply(this, a); };
  window.__mediaQueryListeners = () => mq;
};

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
}

let server, browser;
try {
  server = await startServer();
  browser = await chromium.launch();
  if (EVIDENCE_DIR) mkdirSync(EVIDENCE_DIR, { recursive: true });

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  await context.clock.install({ time: NOW });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await context.addInitScript(INSTRUMENT);
  await context.addInitScript(([key, seed]) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify(seed));
      sessionStorage.setItem('seeded', '1');
    }
  }, [STORAGE_KEY, SEED]);

  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${PORT}${DIR}index.html`);

  const cdp = await context.newCDPSession(page);
  const TARGETS = ['#themeToggleBtn', '#addCardBtn', '#submitCardBtn', '#cancelModalBtn', '#todo-lane', '#progress-lane', '#done-lane'];
  const listenerCounts = async () => {
    const out = {};
    for (const sel of TARGETS) {
      const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      out[sel] = listeners.length;
      await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
    }
    out.matchMedia = await page.evaluate(() => window.__mediaQueryListeners());
    return out;
  };
  const board = () => page.evaluate((key) => ({
    dom: Object.fromEntries(['todo', 'progress', 'done'].map((l) =>
      [l, [...document.querySelectorAll(`#${l}-lane .kanban-card`)].map((c) => c.dataset.id)])),
    counters: Object.fromEntries(['todo', 'progress', 'done'].map((l) => [l, Number(document.getElementById(`${l}-count`).textContent)])),
    stored: JSON.parse(localStorage.getItem(key)),
  }), STORAGE_KEY);
  const assertConsistent = (b) => {
    for (const lane of ['todo', 'progress', 'done']) {
      const ids = b.dom[lane];
      assert.equal(new Set(ids).size, ids.length, `duplicate card nodes in ${lane}: ${ids}`);
      assert.equal(b.counters[lane], ids.length, `#${lane}-count ${b.counters[lane]} ≠ ${ids.length} cards`);
      assert.deepEqual(ids, b.stored.filter((c) => c.lane === lane).map((c) => c.id), `${lane} DOM ≠ storage`);
    }
    const all = b.stored.map((c) => c.id);
    assert.equal(new Set(all).size, all.length, `duplicate ids in storage: ${all}`);
  };

  console.log('first initialisation');
  let baseline;
  await check('seeded board renders once with matching counters', async () => {
    const b = await board();
    assert.deepEqual(b.dom, { todo: ['seed_1'], progress: ['seed_2'], done: [] });
    assertConsistent(b);
    baseline = await listenerCounts();
  });

  console.log('second initialisation (app.js loaded again)');
  await check('loading app.js a second time does not throw', async () => {
    await page.addScriptTag({ url: `${DIR}app.js` });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    assert.deepEqual(errors, []);
  });
  await check('listener counts are unchanged after the second initialisation', async () => {
    assert.deepEqual(await listenerCounts(), baseline);
  });
  await check('cards are not duplicated by the second initialisation', async () => {
    const b = await board();
    assert.deepEqual(b.dom, { todo: ['seed_1'], progress: ['seed_2'], done: [] });
    assertConsistent(b);
  });

  console.log('repeated interactions');
  await check('#themeToggleBtn: one click flips the theme once, a second click restores it', async () => {
    const start = await page.getAttribute('html', 'data-theme');
    await page.click('#themeToggleBtn');
    const once = await page.getAttribute('html', 'data-theme');
    assert.notEqual(once, start, 'theme did not change (handler bound an even number of times?)');
    await page.click('#themeToggleBtn');
    assert.equal(await page.getAttribute('html', 'data-theme'), start);
  });

  await check('#addCardBtn → Enter twice on "Confirm Task" creates exactly one card', async () => {
    await page.click('#addCardBtn');
    await page.fill('#taskTitle', 'Write regression test');
    await page.focus('#submitCardBtn');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    // Close the modal again if the second Enter re-opened it via the focused "Add" button.
    if (await page.evaluate(() => document.getElementById('cardModal').classList.contains('active'))) {
      await page.click('#cancelModalBtn');
    }
    const b = await board();
    assert.equal(b.dom.todo.length, 2, `todo lane: ${b.dom.todo}`);
    assert.equal(b.counters.todo, 2);
    assertConsistent(b);
    if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'after-enter-twice.png') });
  });

  await check('two cards created in the same millisecond get distinct ids', async () => {
    await context.clock.pauseAt(new Date(NOW.getTime() + 60_000)); // Date.now() is constant now
    await page.evaluate(() => {
      for (const t of ['Same-ms A', 'Same-ms B']) {
        document.getElementById('addCardBtn').click();
        document.getElementById('taskTitle').value = t;
        document.getElementById('submitCardBtn').click();
      }
    });
    await context.clock.resume();
    const b = await board();
    assert.equal(b.dom.todo.length, 4);
    assertConsistent(b);
  });

  await check('deleting one of those cards removes exactly one', async () => {
    await page.locator('#todo-lane .kanban-card', { hasText: 'Same-ms A' }).locator('.delete-card-btn').click();
    const b = await board();
    assert.equal(b.dom.todo.length, 3, `todo lane: ${b.dom.todo}`);
    assert.ok(b.stored.some((c) => c.title === 'Same-ms B'), 'the other same-ms card was deleted too');
    assertConsistent(b);
  });

  await check('dragging a card into the same lane twice keeps one node and correct counters', async () => {
    const card = page.locator('#todo-lane .kanban-card[data-id="seed_1"]');
    await card.dragTo(page.locator('#done-lane'));
    await page.locator('#done-lane .kanban-card[data-id="seed_1"]').dragTo(page.locator('#done-lane'));
    const b = await board();
    assert.deepEqual(b.dom.done, ['seed_1']);
    assertConsistent(b);
  });

  await check('reload re-renders from storage without duplicates', async () => {
    const before = await board();
    await page.reload();
    const after = await board();
    assert.deepEqual(after.dom, before.dom);
    assertConsistent(after);
    assert.deepEqual(await listenerCounts(), baseline);
    if (EVIDENCE_DIR) await page.screenshot({ path: path.join(EVIDENCE_DIR, 'after-reload.png') });
  });

  await check('cleanup: no page timers left running', async () => {
    assert.equal(await page.evaluate(() => window.__activeTimers()), 0);
  });
  await check('no unexpected page errors', async () => assert.deepEqual(errors, []));

  await context.close();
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
    JSON.stringify({ page: `${DIR}index.html`, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
}
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
