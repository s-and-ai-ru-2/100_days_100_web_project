import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const projectPath = '/public/glassmorphism_login_page/';
const payload = 'Fixture v1.0: <img src=x onerror=alert(1)>';
const evidenceDir = path.join(root, 'work', 'R60-T048', 'evidence');
const resultsPath = path.join(root, 'work', 'R60-T048', 'results.json');

async function getFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
  return port;
}

async function waitForServer(url, serverProcess) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (serverProcess.exitCode !== null) {
      throw new Error('Local server stopped before becoming ready.');
    }

    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server may still be starting.
    }

    await new Promise(resolve => setTimeout(resolve, 200));
  }

  throw new Error('Local server did not become ready within 10 seconds.');
}

async function main() {
  await fs.mkdir(evidenceDir, { recursive: true });

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const loginUrl = `${baseUrl}${projectPath}index.html`;
  const demoUrl = `${baseUrl}${projectPath}safe-text-demo.html`;
  const serveCommand = path.join(root, 'node_modules', '.bin', 'serve');

  await fs.access(serveCommand);

  let serverProcess;
  let browser;
  let context;
  const pageErrors = [];
  const checks = [];

  try {
    // Start the documented static server on a free port.
    serverProcess = spawn(serveCommand, ['.', '-p', String(port)], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    await waitForServer(demoUrl, serverProcess);

    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      viewport: { width: 1280, height: 900 }
    });

    // Record alert() calls without opening a blocking browser dialog.
    await context.addInitScript(() => {
      window.__fixtureAlertCalls = [];
      window.alert = (...args) => {
        window.__fixtureAlertCalls.push(args.map(String).join(' '));
      };
    });

    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));

    // 1. Test the original password field and visibility toggle.
    const loginResponse = await page.goto(loginUrl, { waitUntil: 'networkidle' });
    assert.equal(loginResponse.status(), 200);

    const password = page.locator('#password');
    const toggle = page.locator('#togglePassword');

    assert.equal(await password.isVisible(), true);
    assert.equal(await toggle.isVisible(), true);

    await password.fill(payload);
    assert.equal(await password.inputValue(), payload);
    assert.equal(await password.getAttribute('type'), 'password');

    await toggle.click();
    assert.equal(await password.getAttribute('type'), 'text');
    assert.equal(await password.inputValue(), payload);
    assert.equal(
      await toggle.evaluate(el => el.classList.contains('fa-eye-slash')),
      true
    );

    await toggle.click();
    assert.equal(await password.getAttribute('type'), 'password');
    assert.equal(await password.inputValue(), payload);
    assert.equal(
      await toggle.evaluate(el => el.classList.contains('fa-eye')),
      true
    );

    await page.waitForTimeout(250);
    const loginAlerts = await page.evaluate(() => window.__fixtureAlertCalls);
    assert.deepEqual(loginAlerts, []);

    checks.push({
      description: 'Password input preserves fixture and toggles password → text → password',
      expected: 'Exact value preserved; both visibility transitions work',
      actual: 'Exact value preserved; both visibility transitions work'
    });
    checks.push({
      description: 'Password input does not execute the fixture alert handler',
      expected: '0 alert calls',
      actual: `${loginAlerts.length} alert calls`
    });

    await page.screenshot({
      path: path.join(evidenceDir, 'login-password-toggle.png'),
      fullPage: true
    });

    // 2. Test the isolated safe-text companion example.
    const demoResponse = await page.goto(demoUrl, { waitUntil: 'networkidle' });
    assert.equal(demoResponse.status(), 200);

    const input = page.locator('#fixture-input');
    const output = page.locator('#fixture-output');

    assert.equal(await input.isVisible(), true);
    assert.equal(await output.isVisible(), true);

    await input.fill(payload);
    await page.locator('#render-text').click();
    await page.waitForTimeout(300);

    const renderedText = await output.evaluate(el => el.textContent);
    assert.equal(renderedText, payload);

    const outputDom = await output.evaluate(el => ({
      childElementCount: el.childElementCount,
      imageCount: el.querySelectorAll('img').length
    }));

    assert.equal(outputDom.childElementCount, 0);
    assert.equal(outputDom.imageCount, 0);

    const demoAlerts = await page.evaluate(() => window.__fixtureAlertCalls);
    assert.deepEqual(demoAlerts, []);

    checks.push({
      description: 'HTML-like fixture appears exactly as literal text',
      expected: payload,
      actual: renderedText
    });
    checks.push({
      description: 'Rendering creates no injected HTML element',
      expected: '0 child elements and 0 img elements',
      actual: `${outputDom.childElementCount} child elements and ${outputDom.imageCount} img elements`
    });
    checks.push({
      description: 'Fixture onerror handler does not execute alert()',
      expected: '0 alert calls',
      actual: `${demoAlerts.length} alert calls`
    });

    // 3. Verify computed layout and text wrapping.
    const layout = await page.evaluate(() => {
      const card = document.querySelector('.safe-text-card');
      const output = document.querySelector('#fixture-output');
      const input = document.querySelector('#fixture-input');

      const cardRect = card.getBoundingClientRect();
      const outputRect = output.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      const style = getComputedStyle(output);

      return {
        cardWidth: cardRect.width,
        cardHeight: cardRect.height,
        inputWidth: inputRect.width,
        outputWidth: outputRect.width,
        outputHeight: outputRect.height,
        whiteSpace: style.whiteSpace,
        overflowWrap: style.overflowWrap
      };
    });

    assert.ok(layout.cardWidth > 0 && layout.cardHeight > 0);
    assert.ok(layout.inputWidth > 0);
    assert.ok(layout.outputWidth > 0 && layout.outputHeight > 0);
    assert.equal(layout.whiteSpace, 'pre-wrap');
    assert.equal(layout.overflowWrap, 'anywhere');

    checks.push({
      description: 'Companion page has measurable layout and safe text wrapping',
      expected: 'Positive dimensions; pre-wrap; overflow-wrap anywhere',
      actual: JSON.stringify(layout)
    });

    await page.screenshot({
      path: path.join(evidenceDir, 'safe-text-demo.png'),
      fullPage: true
    });

    // 4. Reject unexpected uncaught browser page errors.
    assert.deepEqual(pageErrors, []);

    checks.push({
      description: 'No uncaught browser page errors',
      expected: '0 page errors',
      actual: `${pageErrors.length} page errors`
    });

    const playwrightPackage = JSON.parse(
      await fs.readFile(
        path.join(root, 'node_modules', 'playwright', 'package.json'),
        'utf8'
      )
    );

    const results = {
      task: 'R60-T048',
      baseline: {
        page: 'public/glassmorphism_login_page/index.html',
        observations: [
          'The original page has a password input and visibility toggle, but no user-text preview region.',
          'The password field accepts the HTML-like fixture as a value.',
          'Revealing and masking the password preserves its value.',
          'No alert was observed during manual baseline testing.'
        ]
      },
      changedBehavior: {
        page: 'public/glassmorphism_login_page/safe-text-demo.html',
        implementation: 'fixtureOutput.textContent = fixtureInput.value',
        observations: [
          'The fixture appears literally in the output.',
          'No injected element is created.',
          'The fixture onerror handler does not call alert().'
        ]
      },
      date: new Date().toISOString(),
      pageUrls: { login: loginUrl, companion: demoUrl },
      versions: {
        node: process.version,
        playwright: playwrightPackage.version,
        chromium: browser.version()
      },
      testInputs: {
        viewport: { width: 1280, height: 900 },
        fixture: payload,
        login: {
          input: '#password',
          toggle: '#togglePassword',
          expectedTypeTransitions: ['password', 'text', 'password']
        },
        companion: {
          input: '#fixture-input',
          submit: '#render-text',
          output: '#fixture-output',
          expectedChildElementCount: 0,
          expectedImageCount: 0,
          expectedAlertCalls: 0
        }
      },
      layout,
      checks,
      alertCalls: { login: loginAlerts, companion: demoAlerts },
      browserPageErrors: pageErrors,
      screenshots: [
        'evidence/login-password-toggle.png',
        'evidence/safe-text-demo.png'
      ]
    };

    await fs.writeFile(resultsPath, JSON.stringify(results, null, 2) + '\n');

    console.log('\nR60-T048 browser regression test: PASS');
    for (const check of checks) {
      console.log(`  PASS: ${check.description}`);
    }
    console.log(`\nEvidence saved in: ${path.relative(root, evidenceDir)}`);
    console.log(`Results saved in: ${path.relative(root, resultsPath)}`);
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();

    if (serverProcess && serverProcess.exitCode === null) {
      serverProcess.kill('SIGTERM');
      await Promise.race([
        new Promise(resolve => serverProcess.once('exit', resolve)),
        new Promise(resolve => setTimeout(resolve, 2000))
      ]);
    }
  }
}

main().catch(error => {
  console.error('\nR60-T048 browser regression test: FAIL');
  console.error(error);
  process.exitCode = 1;
});
