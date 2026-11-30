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
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/public/stock-market-simulator/index.html` });
    });
  });
}

const { server, baseUrl } = await startStaticServer();
let browser;

try {
  browser = await chromium.launch({ headless: true });

  // Scenario A: Failed external font/icon asset + corrupt localStorage fixture -> readable fallback & clean recovery
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore the expected network abort log for our deliberately blocked external font/icon CDN fixture
        if (!text.includes('Failed to load resource: net::ERR_FAILED')) {
          consoleErrors.push(text);
        }
      }
    });

    // Abort external CDN font/icon stylesheets to simulate offline/failed asset delivery
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('http://127.0.0.1')) {
        return route.continue();
      }
      return route.abort('failed');
    });

    // Inject corrupt localStorage fixture before page load
    await page.addInitScript(() => {
      localStorage.setItem('stockSim', '{corrupt-json-fixture');
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#themeToggle');

    // Verify core anchors recover cleanly with valid initial financial values
    const balanceText = (await page.locator('#balance').textContent()).trim();
    const portfolioText = (await page.locator('#portfolioValue').textContent()).trim();
    const plText = (await page.locator('#pl').textContent()).trim();

    assert.equal(balanceText, '₹100000.00', `Expected #balance to recover to ₹100000.00, got ${balanceText}`);
    assert.equal(portfolioText, '₹0.00', `Expected #portfolioValue to be ₹0.00, got ${portfolioText}`);
    assert.equal(plText, '₹0.00', `Expected #pl to be ₹0.00, got ${plText}`);

    // Verify readable fallback on #themeToggle when external icon font is blocked
    const themeBtnText = (await page.locator('#themeToggle').textContent()).trim();
    const themeBtnAria = await page.locator('#themeToggle').getAttribute('aria-label');
    assert.ok(themeBtnText.length > 0 && themeBtnAria, 'Expected #themeToggle to provide readable text and aria-label fallback when icon CDN fails');

    const toggleBox = await page.locator('#themeToggle').boundingBox();
    assert.ok(toggleBox && toggleBox.width > 0 && toggleBox.height > 0, 'Expected #themeToggle to have positive layout dimensions');

    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('body').evaluate((el) => el.classList.contains('dark')), true, 'Expected #themeToggle to toggle dark mode');

    // Verify empty portfolio and history states display readable messages
    assert.equal((await page.locator('#portfolio').textContent()).trim(), 'No holdings yet');
    assert.equal((await page.locator('#history').textContent()).trim(), 'No transactions yet');

    // Scenario B: Exercise empty market quote fixture and verify recovery via #btnReloadMarket
    await page.evaluate(() => {
      prices = {};
      renderMarket();
    });
    await page.waitForSelector('#marketEmptyState');
    const emptyMsg = (await page.locator('#marketEmptyState').textContent()).trim();
    assert.ok(emptyMsg.includes('No live market quotes available right now.'), `Unexpected empty market message: ${emptyMsg}`);

    await page.locator('#btnReloadMarket').click();
    const rowCount = await page.locator('#market tr').count();
    assert.equal(rowCount, 8, `Expected 8 stock rows after clicking #btnReloadMarket, got ${rowCount}`);

    // Scenario C: Valid buy interaction updates #balance, #portfolioValue, and #pl without uncaught errors
    await page.evaluate(() => {
      window.prompt = () => '2';
      window.alert = () => {};
    });
    await page.locator('#market tr').first().locator('button.buy').click();

    const updatedBalance = parseFloat((await page.locator('#balance').textContent()).replace('₹', ''));
    const updatedPortfolio = parseFloat((await page.locator('#portfolioValue').textContent()).replace('₹', ''));
    assert.ok(updatedBalance < 100000, `Expected #balance to decrease after buying shares, got ${updatedBalance}`);
    assert.ok(updatedPortfolio > 0, `Expected #portfolioValue to increase after buying shares, got ${updatedPortfolio}`);

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);

    await page.screenshot({ path: 'work/R60-T033/verified-fallback-recovery.png', fullPage: true });
    await context.close();
  }

  console.log('PASS: R60-T033 empty/error state, failed asset fallback, and recovery checks passed.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}
