/**
 * @file immersionActivity.ts
 * @description Imperative activity tracker for Immersion Mode ember playback rate.
 */

// --- Logic Section ---
type ActivityListener = (activity: number) => void;

const DECAY_STEP = 0.05;
const DECAY_INTERVAL_MS = 100;
const BUMP_STEP = 0.2;

let activity = 0;
let decayTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<ActivityListener>();

const notifyListeners = (): void => {
    for (const listener of listeners) listener(activity);
};

const stopDecay = (): void => {
    if (decayTimer === null) return;
    clearInterval(decayTimer);
    decayTimer = null;
};

const ensureDecay = (): void => {
    if (decayTimer !== null || activity <= 0 || listeners.size === 0) return;
    decayTimer = setInterval(() => {
        if (listeners.size === 0) {
            stopDecay();
            return;
        }
        if (activity <= 0) {
            activity = 0;
            stopDecay();
            return;
        }
        activity = Math.max(0, Number((activity - DECAY_STEP).toFixed(4)));
        notifyListeners();
        if (activity === 0) stopDecay();
    }, DECAY_INTERVAL_MS);
};

export const getImmersionActivity = (): number => activity;

export const bumpImmersionActivity = (): void => {
    const next = Math.min(1, Number((activity + BUMP_STEP).toFixed(4)));
    if (next !== activity) {
        activity = next;
        notifyListeners();
    }
    ensureDecay();
};

export const resetImmersionActivity = (): void => {
    stopDecay();
    if (activity === 0) return;
    activity = 0;
    notifyListeners();
};

export const subscribeImmersionActivity = (listener: ActivityListener): (() => void) => {
    listeners.add(listener);
    listener(activity);
    ensureDecay();
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stopDecay();
    };
};
