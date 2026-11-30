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
  '.ico': 'image/x-icon',
};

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
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/public/snakeladder/index.html` });
    });
  });
}

const { server, baseUrl } = await startStaticServer();
let browser;

try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // Stub Web Audio API and instrument active timers so we can verify zero leaked timers
  await page.addInitScript(() => {
    window.AudioContext = class {
      createOscillator() {
        return {
          connect() {},
          start() {},
          stop() {},
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 },
          type: 'sine',
        };
      }
      createGain() {
        return {
          connect() {},
          gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        };
      }
      get currentTime() {
        return 0;
      }
      get destination() {
        return {};
      }
    };
    window.webkitAudioContext = window.AudioContext;

    window.__activeTimeouts = new Set();
    const origSetTimeout = window.setTimeout.bind(window);
    const origClearTimeout = window.clearTimeout.bind(window);
    window.setTimeout = (fn, delay, ...args) => {
      const id = origSetTimeout((...cbArgs) => {
        window.__activeTimeouts.delete(id);
        fn(...cbArgs);
      }, delay, ...args);
      window.__activeTimeouts.add(id);
      return id;
    };
    window.clearTimeout = (id) => {
      window.__activeTimeouts.delete(id);
      return origClearTimeout(id);
    };
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#setup-screen');

  // 1. Verify initial setup anchors (#setup-screen, #p1-name, #p2-name, #confetti-container)
  assert.equal(await page.locator('#setup-screen').evaluate((el) => el.classList.contains('active')), true);
  assert.equal(await page.locator('#confetti-container').count(), 1);
  assert.equal(await page.locator('#confetti-container .confetti-piece').count(), 0);

  // 2. Double-trigger startGame() rapidly and verify single initialization & no duplicated DOM nodes
  await page.fill('#p1-name', 'Praakriti');
  await page.fill('#p2-name', 'Maanya');
  await page.evaluate(() => {
    startGame();
    startGame();
  });

  await page.waitForTimeout(250);

  assert.equal(await page.locator('#setup-screen').evaluate((el) => el.classList.contains('active')), false);
  assert.equal(await page.locator('#game-screen').evaluate((el) => el.classList.contains('active')), true);
  assert.equal(await page.locator('#history-log .log-entry').count(), 1, 'Expected exactly 1 start log entry after double startGame()');
  assert.equal(await page.locator('#board-grid .token').count(), 2, 'Expected exactly 2 player tokens on the board');
  assert.equal(await page.evaluate(() => window.__activeTimeouts.size), 0, 'Expected zero leftover timers after start initialization');

  // 3. Double-trigger launchConfetti() and verify exactly 120 pieces (not 240)
  await page.evaluate(() => {
    launchConfetti();
    launchConfetti();
  });
  assert.equal(await page.locator('#confetti-container .confetti-piece').count(), 120, 'Expected exactly 120 confetti pieces after double launchConfetti()');

  // 4. Double-trigger restartGame() and verify confetti & timers are cleaned up and only 1 restart log/2 tokens exist
  await page.evaluate(() => {
    restartGame();
    restartGame();
  });
  assert.equal(await page.locator('#confetti-container .confetti-piece').count(), 0, 'Expected #confetti-container to be cleared on restartGame()');

  await page.waitForTimeout(250);
  assert.equal(await page.locator('#history-log .log-entry').count(), 1, 'Expected exactly 1 restart log entry after double restartGame()');
  assert.equal(await page.locator('#board-grid .token').count(), 2, 'Expected exactly 2 player tokens after restartGame()');
  assert.equal(await page.evaluate(() => window.__activeTimeouts.size), 0, 'Expected zero active timers after restartGame()');

  // 5. Test theme toggle twice to verify idempotent state restoration without duplicate listeners
  const initialLight = await page.locator('body').evaluate((el) => el.classList.contains('light-theme'));
  await page.locator('#themeToggle').click();
  const afterFirstClick = await page.locator('body').evaluate((el) => el.classList.contains('light-theme'));
  assert.notEqual(initialLight, afterFirstClick, 'Expected first #themeToggle click to toggle light-theme');
  await page.locator('#themeToggle').click();
  const afterSecondClick = await page.locator('body').evaluate((el) => el.classList.contains('light-theme'));
  assert.equal(initialLight, afterSecondClick, 'Expected second #themeToggle click to restore initial theme');

  // 6. Return via newGame() and verify full cleanup of screens, logs, tokens, confetti, and timers
  await page.evaluate(() => {
    launchConfetti();
    newGame();
  });
  assert.equal(await page.locator('#setup-screen').evaluate((el) => el.classList.contains('active')), true, 'Expected #setup-screen active after newGame()');
  assert.equal(await page.locator('#game-screen').evaluate((el) => el.classList.contains('active')), false, 'Expected #game-screen inactive after newGame()');
  assert.equal(await page.locator('#confetti-container .confetti-piece').count(), 0, 'Expected 0 confetti pieces after newGame()');
  assert.equal(await page.locator('#board-grid').innerHTML(), '', 'Expected empty #board-grid after newGame()');
  assert.equal(await page.locator('#p1-name').inputValue(), '', 'Expected #p1-name cleared after newGame()');
  assert.equal(await page.locator('#p2-name').inputValue(), '', 'Expected #p2-name cleared after newGame()');
  assert.equal(await page.evaluate(() => window.__activeTimeouts.size), 0, 'Expected zero active timers after newGame() cleanup');

  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);

  await page.screenshot({ path: 'work/R60-T034/verified-lifecycle.png', fullPage: true });
  await context.close();
  console.log('PASS: R60-T034 DOM lifecycle, timer cleanup, and duplicate-node prevention checks passed.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}
