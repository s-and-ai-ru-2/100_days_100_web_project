import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const pagePath = '/public/MS-Paint-Clone/';
const evidenceDir = path.join(root, 'work', 'R60-T047', 'evidence');
const resultsPath = path.join(root, 'work', 'R60-T047', 'results.json');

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
      // The server may still be starting.
    }

    await new Promise(resolve => setTimeout(resolve, 200));
  }

  throw new Error('Local server did not become ready within 10 seconds.');
}

async function readPixel(page, point) {
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('#paint-canvas');
    const rect = canvas.getBoundingClientRect();

    const pixelX = Math.max(
      0,
      Math.min(canvas.width - 1, Math.floor((x - rect.left) * canvas.width / rect.width))
    );
    const pixelY = Math.max(
      0,
      Math.min(canvas.height - 1, Math.floor((y - rect.top) * canvas.height / rect.height))
    );

    return Array.from(
      canvas.getContext('2d').getImageData(pixelX, pixelY, 1, 1).data
    );
  }, point);
}

async function main() {
  await fs.mkdir(evidenceDir, { recursive: true });

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const pageUrl = `${baseUrl}${pagePath}`;
  const serveCommand = path.join(root, 'node_modules', '.bin', 'serve');

  await fs.access(serveCommand);

  let serverProcess;
  let browser;
  let context;
  let page;
  const pageErrors = [];
  const checks = [];

  try {
    // Start the same local static server used by the project's dev script.
    serverProcess = spawn(serveCommand, ['.', '-p', String(port)], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let serverOutput = '';
    serverProcess.stdout.on('data', data => {
      serverOutput += data.toString();
    });
    serverProcess.stderr.on('data', data => {
      serverOutput += data.toString();
    });

    await waitForServer(pageUrl, serverProcess);

    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      viewport: { width: 1280, height: 900 }
    });
    page = await context.newPage();

    page.on('pageerror', error => pageErrors.push(error.message));

    const response = await page.goto(pageUrl, { waitUntil: 'networkidle' });
    assert.equal(response.status(), 200, 'Paint page should load successfully');
    checks.push('Page entry point loads with HTTP 200');

    assert.equal(await page.title(), 'Paint Clone');

    const toolGroup = page.locator('#tool-group');
    const canvas = page.locator('#paint-canvas');

    assert.equal(await toolGroup.isVisible(), true, '#tool-group should be visible');
    assert.equal(await canvas.isVisible(), true, 'Paint canvas should be visible');

    const box = await canvas.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0, 'Canvas should have a visible size');

    const layout = await page.evaluate(() => {
      const wrapper = document.querySelector('.app-wrapper');
      const toolbar = document.querySelector('.toolbar');
      const statusBar = document.querySelector('.status-bar');
      const canvasElement = document.querySelector('#paint-canvas');

      return {
        wrapperDisplay: getComputedStyle(wrapper).display,
        toolbarHeight: toolbar.getBoundingClientRect().height,
        statusBarHeight: statusBar.getBoundingClientRect().height,
        canvasWidth: canvasElement.getBoundingClientRect().width,
        canvasHeight: canvasElement.getBoundingClientRect().height
      };
    });

    assert.equal(layout.wrapperDisplay, 'flex', 'App wrapper should use flex layout');
    assert.ok(layout.toolbarHeight > 0, 'Toolbar should have a measurable height');
    assert.ok(layout.statusBarHeight > 0, 'Status bar should have a measurable height');
    assert.ok(layout.canvasWidth > 0 && layout.canvasHeight > 0, 'Canvas layout should be measurable');
    checks.push('Toolbar, status bar and canvas have measurable layout dimensions');

    const statusTool = page.locator('#status-tool');

    // Brush: draw a line and confirm that the canvas pixels change.
    await page.locator('#btn-brush').click();
    assert.equal(await statusTool.innerText(), 'Tool: Brush');
    assert.equal(
      await page.locator('#btn-brush').evaluate(el => el.classList.contains('active')),
      true
    );

    const backgroundPoint = { x: box.x + 260, y: box.y + 220 };
    const backgroundPixel = await readPixel(page, backgroundPoint);

    const start = { x: box.x + 80, y: box.y + 100 };
    const end = { x: box.x + 180, y: box.y + 100 };
    const brushSample = { x: box.x + 130, y: box.y + 100 };

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();

    const brushPixel = await readPixel(page, brushSample);
    assert.notDeepEqual(brushPixel, backgroundPixel, 'Brush should draw on the canvas');
    checks.push('Brush draws a visible stroke on the canvas');

    // Eraser: drag over the same stroke and confirm the background is restored.
    await page.locator('#btn-eraser').click();
    assert.equal(await statusTool.innerText(), 'Tool: Eraser');
    assert.equal(
      await page.locator('#btn-eraser').evaluate(el => el.classList.contains('active')),
      true
    );

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();

    const erasedPixel = await readPixel(page, brushSample);
    assert.deepEqual(erasedPixel, backgroundPixel, 'Eraser should restore the canvas background');
    checks.push('Eraser removes the brush stroke');

    // Fill: click a blank canvas region and compare its color with the brush color.
    await page.locator('#btn-fill').click();
    assert.equal(await statusTool.innerText(), 'Tool: Fill');
    assert.equal(
      await page.locator('#btn-fill').evaluate(el => el.classList.contains('active')),
      true
    );

    await page.mouse.click(backgroundPoint.x, backgroundPoint.y);

    const fillPixel = await readPixel(page, backgroundPoint);
    assert.deepEqual(fillPixel, brushPixel, 'Fill should apply the selected drawing color');

    checks.push('Fill changes the clicked connected canvas region to the drawing color');

    assert.deepEqual(pageErrors, [], 'Browser should not report uncaught page errors');
    checks.push('No uncaught browser page errors');

    await page.screenshot({
      path: path.join(evidenceDir, 'paint-after-interactions.png'),
      fullPage: true
    });
    await canvas.screenshot({
      path: path.join(evidenceDir, 'canvas-after-fill.png')
    });

    const playwrightPackage = JSON.parse(
      await fs.readFile(path.join(root, 'node_modules', 'playwright', 'package.json'), 'utf8')
    );

    const results = {
      task: 'R60-T047',
      page: pageUrl,
      date: new Date().toISOString(),
      versions: {
        node: process.version,
        playwright: playwrightPackage.version,
        chromium: browser.version()
      },
      testInputs: {
        viewport: { width: 1280, height: 900 },
        brush: {
          selector: '#btn-brush',
          startCanvasOffset: { x: 80, y: 100 },
          endCanvasOffset: { x: 180, y: 100 },
          moveSteps: 10,
          sampledCanvasOffset: { x: 130, y: 100 }
        },
        eraser: {
          selector: '#btn-eraser',
          startCanvasOffset: { x: 80, y: 100 },
          endCanvasOffset: { x: 180, y: 100 },
          moveSteps: 10
        },
        fill: {
          selector: '#btn-fill',
          clickCanvasOffset: { x: 260, y: 220 },
          expectedFillPixelRGBA: brushPixel
        },
        expectedBackgroundPixelRGBA: backgroundPixel
      },
      layout,
      checks: checks.map(description => ({
        description,
        expected: 'Pass',
        actual: 'Pass'
      })),
      pixelSamples: {
        background: backgroundPixel,
        brush: brushPixel,
        afterEraser: erasedPixel,
        afterFill: fillPixel
      },
      browserPageErrors: pageErrors,
      screenshots: [
        'evidence/paint-after-interactions.png',
        'evidence/canvas-after-fill.png'
      ]
    };

    await fs.writeFile(resultsPath, JSON.stringify(results, null, 2) + '\n');

    console.log('\nR60-T047 browser regression test: PASS');
    for (const check of checks) {
      console.log(`  PASS: ${check}`);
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
  console.error('\nR60-T047 browser regression test: FAIL');
  console.error(error);
  process.exitCode = 1;
});
