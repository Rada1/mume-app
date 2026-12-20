/** @file mobileTerminalPreviewLabel.ts — Compact token-aware labels for mobile terminal previews. */

// --- Preview label compaction ---
const MAX_PREVIEW_CHARACTERS = 14;

const abbreviateWords = (words: string[], characterBudget: number): string => {
    const widths = words.map(word => Math.min(word.length, 2));
    const characterCount = () => widths.reduce((total, width) => total + width, 0) + words.length - 1;
    while (characterCount() > characterBudget) {
        const index = widths.findLastIndex(width => width > 1);
        if (index < 0) break;
        widths[index] -= 1;
    }

    let remaining = characterBudget - characterCount();
    while (remaining > 0) {
        let expanded = false;
        for (let index = 0; index < words.length && remaining > 0; index += 1) {
            if (widths[index] < words[index].length) {
                widths[index] += 1;
                remaining -= 1;
                expanded = true;
            }
        }
        if (!expanded) break;
    }
    return words.map((word, index) => word.slice(0, widths[index])).join(' ');
};

export const getMobileTerminalPreviewLabel = (label: string): string => {
    const words = label.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.join(' ').length <= MAX_PREVIEW_CHARACTERS) return words.join(' ');
    return abbreviateWords(words, MAX_PREVIEW_CHARACTERS);
};

export const getMobileTerminalPreviewParts = (label: string, targetToken?: string): { command: string; target: string | null } => {
    const normalized = label.trim().toLowerCase();
    if (!targetToken) return { command: getMobileTerminalPreviewLabel(normalized), target: null };

    const target = targetToken.trim().toLowerCase();
    const suffix = ` ${target}`;
    const commandLabel = normalized.endsWith(suffix) ? normalized.slice(0, -suffix.length) : normalized;
    if (commandLabel.length + suffix.length <= MAX_PREVIEW_CHARACTERS) return { command: commandLabel, target };

    const commandWords = commandLabel.split(/\s+/).filter(Boolean);
    if (commandWords.length === 0) return { command: '', target };
    const commandBudget = MAX_PREVIEW_CHARACTERS - target.length - 1;
    return { command: abbreviateWords(commandWords, commandBudget), target };
};
