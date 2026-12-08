/** @file numberedTargetLabel.ts - Show a numbered selector within a descriptive target name. */

// --- Display formatting ---
export function formatNumberedTargetLabel(label: string, selector: string | null | undefined): string {
    const match = selector?.trim().match(/^(\d+)\.(\S+)$/);
    if (!match) return label;
    const [, ordinal, keyword] = match;
    const clean = label.replace(/\s+\(\d+\)$/, '');
    if (new RegExp(`(?:^|\\s)${ordinal}\\.`, 'i').test(clean)) return clean;
    const escape = (value:string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const candidate of [keyword, keyword.split('-').pop() || keyword]) {
        const expression = new RegExp(`(^|[^\\p{L}\\p{N}])(${escape(candidate)})(?![\\p{L}\\p{N}])`, 'giu');
        const matches = [...clean.matchAll(expression)];
        const found = matches[matches.length - 1];
        if (found?.index !== undefined) {
            const start = found.index + found[1].length;
            return `${clean.slice(0,start)}${ordinal}.${clean.slice(start)}`;
        }
    }
    return clean.replace(/([\p{L}\p{N}'-]+)(?=\s*(?:\([^)]*\))?\s*$)/u, `${ordinal}.$1`);
}
