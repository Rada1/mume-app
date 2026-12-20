// @vitest-environment jsdom
/** @file Log scheduling at message, frame and visibility boundaries. */
import { afterEach, expect, it, vi } from 'vitest';
import { LogFlushScheduler } from './logFlushScheduler';

// --- Deterministic frames and hidden-tab timers ---
function setup() {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    const flush = vi.fn();
    const clock = {
        requestFrame: (callback: FrameRequestCallback) => window.setTimeout(() => callback(0), 16),
        cancelFrame: (id: number) => clearTimeout(id),
        setTimer: (callback: () => void, ms: number) => window.setTimeout(callback, ms),
        clearTimer: (id: number) => clearTimeout(id),
        isHidden: vi.fn(() => false),
    };
    return { flush, clock, scheduler: new LogFlushScheduler(flush, clock) };
}

afterEach(() => vi.useRealTimers());

// --- Fast first batch, bounded sustained work ---
it('groups synchronous lines, batches a burst by frame and recovers after idle', async () => {
    const { scheduler, flush } = setup();
    for (let i = 0; i < 30; i++) scheduler.schedule();
    expect(flush).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(flush).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 100; i++) scheduler.schedule();
    await Promise.resolve();
    vi.advanceTimersByTime(15);
    expect(flush).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(flush).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60);
    scheduler.schedule();
    await Promise.resolve();
    expect(flush).toHaveBeenCalledTimes(3);
});

it('invalidates stale microtasks and cancels queued frames', async () => {
    const { scheduler, flush } = setup();
    scheduler.schedule();
    scheduler.cancel();
    const beforeReplacement = Promise.resolve().then(() => expect(flush).not.toHaveBeenCalled());
    scheduler.schedule();
    await beforeReplacement;
    expect(flush).toHaveBeenCalledTimes(1);
    scheduler.schedule();
    scheduler.cancel();
    vi.runAllTimers();
    expect(flush).toHaveBeenCalledTimes(1);
});

it('moves pending output between the hidden timer and the visible scheduler', async () => {
    const { scheduler, flush, clock } = setup();
    scheduler.schedule();
    clock.isHidden.mockReturnValue(true);
    scheduler.onVisibilityChange();
    await Promise.resolve();
    vi.advanceTimersByTime(249);
    expect(flush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(flush).toHaveBeenCalledTimes(1);
    scheduler.schedule();
    vi.advanceTimersByTime(100);
    clock.isHidden.mockReturnValue(false);
    scheduler.onVisibilityChange();
    await Promise.resolve();
    expect(flush).toHaveBeenCalledTimes(2);
    vi.runAllTimers();
    expect(flush).toHaveBeenCalledTimes(2);
});
