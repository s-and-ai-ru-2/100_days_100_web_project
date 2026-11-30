import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(process.cwd());
const PROJECT_URL = '/public/Discord%20project/index.html';
const EXPECTED_NORMAL = 'rgb(255, 255, 255)';
const EXPECTED_HOVER = 'rgb(96, 165, 250)';
const HOVER_RULE = /\.hover\\:bg-blue-400:hover\s*\{\s*--tw-bg-opacity:\s*1;\s*background-color:\s*rgb\(96 165 250 \/ var\(--tw-bg-opacity\)\);\s*\}/;
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.ttf': 'font/ttf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
};

let browser;
let server;

function logPass(message) {
    console.log(`PASS: ${message}`);
}

async function getBackground(button) {
    return button.evaluate(element => getComputedStyle(element).backgroundColor);
}

async function openPage(browserInstance, url, pageErrors) {
    const context = await browserInstance.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    // The page uses Font Awesome only for footer icons; the regression under test is local CSS.
    await page.route('https://kit.fontawesome.com/**', route => route.abort());
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const button = page.getByRole('button', { name: 'Download for Windows', exact: true }).first();
    await button.waitFor({ state: 'visible' });
    return { context, page, button };
}

async function main() {
    const cssPath = resolve(ROOT, 'public/Discord project/output.css');
    const htmlPath = resolve(ROOT, 'public/Discord project/index.html');
    const originalCss = await readFile(cssPath, 'utf8');
    const originalHtml = await readFile(htmlPath, 'utf8');

    assert.match(originalCss, HOVER_RULE, 'Original compiled CSS must contain the expected blue hover rule');
    assert.ok(originalHtml.includes('href="output.css"'), 'Discord HTML must link its compiled output.css');
    assert.ok(originalHtml.includes('hover:bg-blue-400'), 'Hero download button must declare the blue hover utility');

    // Prepare an in-memory fixture that changes only the target hover declaration.
    const brokenCss = originalCss.replace(HOVER_RULE, match =>
        match.replace('rgb(96 165 250', 'rgb(255 255 255')
    );
    assert.notEqual(brokenCss, originalCss, 'Temporary mutation must change the hover CSS rule');

    server = createServer(async (req, res) => {
        try {
            const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);

            if (pathname === '/__fixtures__/discord-hover-broken.html') {
                const fixtureHtml = originalHtml
                    .replace('<head>', '<head>\n  <base href="/public/Discord%20project/">')
                    .replace('href="output.css"', 'href="/__fixtures__/output-broken.css"');
                res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
                res.end(fixtureHtml);
                return;
            }

            if (pathname === '/__fixtures__/output-broken.css') {
                res.writeHead(200, { 'Content-Type': MIME['.css'], 'Cache-Control': 'no-store' });
                res.end(brokenCss);
                return;
            }

            const filePath = resolve(ROOT, `.${pathname}`);
            if (!filePath.startsWith(ROOT + sep)) {
                res.writeHead(403);
                res.end('Forbidden');
                return;
            }

            const content = await readFile(filePath);
            res.writeHead(200, {
                'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
                'Cache-Control': 'no-store'
            });
            res.end(content);
        } catch {
            res.writeHead(404);
            res.end('Not found');
        }
    });

    let originalContext;
    let fixtureContext;
    const pageErrors = [];

    try {
        await new Promise((resolveListen, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolveListen);
        });

        browser = await chromium.launch({ headless: true });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        // Scenario 1: the real Discord page must show white normally and blue on hover.
        const original = await openPage(browser, `${baseUrl}${PROJECT_URL}`, pageErrors);
        originalContext = original.context;
        const normalColor = await getBackground(original.button);
        assert.equal(normalColor, EXPECTED_NORMAL, 'Hero Download for Windows button should be white before hover');
        await original.button.hover();
        await original.page.waitForFunction(() => {
            const button = [...document.querySelectorAll("button")]
                .find(element => element.textContent.trim() === "Download for Windows");
            return button && getComputedStyle(button).backgroundColor === "rgb(96, 165, 250)";
        }, null, { timeout: 2000 });
        const hoverColor = await getBackground(original.button);
        assert.equal(hoverColor, EXPECTED_HOVER, 'Hero Download for Windows button should turn light blue on hover');
        await original.page.screenshot({ path: resolve(ROOT, 'work/R60-T050/evidence/discord-hover-active.png'), fullPage: true });
        logPass(`Original Discord page: button changes from white to light blue on hover (${normalColor} -> ${hoverColor})`);

        // Scenario 2: the temporary fixture replaces the hover color with white.
        // The same expected-color assertion must fail, and we catch only that intended failure.
        const fixture = await openPage(browser, `${baseUrl}/__fixtures__/discord-hover-broken.html`, pageErrors);
        fixtureContext = fixture.context;
        const fixtureNormalColor = await getBackground(fixture.button);
        assert.equal(fixtureNormalColor, EXPECTED_NORMAL, 'Mutated fixture should retain the original white normal state');
        await fixture.button.hover();
        const fixtureHoverColor = await getBackground(fixture.button);

        let intendedAssertionFailed = false;
        try {
            assert.equal(fixtureHoverColor, EXPECTED_HOVER, 'Hero Download for Windows button should turn light blue on hover');
        } catch (error) {
            if (!(error instanceof assert.AssertionError)) throw error;
            intendedAssertionFailed = true;
        }

        assert.ok(intendedAssertionFailed, 'Regression assertion must reject the deliberately broken hover fixture');
        assert.equal(fixtureHoverColor, EXPECTED_NORMAL, 'Mutation should leave the button white while hovered');
        await fixture.page.screenshot({ path: resolve(ROOT, 'work/R60-T050/evidence/discord-hover-mutated.png'), fullPage: true });
        logPass(`Mutation detected: broken fixture remained white on hover (${fixtureHoverColor}) and failed the blue-hover assertion`);

        assert.equal(pageErrors.length, 0, `Unexpected browser page errors: ${pageErrors.join('; ')}`);
        logPass('No unexpected browser page errors');
        console.log('\nR60-T050: ALL CHECKS PASSED (original passes; deliberate mutation detected)');
    } finally {
        if (fixtureContext) await fixtureContext.close();
        if (originalContext) await originalContext.close();
        if (browser) await browser.close();
        if (server?.listening) {
            await new Promise(resolveClose => server.close(resolveClose));
        }
    }
}

main().catch(error => {
    console.error('\nR60-T050: TEST FAILED');
    console.error(error);
    process.exitCode = 1;
});
