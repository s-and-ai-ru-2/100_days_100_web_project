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
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/public/word-to-pdf/index.html` });
    });
  });
}

const { server, baseUrl } = await startStaticServer();
let browser;

try {
  browser = await chromium.launch({ headless: true });

  for (const vp of [
    { name: 'mobile', width: 360, height: 800 },
    { name: 'desktop', width: 1280, height: 800 },
  ]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Stub native window.print so print-to-PDF can never block headless execution
    await page.addInitScript(() => {
      window.__printCalled = false;
      window.print = () => {
        window.__printCalled = true;
      };
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#themeToggle');

    // 1. Verify no unintended page-level horizontal overflow
    const overflow = await page.evaluate(() => ({
      docScrollWidth: document.documentElement.scrollWidth,
      docClientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    }));
    assert.ok(
      overflow.docScrollWidth <= overflow.docClientWidth && overflow.bodyScrollWidth <= overflow.docClientWidth,
      `[${vp.name}] Unintended horizontal overflow detected: ${JSON.stringify(overflow)}`
    );

    // 2. Verify all required anchors exist, are non-clipped within viewport width, and have valid geometry
    const anchors = ['#themeToggle', '#dropzone', '#btnBrowse'];
    for (const selector of anchors) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, `[${vp.name}] Missing or zero-size anchor: ${selector}`);
      assert.ok(
        box.x >= 0 && box.x + box.width <= vp.width + 0.5,
        `[${vp.name}] Clipped control ${selector}: x=${box.x}, width=${box.width}, viewport=${vp.width}`
      );
    }

    // Verify #fileInput is attached and accepts .docx
    const acceptAttr = await page.locator('#fileInput').getAttribute('accept');
    assert.equal(acceptAttr, '.docx', `[${vp.name}] Expected #fileInput accept=".docx"`);

    // 3. Verify content order: header -> left workspace -> right preview workspace -> footer
    const order = await page.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      return {
        header: rect('.app-header'),
        left: rect('.workspace-left'),
        right: rect('.workspace-right'),
        footer: rect('.app-footer'),
      };
    });
    assert.ok(order.header.top < order.left.top, `[${vp.name}] Header must precede workspace-left`);
    if (vp.width === 360) {
      assert.ok(order.left.bottom <= order.right.top + 1, `[${vp.name}] Left controls must stack above preview at 360px`);
    } else {
      assert.ok(order.left.right <= order.right.left + 1, `[${vp.name}] Left controls must sit beside preview at 1280px`);
    }
    assert.ok(order.right.bottom <= order.footer.top + 1, `[${vp.name}] Footer must appear below workspace`);

    // 4. Verify intentional scrollable region (#previewBody) is labelled
    const previewAria = await page.locator('#previewBody').getAttribute('aria-label');
    assert.ok(previewAria && previewAria.length > 0, `[${vp.name}] Intentional scroll region #previewBody must have aria-label`);

    // 5. Verify #themeToggle interaction updates data-theme cleanly without overflow
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    await page.locator('#themeToggle').click();
    const toggledTheme = await page.locator('html').getAttribute('data-theme');
    assert.notEqual(initialTheme, toggledTheme, `[${vp.name}] #themeToggle did not switch data-theme`);

    // 6. Verify #btnBrowse triggers file chooser cleanly (stubbed via Playwright filechooser event)
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('#btnBrowse').click(),
    ]);
    assert.ok(chooser, `[${vp.name}] Expected #btnBrowse click to trigger file chooser`);

    // 7. Reject unexpected page/console errors
    assert.equal(pageErrors.length, 0, `[${vp.name}] Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `[${vp.name}] Unexpected console errors: ${consoleErrors.join('; ')}`);

    await page.screenshot({ path: `work/R60-T032/verified-${vp.width}x${vp.height}.png`, fullPage: true });
    await context.close();
  }

  console.log('PASS: R60-T032 responsive layout, overflow, content order, and control checks passed at 360x800 and 1280x800.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}
