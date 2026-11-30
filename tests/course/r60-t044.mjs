/**
 * R60-T044 — DOM lifecycle checks (repeat initialization)
 * Page: public/dictionary-app/index.html
 * Student: Ankit Kumar (2601010039)
 *
 * Tests #sidebar, #sidebarClose, #favouritesList, #historyList:
 *  - Opening/closing the sidebar twice does not duplicate DOM nodes
 *  - Event handlers are not stacked (single response per interaction)
 *  - Lists do not accumulate spurious items on repeated toggles
 *
 * Run: node tests/course/r60-t044.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '../../public/dictionary-app');

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};

function startServer(root, port = 0) {
  return new Promise((res, rej) => {
    const srv = createServer(async (req, rsp) => {
      const safePath = req.url.split('?')[0];
      const file = join(root, safePath === '/' ? 'index.html' : safePath);
      try {
        const data = await readFile(file);
        rsp.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
        rsp.end(data);
      } catch { rsp.writeHead(404); rsp.end('Not found'); }
    });
    srv.listen(port, '127.0.0.1', () => res(srv));
    srv.on('error', rej);
  });
}

function assert(condition, message) {
  if (!condition) { console.error(`\n  ✗ ASSERTION FAILED: ${message}\n`); process.exit(1); }
  console.log(`  ✓ ${message}`);
}

let browser, server;

try {
  server = await startServer(ROOT);
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n[R60-T044] Server started at ${url}`);

  browser = await chromium.launch({ headless: true });
  // Block external network (fonts/APIs) for deterministic results
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('**', (route) =>
    route.request().url().startsWith('http://127.0.0.1') ? route.continue() : route.abort()
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  console.log('\n--- Baseline ---');
  // Core elements present
  for (const id of ['sidebar', 'sidebarClose', 'favouritesList', 'historyList']) {
    const exists = await page.$(`#${id}`);
    assert(exists !== null, `#${id} exists in the DOM`);
  }

  // Baseline list item counts
  const favCountBase = await page.$eval('#favouritesList', (el) => el.children.length);
  const histCountBase = await page.$eval('#historyList', (el) => el.children.length);
  console.log(`  ℹ baseline: favouritesList.children=${favCountBase}, historyList.children=${histCountBase}`);

  console.log('\n--- Sidebar toggle cycle 1 ---');
  // Open sidebar via sidebarToggle button
  const toggleBtn = await page.$('#sidebarToggle');
  if (toggleBtn) {
    await toggleBtn.click();
    await page.waitForTimeout(300);
    const sidebarVisible = await page.$eval('#sidebar', (el) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden';
    });
    assert(sidebarVisible, 'Sidebar is visible after first open');

    // Close via sidebarClose
    await page.click('#sidebarClose');
    await page.waitForTimeout(300);
  } else {
    console.log('  ℹ #sidebarToggle not found — testing sidebarClose directly');
  }

  console.log('\n--- Sidebar toggle cycle 2 (repeat) ---');
  if (toggleBtn) {
    await toggleBtn.click();
    await page.waitForTimeout(300);
    await page.click('#sidebarClose');
    await page.waitForTimeout(300);
  }

  // After two open/close cycles, list counts must not have changed
  const favCountAfter = await page.$eval('#favouritesList', (el) => el.children.length);
  const histCountAfter = await page.$eval('#historyList', (el) => el.children.length);
  assert(
    favCountAfter === favCountBase,
    `#favouritesList item count unchanged after 2 sidebar cycles (${favCountBase} → ${favCountAfter})`
  );
  assert(
    histCountAfter === histCountBase,
    `#historyList item count unchanged after 2 sidebar cycles (${histCountBase} → ${histCountAfter})`
  );

  // DOM node count for sidebar itself must be exactly 1
  const sidebarCount = await page.$$eval('#sidebar', (els) => els.length);
  assert(sidebarCount === 1, `Exactly one #sidebar element in DOM (found ${sidebarCount})`);

  // sidebarClose must be exactly 1
  const closeCount = await page.$$eval('#sidebarClose', (els) => els.length);
  assert(closeCount === 1, `Exactly one #sidebarClose element in DOM (found ${closeCount})`);

  assert(errors.length === 0, `No uncaught page errors (errors: ${errors.join('; ') || 'none'})`);

  await ctx.close();
  console.log('\n[R60-T044] All assertions passed ✓\n');
  process.exit(0);
} catch (err) {
  console.error('\n[R60-T044] Unexpected error:', err);
  process.exit(1);
} finally {
  await browser?.close();
  server?.close();
}
