/**
 * @file containerContentSuggestions.ts
 * @description Groups duplicate container content suggestions into counted plural entries (e.g., "2 long swords").
 */

import type { DrawerLine } from '../types';
import { pluralizeMumeSubject } from '../utils/gameUtils';
import { getGearTargetSuggestions } from './gearTargetSuggestions';
import type { CommandTargetSuggestion } from './targetSuggestionTypes';

// --- Pluralization and Grouping Helpers ---

const TRAILING_MODIFIER_RE = /(\s+(?:\([^)]*\)|\[[^\]]*\]))+$/;
const LEADING_ARTICLE_RE = /^(?:a|an|the|some)\s+/i;

const pluralizeContainerNounPhrase = (phrase: string): string => {
    const trimmed = phrase.trim();
    const ofIndex = trimmed.toLowerCase().indexOf(' of ');
    if (ofIndex !== -1) {
        return pluralizeContainerNounPhrase(trimmed.slice(0, ofIndex)) + trimmed.slice(ofIndex);
    }
    const lower = trimmed.toLowerCase();
    if (lower.endsWith('loaf')) return `${trimmed.slice(0, -1)}ves`;
    if (lower.endsWith('knife')) return `${trimmed.slice(0, -2)}ves`;
    if (lower.endsWith('staff')) return `${trimmed.slice(0, -2)}ves`;
    return pluralizeMumeSubject(trimmed);
};

export const formatGroupedContainerItemLabel = (label: string, count: number): string => {
    if (count <= 1) return label;
    const trimmed = label.trim();
    const suffixMatch = trimmed.match(TRAILING_MODIFIER_RE);
    const suffix = suffixMatch ? suffixMatch[0] : '';
    const withoutSuffix = suffix ? trimmed.slice(0, -suffix.length).trim() : trimmed;
    const hadSomePrefix = /^some\s+/i.test(withoutSuffix);
    const base = withoutSuffix.replace(LEADING_ARTICLE_RE, '').trim();
    if (!base) return `${count} ${trimmed}`;

    const pluralBase = hadSomePrefix && /s$/i.test(base)
        ? base
        : pluralizeContainerNounPhrase(base);
    return `${count} ${pluralBase}${suffix}`;
};

const getContainerGroupKey = (item: CommandTargetSuggestion): string => {
    const normalizedLabel = item.label
        .trim()
        .replace(LEADING_ARTICLE_RE, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
    return `${normalizedLabel}\u0000${(item.keyword || '').trim().toLowerCase()}`;
};

export const groupDuplicateContainerSuggestions = (
    suggestions: CommandTargetSuggestion[]
): CommandTargetSuggestion[] => {
    const groups = new Map<string, { first: CommandTargetSuggestion; count: number }>();

    for (const item of suggestions) {
        const key = getContainerGroupKey(item);
        const existing = groups.get(key);
        if (existing) {
            existing.count += item.count ?? 1;
        } else {
            groups.set(key, { first: item, count: item.count ?? 1 });
        }
    }

    return Array.from(groups.values()).map(({ first, count }) => (
        count > 1
            ? { ...first, label: formatGroupedContainerItemLabel(first.label, count), count }
            : first
    ));
};

export const getContainerContentSuggestions = (lines: DrawerLine[]): CommandTargetSuggestion[] =>
    groupDuplicateContainerSuggestions(getGearTargetSuggestions(lines, 'inventory'));
