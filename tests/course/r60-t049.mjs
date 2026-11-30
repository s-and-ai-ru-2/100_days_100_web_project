import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(process.cwd());
const PAGE_PATH = '/public/cosmic-quiz-quest/';
const MIME_TYPES = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon'
};

const server = createServer(async (req, res) => {
    try {
        const pathname = decodeURIComponent(
            new URL(req.url, 'http://localhost').pathname
        );
        const requestedPath = pathname.endsWith('/')
            ? `${pathname}index.html`
            : pathname;
        const filePath = resolve(ROOT, `.${requestedPath}`);

        if (!filePath.startsWith(ROOT + sep) && filePath !== ROOT) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }

        const content = await readFile(filePath);
        res.writeHead(200, {
            'Content-Type': MIME_TYPES[extname(filePath)] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        res.end(content);
    } catch {
        res.writeHead(404);
        res.end('Not found');
    }
});

let browser;

function check(condition, message) {
    assert.ok(condition, message);
}

async function focusAndCheck(page, selector, label) {
    let found = false;
    for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        found = await page.evaluate(
            target => document.activeElement?.matches(target) ?? false,
            selector
        );
        if (found) break;
    }

    check(found, `${label} must be reachable using Tab`);
    const focusStyle = await page.evaluate(() => {
        const style = getComputedStyle(document.activeElement);
        return {
            outlineWidth: style.outlineWidth,
            outlineStyle: style.outlineStyle
        };
    });
    assert.equal(focusStyle.outlineWidth, '3px', `${label} must have a 3px visible focus outline`);
    assert.equal(focusStyle.outlineStyle, 'solid', `${label} must have a solid focus outline`);
}

async function runViewport(name, width, height) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.addInitScript(() => {
        window.__rafScheduleCount = 0;
        const originalRAF = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => {
            window.__rafScheduleCount++;
            return originalRAF(callback);
        };
    });

    try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(
            `http://127.0.0.1:${server.address().port}${PAGE_PATH}`,
            { waitUntil: 'domcontentloaded' }
        );
        await page.waitForSelector('#setup-screen.active');
        await page.waitForTimeout(200);

        const initial = await page.evaluate(() => ({
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            rafSchedules: window.__rafScheduleCount,
            canvasWidth: document.querySelector('#starfield').width,
            canvasHeight: document.querySelector('#starfield').height,
            bestScore: document.querySelector('#best-score-display').textContent.trim()
        }));

        assert.equal(initial.reducedMotion, true, 'Reduced-motion preference must be active');
        assert.equal(initial.rafSchedules, 0, 'Starfield must not schedule animation frames with reduced motion');
        assert.equal(initial.canvasWidth, width, 'Starfield canvas must match viewport width');
        assert.equal(initial.canvasHeight, height, 'Starfield canvas must match viewport height');
        assert.match(initial.bestScore, /^\d+\s*\/\s*5$/, 'Best score must use the expected score format');
        check(await page.locator('#setup-screen').isVisible(), 'Setup screen must remain visible');

        const reducedStyles = await page.locator('#start-quest-btn').evaluate(element => {
            const style = getComputedStyle(element);
            return {
                animationName: style.animationName,
                transitionDurations: style.transitionDuration.split(',').map(value => parseFloat(value.trim()))
            };
        });
        assert.equal(reducedStyles.animationName, 'none', 'CSS animation must be disabled for reduced motion');
        check(reducedStyles.transitionDurations.every(value => value === 0), 'CSS transitions must be disabled for reduced motion');

        await page.screenshot({ path: `work/R60-T049/evidence/${name.toLowerCase()}-reduced-motion.png`, fullPage: true });

        await focusAndCheck(page, '#sound-toggle-btn', 'Sound toggle');
        await focusAndCheck(page, '.category-card', 'Category card');
        await focusAndCheck(page, '.diff-btn', 'Difficulty button');
        await focusAndCheck(page, '#start-quest-btn', 'Start Quest button');
        await page.screenshot({ path: `work/R60-T049/evidence/${name.toLowerCase()}-keyboard-focus.png`, fullPage: true });


        const category = page.locator('.category-card').nth(1);
        await category.click();
        check(await category.evaluate(element => element.classList.contains('active')), 'Selected category must receive active class');

        const difficulty = page.locator('.diff-btn').nth(1);
        await difficulty.click();
        check(await difficulty.evaluate(element => element.classList.contains('active')), 'Selected difficulty must receive active class');

        await page.locator('#sound-toggle-btn').click();
        const mutedSound = await page.evaluate(() => ({
            preference: localStorage.getItem('sound_enabled'),
            icon: document.querySelector('#sound-toggle-btn i').className
        }));
        assert.equal(mutedSound.preference, 'false', 'Muted preference must be saved');
        check(mutedSound.icon.includes('fa-volume-xmark'), 'Muted sound icon must be displayed');

        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.waitForTimeout(250);
        const normalMotion = await page.evaluate(() => ({
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            rafSchedules: window.__rafScheduleCount,
            animationName: getComputedStyle(document.querySelector('#start-quest-btn')).animationName
        }));
        assert.equal(normalMotion.reducedMotion, false);
        check(normalMotion.rafSchedules > 0, 'Starfield animation must start without reduced motion');
        check(normalMotion.animationName !== 'none', 'CSS animations must be available without reduced motion');

        const schedulesBeforeStop = normalMotion.rafSchedules;
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(250);
        const schedulesAfterStop = await page.evaluate(() => window.__rafScheduleCount);
        check(schedulesAfterStop <= schedulesBeforeStop + 1, 'Starfield must stop scheduling animation frames when reduced motion is enabled');

        check(pageErrors.length === 0, `Browser errors detected: ${pageErrors.join('; ')}`);
        console.log(`PASS: ${name} (${width}x${height}) - reduced motion, animation switching, keyboard focus and controls`);
    } finally {
        await context.close();
    }
}

async function main() {
    await new Promise((resolveListen, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolveListen);
    });

    try {
        browser = await chromium.launch({ headless: true });
        await runViewport('Desktop', 1280, 900);
        await runViewport('Mobile', 390, 844);
        console.log('\nR60-T049: ALL CHECKS PASSED');
    } finally {
        if (browser) await browser.close();
        await new Promise(resolveClose => server.close(resolveClose));
    }
}

main().catch(error => {
    console.error('\nR60-T049: TEST FAILED');
    console.error(error);
    process.exitCode = 1;
});
