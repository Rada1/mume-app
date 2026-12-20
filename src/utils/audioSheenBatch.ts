/**
 * @file audioSheenBatch.ts
 * @description Batches audio-sheen line measurements into a single read-then-write frame.
 */

// --- Logic Section ---
interface MeasuredWord {
    element: HTMLElement;
    lineTop: number;
}

const WORD_SELECTOR = '.log-text-word, .inline-btn, .comm-action';
const pendingRoots = new Set<HTMLElement>();
let frameId: number | null = null;

const flushBatch = (): void => {
    frameId = null;
    if (pendingRoots.size === 0) return;

    const roots = Array.from(pendingRoots);
    pendingRoots.clear();

    // Phase 1 (READ ONLY): measure all offsetTop values before mutating styles.
    const measuredPerRoot: MeasuredWord[][] = roots.map(root => {
        const words = root.querySelectorAll<HTMLElement>(WORD_SELECTOR);
        const items: MeasuredWord[] = [];
        for (let i = 0; i < words.length; i++) {
            const element = words[i];
            items.push({ element, lineTop: Math.round(element.offsetTop) });
        }
        return items;
    });

    // Phase 2 (WRITE ONLY): apply per-visual-line delays without triggering reflows.
    for (const items of measuredPerRoot) {
        const wordsPerVisualLine = new Map<number, number>();
        for (const item of items) {
            const wordIndex = wordsPerVisualLine.get(item.lineTop) ?? 0;
            wordsPerVisualLine.set(item.lineTop, wordIndex + 1);
            item.element.style.setProperty('--sheen-word-delay', `${wordIndex * 20}ms`);
        }
    }
};

export const scheduleAudioSheenMeasure = (root: HTMLElement): (() => void) => {
    pendingRoots.add(root);
    if (frameId === null) {
        frameId = requestAnimationFrame(flushBatch);
    }
    return () => {
        pendingRoots.delete(root);
        if (pendingRoots.size === 0 && frameId !== null) {
            cancelAnimationFrame(frameId);
            frameId = null;
        }
    };
};
