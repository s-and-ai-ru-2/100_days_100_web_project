import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE_URL = 'http://localhost:3000/public/Time-Capsule/';
const EVIDENCE_DIR = 'work/R60-T046';

let server;
let browser;
let serverExit = null;
const results = [];
const failures = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer(timeout = 15000) {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    if (serverExit) {
      throw new Error(`Server exited before becoming ready: ${serverExit}`);
    }

    try {
      const response = await fetch(BASE_URL);

      if (response.ok) {
        results.push('PASS: Local server became ready');
        return;
      }
    } catch {
      // Server is not ready yet. Retry.
    }

    await sleep(300);
  }

  throw new Error('Server did not become ready within 15 seconds');
}

function checkPageErrors(page, errors) {
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
}

async function runSupportedTest() {
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    const pageErrors = [];
    checkPageErrors(page, pageErrors);

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    const form = page.locator('#capsuleForm');
    await form.waitFor({ state: 'visible' });
    assert.equal(await form.isVisible(), true);

    // Verify the rendered form's computed layout.
    const layout = await form.evaluate((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();

      return {
        display: style.display,
        visibility: style.visibility,
        width: rect.width,
        height: rect.height
      };
    });

    assert.notEqual(layout.display, 'none');
    assert.equal(layout.visibility, 'visible');
    assert.ok(layout.width > 0);
    assert.ok(layout.height > 0);

    // Verify the input event updates the duration preview.
    await page.locator('#message').fill('Hello Future Me');
    await page.locator('#hrs').fill('0');
    await page.locator('#mins').fill('0');
    await page.locator('#secs').fill('5');

    await assert.doesNotReject(async () => {
      await page.waitForFunction(() =>
        document.querySelector('#preview').textContent.includes('5 seconds')
      );
    });

    // Submit the form and verify the resulting UI.
    await page.locator('button[type="submit"]').click();
    await page.locator('#capsuleReveal').waitFor({ state: 'visible' });

    const capsules = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('capsules'))
    );

    assert.equal(capsules.length, 1);
    assert.equal(capsules[0].message, 'Hello Future Me');
    assert.equal(await page.locator('#message').inputValue(), '');

    results.push('PASS: Supported storage path creates and saves a capsule');
    results.push('PASS: Duration input event updates the preview');
    results.push('PASS: Form has visible, non-zero computed layout');

    // Wait for the capsule to reveal.
    await page.locator('#messageReveal').waitFor({
      state: 'visible',
      timeout: 10000
    });

    assert.ok(
      (await page.locator('#revealedMessage').innerText()).includes(
        'Hello Future Me'
      )
    );

    assert.deepEqual(pageErrors, []);

    results.push('PASS: Capsule reveals the saved message');
    results.push('PASS: No unexpected JavaScript page errors');
  } finally {
    await context.close();
  }
}

async function runUnsupportedTest() {
  const context = await browser.newContext();

  try {
    // Simulate a browser where localStorage is unavailable.
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage unavailable', 'SecurityError');
        }
      });
    });

    const page = await context.newPage();
    const pageErrors = [];
    checkPageErrors(page, pageErrors);

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    await page.locator('#message').fill('Testing unsupported storage');
    await page.locator('#secs').fill('10');
    await page.locator('button[type="submit"]').click();

    const error = page.locator('#err');

    await error.waitFor({ state: 'visible' });

    assert.equal(
      await error.innerText(),
      'Time Capsule storage is unavailable. Your message cannot be saved.'
    );

    assert.equal(await page.locator('#capsuleReveal').isVisible(), false);
    assert.deepEqual(pageErrors, []);

    results.push('PASS: Unsupported storage displays the fallback message');
    results.push('PASS: Capsule is not sealed when storage is unavailable');
    results.push('PASS: No unexpected JavaScript page errors');
  } finally {
    await context.close();
  }
}

async function saveEvidence() {
  await mkdir(EVIDENCE_DIR, { recursive: true });

  await writeFile(
    `${EVIDENCE_DIR}/inputs.txt`,
    [
      'Supported path: message=Hello Future Me; hours=0; minutes=0; seconds=5',
      'Unsupported path: message=Testing unsupported storage; seconds=10',
      'Unsupported condition: localStorage getter throws SecurityError'
    ].join('\n') + '\n'
  );

  await writeFile(
    `${EVIDENCE_DIR}/expected-results.txt`,
    [
      'Supported: capsule is saved and revealed.',
      'Supported: duration preview updates after input.',
      'Supported: form is visible and has non-zero layout dimensions.',
      'Unsupported: useful storage fallback message is displayed.',
      'Unsupported: capsule is not sealed.',
      'Both paths: no unexpected JavaScript page errors.'
    ].join('\n') + '\n'
  );

  await writeFile(
    `${EVIDENCE_DIR}/actual-results.txt`,
    [...results, ...failures].join('\n') + '\n'
  );

  await writeFile(
    `${EVIDENCE_DIR}/tool-versions.txt`,
    [
      `Node.js: ${process.version}`,
      `Playwright: ${process.env.npm_package_devDependencies_playwright || 'See package.json'}`,
      `Chromium: ${browser ? browser.version() : 'Browser did not launch'}`
    ].join('\n') + '\n'
  );
}

try {
  // Start the repository's declared local server.
  server = spawn('node_modules/.bin/serve', ['.', '-p', '3000'], {
    stdio: 'ignore'
  });

  server.on('exit', (code) => {
    serverExit = `exit code ${code}`;
  });

  await waitForServer();

  browser = await chromium.launch({ headless: true });

  await runSupportedTest();
  await runUnsupportedTest();

  console.log(results.join('\n'));
  console.log('PASS: All Time Capsule regression checks passed');
} catch (error) {
  failures.push(`FAIL: ${error.message}`);
  console.error('TEST FAILED:', error);
  process.exitCode = 1;
} finally {
  if (browser) {
    await browser.close();
  }

  if (server && server.exitCode === null) {
    server.kill('SIGTERM');
    await Promise.race([
      new Promise((resolve) => server.once('exit', resolve)),
      sleep(3000)
    ]);
  }

  try {
    await saveEvidence();
  } catch (error) {
    console.error('Could not save evidence:', error);
    process.exitCode = 1;
  }
}