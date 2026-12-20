/**
 * @file immersionActivity.test.ts
 * @description Tests imperative activity tracking and automatic timer decay.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    bumpImmersionActivity,
    getImmersionActivity,
    resetImmersionActivity,
    subscribeImmersionActivity,
} from './immersionActivity';

describe('immersionActivity', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        resetImmersionActivity();
    });

    afterEach(() => {
        resetImmersionActivity();
        vi.useRealTimers();
    });

    it('bumps activity, notifies subscribers, and decays to zero without active timers', () => {
        const seen: number[] = [];
        const unsubscribe = subscribeImmersionActivity((value) => seen.push(value));
        expect(seen).toEqual([0]);

        bumpImmersionActivity();
        expect(getImmersionActivity()).toBe(0.2);
        expect(seen.at(-1)).toBe(0.2);

        vi.advanceTimersByTime(400);
        expect(getImmersionActivity()).toBe(0);
        expect(seen.at(-1)).toBe(0);
        expect(vi.getTimerCount()).toBe(0);

        unsubscribe();
    });

    it('stops decay timer when the last subscriber unsubscribes', () => {
        const unsubscribe = subscribeImmersionActivity(() => {});
        bumpImmersionActivity();
        expect(vi.getTimerCount()).toBe(1);

        unsubscribe();
        expect(vi.getTimerCount()).toBe(0);
    });
});
