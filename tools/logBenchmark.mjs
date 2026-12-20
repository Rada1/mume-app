/** @file Browser microbenchmarks for visible log scheduling and object numbering. */
import { chromium } from '@playwright/test';
import { build } from 'vite';

// --- Bundle only the production helpers, without the game or a server ---
const bundle = await build({
    configFile: false, logLevel: 'error',
    build: {
        write: false,
        lib: { entry: 'log-bench', name: 'logBench', formats: ['iife'] },
    },
    plugins: [{
        name: 'log-bench',
        resolveId(id) { if (id.endsWith('log-bench')) return '\0log-bench'; },
        load(id) {
            if (id === '\0log-bench') return `
                export { LogFlushScheduler } from '/src/hooks/logFlushScheduler.ts';
                export { numberLogObjects } from '/src/utils/logObjectOrdinals.ts';
            `;
        },
    }],
});
const browser = await chromium.launch({ channel: process.argv[2] || 'chrome' });
try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle[0].output[0].code });
    const results = await page.evaluate(async () => {
        const { LogFlushScheduler, numberLogObjects } = window.logBench;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        function stats(values) {
            values.sort((a, b) => a - b);
            const quantile = q => values[Math.ceil(q * values.length) - 1].toFixed(3);
            return { samples: values.length, medianMs: quantile(.5), p90Ms: quantile(.9), p95Ms: quantile(.95) };
        }

        // --- Paired isolated arrivals at varying offsets within a frame ---
        const frame = [], adaptive = [], intervals = [];
        let active = false, previous;
        function animate(time) {
            if (!active) return;
            if (previous !== undefined) intervals.push(time - previous);
            previous = time;
            requestAnimationFrame(animate);
        }
        let start;
        const scheduler = new LogFlushScheduler(() => adaptive.push(performance.now() - start));
        for (let i = 0; i < 160; i++) {
            if (i === 80) {
                active = true;
                requestAnimationFrame(animate);
            }
            await wait(60 + (i * 7) % 19);
            start = performance.now();
            scheduler.schedule();
            await new Promise(resolve => requestAnimationFrame(() => {
                frame.push(performance.now() - start);
                resolve();
            }));
        }
        active = false;
        if (adaptive.length !== frame.length) throw Error('Missing isolated flush');

        // --- Short chunks during a continuous burst ---
        let pending = 0, delivered = 0, flushes = 0;
        const burst = new LogFlushScheduler(() => {
            delivered += pending;
            pending = 0;
            flushes++;
        });
        for (let i = 0; i < 100; i++) {
            pending += 10;
            burst.schedule();
            await wait(4);
        }
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (delivered !== 1000) throw Error('Missing burst output');

        // --- Repeated room listings with a rolling history ---
        const rows = Array.from({ length: 1000 }, (_, i) => ({
            id: String(i), type: i % 5 === 0 ? 'prompt' : 'system',
            tokens: [{ type: 'entity', content: 'a sword', metadata: {
                category: 'cat-room-object', kind: 'object', context: 'sword',
            } }],
        }));
        const windows = Array.from({ length: 500 }, (_, i) => rows.slice(i, i + 500));
        const timings = [];
        for (let i = 0; i < 60; i++) {
            const before = performance.now();
            for (const messages of windows) numberLogObjects(messages);
            if (i >= 10) timings.push((performance.now() - before) / windows.length);
        }
        return {
            idleFrame: stats(frame.slice(0, 80)), idleAdaptive: stats(adaptive.slice(0, 80)),
            activeFrame: stats(frame.slice(80)), activeAdaptive: stats(adaptive.slice(80)),
            frameInterval: stats(intervals), numbering: stats(timings), delivered, flushes,
        };
    });
    const { delivered, flushes, ...timings } = results;
    console.table(timings);
    console.log(`Burst delivered ${delivered} synthetic lines in ${flushes} flushes.`);
} finally {
    await browser.close();
}
