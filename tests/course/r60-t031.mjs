import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const ROOT = process.cwd();
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const BASE_URL = `http://127.0.0.1:${port}/public/Complaint_Management_System/index.html`;

let browser;
const pageErrors = [];
const consoleErrors = [];

try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  await context.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith(`http://127.0.0.1:${port}`)) return route.continue();
    if (reqUrl.includes('ui-avatars.com')) {
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#6366f1"/></svg>',
      });
    }
    return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  });

  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.app), null, { timeout: 5000 });

  // 1. No positive tabindex
  const positiveTabindexCount = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[tabindex]')).filter((el) => {
      const val = parseInt(el.getAttribute('tabindex') || '0', 10);
      return !Number.isNaN(val) && val > 0;
    }).length
  );
  assert.equal(positiveTabindexCount, 0, 'Expected zero elements with positive tabindex');

  // 2. #page-title landmark
  const pageTitleText = await page.locator('#page-title').textContent();
  assert.equal(pageTitleText?.trim(), 'Dashboard', 'Expected #page-title to render Dashboard');

  // 3. #profile-avatar inside #user-profile
  const avatarBox = await page.locator('#profile-avatar').boundingBox();
  assert.ok(avatarBox && avatarBox.width > 0 && avatarBox.height > 0, 'Expected #profile-avatar to render');
  const avatarParentId = await page.locator('#profile-avatar').evaluate((el) => el.parentElement?.id);
  assert.equal(avatarParentId, 'user-profile', 'Expected #profile-avatar inside #user-profile');

  // 4. Tab traversal & :focus-visible
  const visitedIds = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      const cs = window.getComputedStyle(el);
      return {
        id: el.id || null,
        matchesFocusVisible: el.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
      };
    });
    if (info?.id) visitedIds.push(info);
  }

  const themeFocus = visitedIds.find((x) => x.id === 'theme-toggle');
  const profileFocus = visitedIds.find((x) => x.id === 'user-profile');

  assert.ok(themeFocus, 'Expected Tab traversal to reach #theme-toggle');
  assert.equal(themeFocus.matchesFocusVisible, true, 'Expected #theme-toggle to match :focus-visible');
  assert.notEqual(themeFocus.outlineStyle, 'none', 'Expected visible focus outline on #theme-toggle');

  assert.ok(profileFocus, 'Expected Tab traversal to reach #user-profile');
  assert.equal(profileFocus.matchesFocusVisible, true, 'Expected #user-profile to match :focus-visible');
  assert.notEqual(profileFocus.outlineStyle, 'none', 'Expected visible focus outline on #user-profile');

  // 5. Keyboard activation of #theme-toggle
  await page.locator('#theme-toggle').focus();
  assert.equal(await page.locator('body').getAttribute('data-theme'), 'light');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('body').getAttribute('data-theme'), 'dark');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('body').getAttribute('data-theme'), null);

  // 6. Keyboard activation of #user-profile and Escape dismissal
  await page.locator('#user-profile').focus();
  assert.equal(await page.locator('#profile-modal').evaluate((el) => el.classList.contains('hidden')), true);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#profile-modal').evaluate((el) => !el.classList.contains('hidden')), true);
  const modalBox = await page.locator('#profile-modal .modal-content').boundingBox();
  assert.ok(modalBox && modalBox.width > 0 && modalBox.height > 0, 'Expected open #profile-modal dimensions');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#profile-modal').evaluate((el) => el.classList.contains('hidden')), true);

  // 7. Zero page/console errors
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);

  await page.screenshot({ path: 'work/R60-T031/verified-ui.png', fullPage: true });
  await context.close();
  console.log('PASS: R60-T031 keyboard traversal, focus visibility, and activation checks passed.');
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}
