/**
 * @file logJitterDetector.test.ts
 * @description Unit tests for passive log vertical stutter/oscillation detection.
 */

// --- Test Section ---
import { beforeEach, describe, expect, it } from 'vitest';
import { logJitterDetector, type LogJitterSample } from './logJitterDetector';

const makeSample = (overrides: Partial<LogJitterSample> & { t: number }): LogJitterSample => ({
    event: 'scroll',
    scrollTop: 500,
    scrollHeight: 1200,
    clientHeight: 700,
    rectTop: 40,
    rectWidth: 640,
    promptH: 24,
    footerH: 0,
    fontSize: '16px',
    locked: true,
    auto: false,
    readingHistory: false,
    ...overrides,
});

describe('logJitterDetector', () => {
    beforeEach(() => {
        logJitterDetector.clear();
    });

    it('ignores normal monotonic scrolling and log growth', () => {
        for (let i = 0; i < 12; i++) {
            logJitterDetector.recordSample(makeSample({
                t: i * 32,
                scrollTop: 500 + i * 24,
                scrollHeight: 1200 + i * 24,
            }));
        }
        expect(logJitterDetector.getEpisodes()).toHaveLength(0);
    });

    it('captures an episode when scrollTop oscillates rapidly up and down', () => {
        logJitterDetector.recordScrollCall('VirtualizerResize', 10);
        logJitterDetector.recordScrollCall('ContainerResize', 26);

        const offsets = [500, 504, 500, 504, 500, 504, 500];
        offsets.forEach((scrollTop, idx) => {
            logJitterDetector.recordSample(makeSample({
                t: idx * 16,
                scrollTop,
            }));
        });

        const episodes = logJitterDetector.getEpisodes();
        expect(episodes).toHaveLength(1);
        expect(episodes[0].reversals.scrollTop).toBeGreaterThanOrEqual(4);
        expect(episodes[0].scrollSources.VirtualizerResize).toBe(1);
        expect(episodes[0].scrollSources.ContainerResize).toBe(1);

        const { summary } = logJitterDetector.formatSummary();
        expect(summary).toContain('1 episode(s) captured');
        expect(summary).toContain('scrollTop:');
    });

    it('captures external layout oscillation via rectTop or clientHeight', () => {
        const heights = [700, 694, 700, 694, 700, 694, 700];
        heights.forEach((clientHeight, idx) => {
            logJitterDetector.recordSample(makeSample({
                t: idx * 20,
                event: 'resize:log',
                clientHeight,
                promptH: idx % 2 === 0 ? 24 : 30,
            }));
        });

        const episodes = logJitterDetector.getEpisodes();
        expect(episodes).toHaveLength(1);
        expect(episodes[0].reversals.clientHeight).toBeGreaterThanOrEqual(4);
    });

    it('resets anchor tracking when anchorIndex changes instead of false-triggering', () => {
        const tops = [400, 424, 400, 424, 400, 424, 400];
        tops.forEach((anchorTop, idx) => {
            logJitterDetector.recordSample(makeSample({
                t: idx * 20,
                anchorIndex: 100 + idx,
                anchorTop,
            }));
        });

        expect(logJitterDetector.getEpisodes()).toHaveLength(0);
    });
});
