/** @file verify_terminal_styles.mjs — Offline gameplay checks across styles and screen sizes. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

// --- Start directly in gameplay without a character or server connection ---
const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 5188, hmr: false, open: false },
    plugins: [{
        name: 'offline-gameplay',
        enforce: 'pre',
        transform(code, id) {
            if (!id.endsWith('/GameContext/state.ts')) return;
            const fixture = code.replace("GameState>('account')", "GameState>('playing')");
            assert.notEqual(fixture, code, 'Update the gameplay fixture for the new state initializer');
            return fixture;
        }
    }]
});

// --- Check the actual hit areas, including overlays and clipping ---
async function verifyViewport(browser, origin, width, height, mobile) {
    const page = await browser.newPage({
        viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
        userAgent: mobile ? 'Android Mobile' : undefined, serviceWorkers: 'block'
    });
    await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/, () => {});
    await page.goto(origin, { timeout: 90000 });
    const tiles = mobile ? '.mobile-terminal-tile' : '.desktop-terminal-tile';
    await page.locator(tiles).first().waitFor();
    await page.locator('.movement-pad-cell').first().waitFor();
    let reference;
    for (const style of ['Retro', 'Regular', 'Obsidian', 'Immersion', 'Light']) {
        await page.evaluate(async style => {
            const { useSettingsStore } = await import('/src/stores/useSettingsStore.ts');
            useSettingsStore.setState({
                isRetroMode: style === 'Retro',
                isObsidianMode: style === 'Retro' || style === 'Obsidian',
                isImmersionMode: style === 'Immersion',
                theme: style === 'Light' ? 'light' : 'dark'
            });
        }, style);
        await page.waitForTimeout(400);
        const result = await page.evaluate(tiles => {
            const read = selector => Array.from(document.querySelectorAll(selector))
                .filter(element => element.offsetWidth)
                .map(element => {
                    const rect = element.getBoundingClientRect();
                    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
                    return { label: element.ariaLabel || element.innerText, reachable: element.contains(hit) };
                });
            return { tiles: read(tiles), movement: read('.movement-pad-cell'), chat: read('#mobile-chat-trigger') };
        }, tiles);
        const label = width + 'x' + height + ' ' + style;
        if (mobile) {
            const transitions = await page.locator('.app-container').evaluate(shell =>
                getComputedStyle(shell).transitionProperty.split(',').map(name => name.trim()));
            for (const name of ['all', '--terrain-glow-color', '--room-light-color']) {
                assert.ok(!transitions.includes(name), label + ' animates inherited colors on the entire client');
            }
            assert.equal(await page.locator('.mobile-log-map-slot .map-canvas').count(), 1, label + ' minimap');
            assert.equal(await page.locator('.map-canvas').count(), 1, label + ' duplicate map');
        }
        assert.ok(result.tiles.length > 0, label);
        assert.equal(result.movement.length, 9, label);
        assert.equal(result.chat.length, 1, label);
        for (const button of Object.values(result).flat()) assert.ok(button.reachable, label + ' ' + button.label);
        reference ??= result;
        assert.deepEqual(result, reference, label);
        console.log(label, 'passed');
    }
    await page.close();
}

// --- Run the same checks in desktop, portrait and landscape ---
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'chrome' });
    for (const size of [[1440, 900, false], [390, 844, true], [844, 390, true]]) {
        await verifyViewport(browser, server.resolvedUrls.local[0], ...size);
    }
} finally {
    await browser?.close();
    await server.close();
}
