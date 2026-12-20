/**
 * @file logFlushScheduler.ts
 * @description Release isolated replies promptly, then batch continuous output by frame.
 */

// --- Logic Section ---

export interface LogFlushClock {
    requestFrame: (callback: FrameRequestCallback) => number;
    cancelFrame: (handle: number) => void;
    setTimer: (callback: () => void, delayMs: number) => number;
    clearTimer: (handle: number) => void;
    isHidden: () => boolean;
}

const browserClock: LogFlushClock = {
    requestFrame: callback => window.requestAnimationFrame(callback),
    cancelFrame: handle => window.cancelAnimationFrame(handle),
    setTimer: (callback, delayMs) => window.setTimeout(callback, delayMs),
    clearTimer: handle => window.clearTimeout(handle),
    isHidden: () => document.visibilityState === 'hidden',
};

// A quiet interval separates a new reply from chunks of a sustained burst.
const QUIET_MS = 50;

export class LogFlushScheduler {
    private leading: (() => void) | null = null;
    private lastFlush = -Infinity;
    private frame: number | null = null;
    private timer: number | null = null;

    constructor(
        private readonly flush: () => void,
        private readonly clock: LogFlushClock = browserClock,
    ) { }

    schedule(): void {
        if (this.leading || this.frame !== null || this.timer !== null) return;
        if (this.clock.isHidden()) {
            this.timer = this.clock.setTimer(this.run, 250);
        } else if (performance.now() - this.lastFlush >= QUIET_MS) {
            // Keep synchronous lines together. An explicit room flush or unmount
            // can invalidate this callback before the microtask checkpoint.
            const release = () => {
                if (this.leading === release) this.run();
            };
            this.leading = release;
            queueMicrotask(release);
        } else {
            this.frame = this.clock.requestFrame(this.run);
        }
    }

    onVisibilityChange(): void {
        if (!this.leading && this.frame === null && this.timer === null) return;
        this.cancel();
        this.schedule();
    }

    cancel(): void {
        this.leading = null;
        if (this.frame !== null) this.clock.cancelFrame(this.frame);
        if (this.timer !== null) this.clock.clearTimer(this.timer);
        this.frame = null;
        this.timer = null;
    }

    private readonly run = (): void => {
        this.leading = null;
        this.lastFlush = performance.now();
        this.frame = null;
        this.timer = null;
        this.flush();
    };
}
