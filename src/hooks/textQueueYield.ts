/** @file textQueueYield.ts - Yield text processing to browser input and paint without nested timer clamping. */
// --- Logic Section ---
export function yieldTextQueue(): Promise<void> {
    const scheduler = (globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (typeof scheduler?.yield === 'function') return scheduler.yield();
    return new Promise(resolve => window.setTimeout(resolve, 0));
}
