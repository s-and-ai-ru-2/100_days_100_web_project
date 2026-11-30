/**
 * R60-T042 — Responsive layout checks
 * Page: public/boardgame-companion/index.html
 * Student: Ankit Kumar (2601010039)
 *
 * Tests layout at 360×800 (mobile) and 1280×800 (desktop) for:
 * #player1-card, #p1-score, #player2-card, #p2-score
 *
 * Run: node tests/course/r60-t042.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '../../public/boardgame-companion');

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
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

async function checkLayout(page, label) {
  console.log(`\n--- Layout check @ ${label} ---`);

  const bodyWidth = await page.$eval('body', (el) => el.scrollWidth);
  const vpWidth = await page.evaluate(() => window.innerWidth);

  assert(
    bodyWidth <= vpWidth + 1,
    `${label}: No unintended horizontal overflow (body.scrollWidth=${bodyWidth}, viewport=${vpWidth})`
  );

  for (const id of ['player1-card', 'p1-score', 'player2-card', 'p2-score']) {
    const box = await page.$eval(`#${id}`, (el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        left: r.left, right: r.right, width: r.width,
        display: style.display, visibility: style.visibility, opacity: style.opacity,
      };
    });

    assert(box.display !== 'none', `${label}: #${id} is not hidden (display !== none)`);
    assert(box.visibility !== 'hidden', `${label}: #${id} is not visibility:hidden`);
    assert(box.width > 0, `${label}: #${id} has positive width (${Math.round(box.width)}px)`);
    assert(box.left >= 0, `${label}: #${id} left edge is not clipped (left=${Math.round(box.left)})`);
    assert(box.right <= vpWidth + 2, `${label}: #${id} right edge is within viewport (right=${Math.round(box.right)}, vp=${vpWidth})`);
  }

  // Scores must be readable numbers
  for (const id of ['p1-score', 'p2-score']) {
    const text = await page.$eval(`#${id}`, (el) => el.textContent.trim());
    assert(!isNaN(Number(text)), `${label}: #${id} contains a numeric score ("${text}")`);
  }
}

let browser, server;

try {
  server = await startServer(ROOT);
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n[R60-T042] Server started at ${url}`);

  browser = await chromium.launch({ headless: true });

  for (const [w, h] of [[360, 800], [1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.route('**', (route) =>
      route.request().url().startsWith('http://127.0.0.1') ? route.continue() : route.abort()
    );
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    await checkLayout(page, `${w}×${h}`);
    assert(errors.length === 0, `${w}×${h}: No uncaught page errors`);

    await ctx.close();
  }

  console.log('\n[R60-T042] All assertions passed ✓\n');
  process.exit(0);
} catch (err) {
  console.error('\n[R60-T042] Unexpected error:', err);
  process.exit(1);
} finally {
  await browser?.close();
  server?.close();
}
