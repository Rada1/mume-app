/** @file mountCargoUtils.ts — Safe item selectors for corpse and mount cargo actions. */
import type { DrawerLine, Token } from '../types';
import { getDrawerObjectKeyword, getObjectTraits } from '../objects/objectTargetModel';

export interface CargoItemGroup {
    keyword: string;
    label: string;
    count: number;
}

export interface ValuableLootTarget {
    keyword: string;
    label: string;
    ordinal: number;
    isCurrency?: boolean;
}

export interface ValuableLootGroup {
    keyword: string;
    label: string;
    targets: ValuableLootTarget[];
    bulk: boolean;
    isCurrency?: boolean;
}

const hasObjectToken = (tokens: Token[] | undefined): boolean => (tokens || []).some(token =>
    token.type === 'entity' && (token.metadata?.kind === 'object' || token.metadata?.category?.includes('object'))
);

export const isLikelyCargoLine = (line: DrawerLine): boolean => {
    if (/^\s*(?:<[^>]+>|&lt;[^&]+&gt;)\s+/.test(line.text)) return false;
    const text = line.text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || /^(?:nothing\.?|it is empty\.?|you see|you notice)\b/i.test(text)) return false;
    if (/\b(?:is|are|was|were|carrying|holding|looks|seems|says|tells)\b/i.test(text)) return false;
    if (/<object\b/i.test(line.rawText || '') || hasObjectToken(line.tokens)) return true;
    return /^(?:a|an|the|some|several|one|two|three|four|five|\d+)\b/i.test(text) && !/[.!?]$/.test(text);
};

export const getMountCargoLines = (lines: DrawerLine[] | undefined): DrawerLine[] => {
    const list = lines || [];
    const carryingIdx = list.findIndex(line => /\bis carrying:/i.test(line.text) || /\bis carrying:/i.test(line.rawText || ''));
    if (carryingIdx >= 0) return list.slice(carryingIdx + 1).filter(isLikelyCargoLine);
    const usingIdx = list.findIndex(line => /\bis using:/i.test(line.text) || /\bis using:/i.test(line.rawText || ''));
    if (usingIdx >= 0) return [];
    return list.filter(isLikelyCargoLine);
};

const isCurrencyLine = (line: DrawerLine): boolean =>
    /\b(?:\d[\d,]*\s*)?(?:gold\s+coins?|silver\s+(?:coins?|pennies?)|copper\s+(?:coins?|pennies?))\b|\b(?:lauren|celeb|busc)\b/i.test(line.text);

export const getCargoItemGroups = (lines: DrawerLine[] | undefined): CargoItemGroup[] => {
    const groups = new Map<string, CargoItemGroup>();
    (lines || []).forEach(line => {
        if (!line.isItem || line.isHeader || isCurrencyLine(line) || !isLikelyCargoLine(line)) return;
        const keyword = getDrawerObjectKeyword(line);
        if (!keyword) return;
        const existing = groups.get(keyword);
        if (existing) existing.count += 1;
        else groups.set(keyword, { keyword, label: line.text.replace(/<[^>]*>/g, '').trim(), count: 1 });
    });
    return Array.from(groups.values());
};

const isValuableLootLine = (line: DrawerLine): boolean => {
    const name = `${line.text} ${line.context || ''}`.toLowerCase();
    return getObjectTraits(line).includes('trait-treasure')
        || /\b(?:metal|iron|steel|mithril|silver|gold|copper|bronze|brass|ore|nugget|adamant|mail)\b/i.test(name);
};

export const getValuableLootTargets = (lines: DrawerLine[] | undefined, includeAll = false): ValuableLootTarget[] => {
    const seen = new Map<string, number>();
    const targets: ValuableLootTarget[] = [];
    let includesCoins = false;
    (lines || []).forEach(line => {
        if (line.isHeader) return;
        if (isCurrencyLine(line)) {
            if (!includesCoins) {
                targets.push({ keyword: 'coins', ordinal: 1, label: 'coins', isCurrency: true });
                includesCoins = true;
            }
            return;
        }
        if (!line.isItem || !isLikelyCargoLine(line)) return;
        const keyword = getDrawerObjectKeyword(line);
        if (!keyword) return;
        const ordinal = (seen.get(keyword) || 0) + 1;
        seen.set(keyword, ordinal);
        if (includeAll || isValuableLootLine(line)) targets.push({
            keyword,
            ordinal,
            label: line.text.replace(/<[^>]*>/g, '').trim()
        });
    });
    return targets;
};

// --- Safe bulk selection ---
export const getValuableLootGroups = (lines: DrawerLine[] | undefined, includeAll = false): ValuableLootGroup[] => {
    const targets = getValuableLootTargets(lines, includeAll);
    const allItems = (lines || []).filter(line => line.isItem && !line.isHeader && !isCurrencyLine(line) && isLikelyCargoLine(line));
    const mailTargets = targets.filter(target => !target.isCurrency && /\bmail\b/i.test(target.label));
    const allMail = allItems.filter(line => /\bmail\b/i.test(`${line.text} ${line.context || ''}`));
    const bulkMail = mailTargets.length > 1 && allMail.length === mailTargets.length;
    const groups = new Map<string, ValuableLootGroup>();
    for (const target of targets) {
        const keyword = bulkMail && mailTargets.includes(target) ? 'mail' : target.keyword;
        const key = `${target.isCurrency ? 'currency:' : ''}${keyword}`;
        const group = groups.get(key);
        if (group) group.targets.push(target);
        else groups.set(key, {keyword, label:target.label, targets:[target], bulk:false, isCurrency:target.isCurrency});
    }
    for (const group of groups.values()) {
        if (group.isCurrency || group.targets.length < 2) continue;
        const matches = group.keyword === 'mail' && bulkMail ? allMail.length
            : allItems.filter(line => getDrawerObjectKeyword(line) === group.keyword).length;
        group.bulk = matches === group.targets.length;
    }
    return [...groups.values()];
};

export const makeItemSelector = (keyword: string, ordinal: number): string =>
    ordinal > 1 ? `${ordinal}.${keyword}` : keyword;
