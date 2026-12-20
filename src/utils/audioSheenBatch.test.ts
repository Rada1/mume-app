// @vitest-environment jsdom
/**
 * @file audioSheenBatch.test.ts
 * @description Verifies audio-sheen measurements batch all offsetTop reads before style writes.
 */
import { describe, expect, it, vi } from 'vitest';
import { scheduleAudioSheenMeasure } from './audioSheenBatch';

describe('scheduleAudioSheenMeasure', () => {
    it('batches multiple roots into one rAF and performs all reads before writes', () => {
        const callbacks: FrameRequestCallback[] = [];
        const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            callbacks.push(cb);
            return callbacks.length;
        });

        const log: string[] = [];
        const makeRoot = (tops: number[]) => {
            const root = document.createElement('div');
            tops.forEach((top, idx) => {
                const span = document.createElement('span');
                span.className = 'log-text-word';
                Object.defineProperty(span, 'offsetTop', {
                    get() {
                        log.push(`read:${top}:${idx}`);
                        return top;
                    },
                });
                const originalSetProperty = span.style.setProperty.bind(span.style);
                span.style.setProperty = (prop: string, value: string | null) => {
                    log.push(`write:${prop}=${value}`);
                    originalSetProperty(prop, value);
                };
                root.appendChild(span);
            });
            return root;
        };

        const rootA = makeRoot([10, 10, 28]);
        const rootB = makeRoot([50, 50]);
        const cancelA = scheduleAudioSheenMeasure(rootA);
        const cancelB = scheduleAudioSheenMeasure(rootB);

        expect(rafSpy).toHaveBeenCalledTimes(1);
        expect(callbacks).toHaveLength(1);

        callbacks[0](16);

        const firstWriteIndex = log.findIndex(entry => entry.startsWith('write:'));
        const lastReadIndex = log.map((entry, idx) => entry.startsWith('read:') ? idx : -1).reduce((a, b) => Math.max(a, b), -1);
        expect(firstWriteIndex).toBeGreaterThan(lastReadIndex);
        expect(Array.from(rootA.querySelectorAll<HTMLElement>('.log-text-word')).map(el => el.style.getPropertyValue('--sheen-word-delay'))).toEqual([
            '0ms',
            '20ms',
            '0ms',
        ]);
        expect(Array.from(rootB.querySelectorAll<HTMLElement>('.log-text-word')).map(el => el.style.getPropertyValue('--sheen-word-delay'))).toEqual([
            '0ms',
            '20ms',
        ]);

        cancelA();
        cancelB();
        rafSpy.mockRestore();
    });
});
