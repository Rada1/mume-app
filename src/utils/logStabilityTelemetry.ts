/** @file logStabilityTelemetry.ts — Live /perf diagnostics for log row height drift and flicker animations. */
import { perfMonitor } from './perfMonitor';

// --- Row drift and flicker telemetry ---
let rowDriftCount = 0;
let rowDriftMaxPx = 0;

export const recordLogRowDrift = (previousSize: number | undefined, measuredSize: number): void => {
    if (!perfMonitor.enabled || previousSize === undefined) return;
    const delta = Math.abs(measuredSize - previousSize);
    if (delta < 0.5) return;
    rowDriftCount += 1;
    if (delta > rowDriftMaxPx) rowDriftMaxPx = delta;
};

export const resetLogStabilityTelemetry = (): void => {
    rowDriftCount = 0;
    rowDriftMaxPx = 0;
};

export const sampleLogStabilityTelemetry = () => {
    let activeAnimations = 0;
    let filteredButtons = 0;
    if (typeof document !== 'undefined') {
        const log = document.querySelector<HTMLElement>('.message-log');
        if (log) {
            if (typeof log.getAnimations === 'function') {
                activeAnimations = log.getAnimations({ subtree: true }).filter(anim => anim.playState === 'running').length;
            }
            const btns = log.querySelectorAll<HTMLElement>('.inline-btn');
            const limit = Math.min(btns.length, 40);
            for (let i = 0; i < limit; i++) {
                const filter = getComputedStyle(btns[i]).filter;
                if (filter && filter !== 'none') filteredButtons += 1;
            }
        }
    }
    return { rowDriftCount, rowDriftMaxPx, activeAnimations, filteredButtons };
};
