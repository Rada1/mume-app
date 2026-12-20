/** @file scoreVitalRanges.ts — Locate numeric vital values in score output. */
import type { PromptTextRange } from './promptVitalText';

// --- Logic Section ---
export const getScoreVitalRanges = (text: string): PromptTextRange[] => {
    const ranges: PromptTextRange[] = [];
    const pattern = /\b(\d+[/(]\d+\)?)(?:\s+\([+-]\d+\))?\s+(hits?|mana|moves|movement points)\b/gi;
    for (const match of text.matchAll(pattern)) {
        const label = match[2].toLowerCase();
        ranges.push({ start: match.index, end: match.index + match[1].length,
            vitalType: label.startsWith('hit') ? 'health' : label === 'mana' ? 'mana' : 'move' });
    }
    return ranges;
};

export const colorScoreVitalsHtml = (html: string): string => {
    const root = document.createElement('span');
    root.innerHTML = html;
    const ranges = getScoreVitalRanges(root.textContent || '');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    let offset = 0;
    for (const node of nodes) {
        const value = node.data;
        const start = offset;
        offset += value.length;
        const overlaps = ranges.filter(range => range.start < offset && range.end > start);
        if (!overlaps.length) continue;
        const fragment = document.createDocumentFragment();
        let cursor = 0;
        for (const range of overlaps) {
            const from = Math.max(0, range.start - start);
            const to = Math.min(value.length, range.end - start);
            fragment.append(value.slice(cursor, from));
            const span = document.createElement('span');
            span.className = 'prompt-vital-value';
            span.dataset.vitalType = range.vitalType;
            span.textContent = value.slice(from, to);
            fragment.append(span);
            cursor = to;
        }
        fragment.append(value.slice(cursor));
        node.replaceWith(fragment);
    }
    return root.innerHTML;
};
