import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT_DIR = process.cwd();
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const DETERMINISTIC_EVENTS = [
  {
    year: 1969,
    title: 'Apollo 11 Moon Landing',
    category: 'Space',
    era: 'Space',
    importance: 5,
    description: 'First crewed lunar landing mission in human history.',
    image: 'images/fixture-space.svg',
  },
  {
    year: 1440,
    title: 'Gutenberg Printing Press',
    category: 'Technology',
    era: 'Middle Ages',
    importance: 5,
    description: 'Movable-type printing press accelerates knowledge sharing.',
    image: 'images/fixture-press.svg',
  },
  {
    year: -2560,
    title: 'Great Pyramid of Giza',
    category: 'Architecture',
    era: 'Ancient',
    importance: 4,
    description: 'Monumental engineering milestone of ancient Egypt.',
    image: 'images/fixture-pyramid.svg',
  },
];

const FIXTURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
  <rect width="320" height="240" fill="#0b162c"/>
  <circle cx="160" cy="120" r="64" fill="#38bdf8" fill-opacity="0.35"/>
  <text x="160" y="126" fill="#e8efff" font-family="sans-serif" font-size="16" text-anchor="middle">ChronoSphere Fixture</text>
</svg>`;

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let filePath = path.join(ROOT_DIR, cleanUrl);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/public/Chronosphere/index.html` });
    });
  });
}

async function runDeterministicContext(browser, baseUrl, runIndex) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'UTC',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // Lock network to local server + deterministic JSON/SVG fixtures (reject any external host)
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith('http://127.0.0.1')) {
      return route.abort('failed');
    }
    if (url.endsWith('/events.json')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(DETERMINISTIC_EVENTS),
      });
    }
    if (url.includes('/public/Chronosphere/images/') && url.endsWith('.svg')) {
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml; charset=utf-8',
        body: FIXTURE_SVG,
      });
    }
    return route.continue();
  });

  // Replace Math.random with a deterministic LCG PRNG before page scripts execute
  await page.addInitScript(() => {
    let seed = 42;
    Math.random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#timelineContainer .card');

  // 1. Verify initial closed state of #aboutModal and anchors (#aboutLink, #aboutModal, #aboutClose, #aboutTitle)
  assert.equal(await page.locator('#aboutModal').getAttribute('aria-hidden'), 'true', `[Run ${runIndex}] Expected #aboutModal initially hidden`);
  assert.equal((await page.locator('#aboutTitle').textContent()).trim(), 'About ChronoSphere');

  // 2. Open #aboutModal via #aboutLink and verify visible computed layout & ARIA state
  await page.locator('#aboutLink').click();
  assert.equal(await page.locator('#aboutModal').getAttribute('aria-hidden'), 'false', `[Run ${runIndex}] Expected #aboutModal open after clicking #aboutLink`);
  assert.equal(await page.locator('body').evaluate((el) => el.classList.contains('modal-open')), true);

  const modalBox = await page.locator('#aboutModal .modal-card').boundingBox();
  assert.ok(modalBox && modalBox.width > 0 && modalBox.height > 0, `[Run ${runIndex}] Expected #aboutModal .modal-card to have positive dimensions`);

  if (runIndex === 1) {
    await page.screenshot({ path: 'work/R60-T035/verified-about-modal.png', fullPage: false });
  }

  // 3. Close #aboutModal via #aboutClose and verify state restoration
  await page.locator('#aboutClose').click();
  assert.equal(await page.locator('#aboutModal').getAttribute('aria-hidden'), 'true', `[Run ${runIndex}] Expected #aboutModal closed after clicking #aboutClose`);
  assert.equal(await page.locator('body').evaluate((el) => el.classList.contains('modal-open')), false);

  // 4. Capture deterministic timeline DOM snapshot to compare across two fresh contexts
  const snapshot = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#timelineContainer .card')).map((card) => ({
      year: card.querySelector('.year')?.textContent.trim(),
      title: card.querySelector('.title')?.textContent.trim(),
      badge: card.querySelector('.badge')?.textContent.trim(),
      importance: card.querySelector('.importance')?.textContent.trim(),
      side: card.classList.contains('side-left') ? 'left' : 'right',
    }));
    return {
      title: document.title,
      cardCount: cards.length,
      cards,
      aboutTitle: document.getElementById('aboutTitle')?.textContent.trim(),
      aboutHidden: document.getElementById('aboutModal')?.getAttribute('aria-hidden'),
    };
  });

  assert.equal(snapshot.cardCount, 3, `[Run ${runIndex}] Expected 3 deterministic fixture cards`);
  assert.equal(pageErrors.length, 0, `[Run ${runIndex}] Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.equal(consoleErrors.length, 0, `[Run ${runIndex}] Unexpected console errors: ${consoleErrors.join('; ')}`);

  if (runIndex === 2) {
    await page.screenshot({ path: 'work/R60-T035/verified-timeline-fixture.png', fullPage: true });
  }

  await context.close();
  return snapshot;
}

const { server, baseUrl } = await startStaticServer();
let browser;

try {
  browser = await chromium.launch({ headless: true });

  const snapshot1 = await runDeterministicContext(browser, baseUrl, 1);
  const snapshot2 = await runDeterministicContext(browser, baseUrl, 2);

  assert.deepEqual(snapshot1, snapshot2, 'Expected two fresh browser contexts to produce identical deterministic DOM snapshots');
  console.log('PASS: R60-T035 deterministic fixtures, two-context DOM parity, and #aboutModal checks passed.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}
