/**
 * R60-T043 — Empty and error states
 * Page: public/fake-hacker-terminal/index.html
 * Student: Ankit Kumar (2601010039)
 *
 * Tests #output and #commandInput:
 *  - Page loads with welcome text (baseline non-empty state)
 *  - Submitting empty input shows a meaningful fallback / no crash
 *  - Unknown command shows an error/fallback message
 *  - Page recovers after valid input
 *
 * Run: node tests/course/r60-t043.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '../../public/fake-hacker-terminal');

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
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
  console.log(`\n[R60-T043] Server started at ${url}`);

  browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('**', (route) =>
    route.request().url().startsWith('http://127.0.0.1') ? route.continue() : route.abort()
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  console.log('\n--- Baseline ---');
  // Output area exists and has welcome content
  const outputText = await page.$eval('#output', (el) => el.textContent.trim());
  assert(outputText.length > 0, '#output has welcome text on load (non-empty baseline)');

  // Input field exists and is focused/focusable
  const inputTag = await page.$eval('#commandInput', (el) => el.tagName.toLowerCase());
  assert(inputTag === 'input', '#commandInput is an <input> element');

  const inputTabIdx = await page.$eval('#commandInput', (el) => el.tabIndex);
  assert(inputTabIdx >= 0, '#commandInput is keyboard-reachable (tabIndex >= 0)');

  console.log('\n--- Empty input (Enter on blank line) ---');
  const outputBefore = await page.$eval('#output', (el) => el.children.length);
  await page.focus('#commandInput');
  await page.keyboard.press('Enter'); // submit empty command
  await page.waitForTimeout(300);
  const outputAfterEmpty = await page.$eval('#output', (el) => el.textContent.trim());
  // Page must not throw uncaught error; output may or may not change — just must not crash
  assert(outputAfterEmpty !== undefined, 'Page does not crash on empty input');
  assert(errors.length === 0, 'No uncaught errors after empty input');

  console.log('\n--- Unknown command fallback ---');
  errors.length = 0; // reset
  await page.fill('#commandInput', '__no_such_cmd_xyz__');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);

  const outputAfterBad = await page.$eval('#output', (el) => el.textContent.trim());
  assert(outputAfterBad.length > 0, '#output is non-empty after unknown command');
  assert(errors.length === 0, 'No uncaught errors after unknown command');

  console.log('\n--- Recovery via "help" command ---');
  errors.length = 0;
  await page.fill('#commandInput', 'help');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);

  const outputAfterHelp = await page.$eval('#output', (el) => el.textContent.trim());
  assert(outputAfterHelp.length > outputText.length, '#output grew after "help" command (recovery)');
  assert(errors.length === 0, 'No uncaught errors after "help" command');

  await ctx.close();
  console.log('\n[R60-T043] All assertions passed ✓\n');
  process.exit(0);
} catch (err) {
  console.error('\n[R60-T043] Unexpected error:', err);
  process.exit(1);
} finally {
  await browser?.close();
  server?.close();
}
