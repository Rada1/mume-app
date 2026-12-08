/**
 * @file promptLineFormat.ts
 * @description Parses compact MUME prompt lines into structured segments for subtle chrome dimming,
 * health-tier condition color-coding, hover tooltips, and a combat target separator.
 */

import {
    PROMPT_HEALTH_STATUS_PERCENT,
    PROMPT_MANA_STATUS_PERCENT,
    PROMPT_MOVE_STATUS_PERCENT
} from './promptVitalText';
import { normalizeCombatantName } from './combatUtils';

// --- Symbol Dictionaries ---

export const PROMPT_LIGHT_TOOLTIPS: Record<string, string> = {
    '*': 'Light: Bright / Sunlit',
    'o': 'Light: Lit (artificial light)',
    ')': 'Light: Dim / Moonlit',
    '!': 'Light: Dark (no light)'
};

export const PROMPT_TERRAIN_TOOLTIPS: Record<string, string> = {
    '[': 'Terrain: Indoors',
    '#': 'Terrain: City',
    '.': 'Terrain: Field',
    'f': 'Terrain: Forest',
    '(': 'Terrain: Hills',
    '<': 'Terrain: Mountains',
    '%': 'Terrain: Shallows',
    '~': 'Terrain: Water',
    'W': 'Terrain: Rapids',
    'U': 'Terrain: Underwater',
    '+': 'Terrain: Road',
    ':': 'Terrain: Brush',
    '=': 'Terrain: Tunnel',
    'O': 'Terrain: Cavern'
};

export type ConditionTier = 'good' | 'warn' | 'bad';

const HEALTH_CONDITION_TIERS: Record<string, ConditionTier> = {
    healthy: 'good',
    fine: 'good',
    hurt: 'warn',
    wounded: 'warn',
    bad: 'bad',
    awful: 'bad',
    dying: 'bad',
    stunned: 'bad',
    incapacitated: 'bad',
    unconscious: 'bad'
};

const MANA_CONDITION_TIERS: Record<string, ConditionTier> = {
    full: 'good',
    burning: 'good',
    hot: 'good',
    warm: 'warn',
    cold: 'warn',
    icy: 'bad',
    frozen: 'bad'
};

const MOVE_CONDITION_TIERS: Record<string, ConditionTier> = {
    fresh: 'good',
    unwearied: 'good',
    steadfast: 'good',
    rested: 'good',
    tired: 'warn',
    slow: 'warn',
    weak: 'bad',
    fainting: 'bad',
    exhausted: 'bad'
};

export interface PromptLeadingSymbol {
    char: string;
    tooltip?: string;
}

export interface PromptConditionMatch {
    colonIndex: number;
    valueStart: number;
    valueEnd: number;
    value: string;
    tier: ConditionTier;
    owner: 'self' | 'buffer' | 'opponent';
    vitalKind: 'health' | 'mana' | 'move' | 'bufferHealth' | 'opponentHealth';
    percent: number;
    tooltip: string;
}

export interface PromptFullVitalHint {
    kind: 'health' | 'mana' | 'move';
    label: string;
    value: string;
    tooltip: string;
}

export interface ParsedPromptLayout {
    leadingEnd: number;
    leadingSymbols: PromptLeadingSymbol[];
    bufferStartIndex: number | null;
    combatSeparatorIndex: number | null;
    conditions: PromptConditionMatch[];
    trailingStart: number;
    hasSelfHP: boolean;
    hasSelfMana: boolean;
    hasSelfMove: boolean;
}

// --- Helpers ---

const SELF_VITAL_LABEL_RE = /(?:^|\s)(HP|MA|MN|MV|SP|Mana|Move|Health)$/i;
const CONDITION_COLON_RE = /:([A-Za-z]+)/g;

export const getLeadingPromptSymbols = (prefix: string): PromptLeadingSymbol[] => {
    const chars = Array.from(prefix);
    return chars.map((char, idx) => {
        if (idx === 0 && PROMPT_LIGHT_TOOLTIPS[char]) {
            return { char, tooltip: PROMPT_LIGHT_TOOLTIPS[char] };
        }
        if (PROMPT_TERRAIN_TOOLTIPS[char]) {
            return { char, tooltip: PROMPT_TERRAIN_TOOLTIPS[char] };
        }
        if (PROMPT_LIGHT_TOOLTIPS[char]) {
            return { char, tooltip: PROMPT_LIGHT_TOOLTIPS[char] };
        }
        return { char };
    });
};

// A snooped prompt can carry a literal mountain symbol before the closing >.
export function isSnoopedStatusPrompt(text: string): boolean {
    return /^[*o)!]<['"]?(?:\s[^<>\r\n]*)?>$/.test(text.trim());
}

const classifyCondition = (
    prefixBeforeColon: string,
    word: string
): { tier: ConditionTier; owner: 'self' | 'opponent'; vitalKind: 'health' | 'mana' | 'move' | 'opponentHealth'; percent: number; tooltip: string } | null => {
    const lower = word.toLowerCase();
    const selfMatch = SELF_VITAL_LABEL_RE.exec(prefixBeforeColon);
    if (selfMatch) {
        const label = selfMatch[1].toLowerCase();
        if (label === 'ma' || label === 'mn' || label === 'mana' || label === 'sp') {
            const tier = MANA_CONDITION_TIERS[lower];
            return tier ? { tier, owner: 'self', vitalKind: 'mana', percent: PROMPT_MANA_STATUS_PERCENT[lower] ?? 50, tooltip: `Your mana: ${word}` } : null;
        }
        if (label === 'mv' || label === 'move') {
            const tier = MOVE_CONDITION_TIERS[lower];
            return tier ? { tier, owner: 'self', vitalKind: 'move', percent: PROMPT_MOVE_STATUS_PERCENT[lower] ?? 50, tooltip: `Your movement: ${word}` } : null;
        }
        const tier = HEALTH_CONDITION_TIERS[lower];
        return tier ? { tier, owner: 'self', vitalKind: 'health', percent: PROMPT_HEALTH_STATUS_PERCENT[lower] ?? 50, tooltip: `Your health: ${word}` } : null;
    }

    const tier = HEALTH_CONDITION_TIERS[lower];
    if (!tier) return null;
    return { tier, owner: 'opponent', vitalKind: 'opponentHealth', percent: PROMPT_HEALTH_STATUS_PERCENT[lower] ?? 50, tooltip: `Opponent health: ${word}` };
};

// --- Public API ---

/**
 * Analyzes a plain MUME prompt string (e.g. `*W a Morgundul orc-guard:Fine>`) into
 * character offsets for leading light/terrain symbols, condition words, combat separator,
 * and trailing `>`.
 */
export function parsePromptLayout(rawPrompt: string, opponentName?: string | null, bufferName?: string | null): ParsedPromptLayout {
    const trimmedEnd = rawPrompt.trimEnd();
    const hasTrailingArrow = trimmedEnd.endsWith('>');
    const trailingStart = hasTrailingArrow ? trimmedEnd.length - 1 : trimmedEnd.length;
    const body = rawPrompt.slice(0, trailingStart);

    // Leading light/terrain symbols occupy the first non-whitespace token when it contains
    // no colon and is 1–3 chars of known prompt status symbols (e.g. `*W`, `![`, `o.`).
    let leadingEnd = 0;
    let leadingSymbols: PromptLeadingSymbol[] = [];
    const leadMatch = /^(\s*)([^\s:>]{1,3})(?=\s|$)/.exec(body);
    if (leadMatch) {
        const token = leadMatch[2];
        const hasKnownSymbol = Array.from(token).some(
            ch => Boolean(PROMPT_LIGHT_TOOLTIPS[ch] || PROMPT_TERRAIN_TOOLTIPS[ch])
        );
        if (hasKnownSymbol) {
            leadingEnd = leadMatch[1].length + token.length;
            leadingSymbols = getLeadingPromptSymbols(token);
        }
    }

    const conditions: PromptConditionMatch[] = [];
    CONDITION_COLON_RE.lastIndex = leadingEnd;
    let match: RegExpExecArray | null;
    while ((match = CONDITION_COLON_RE.exec(body)) !== null) {
        const colonIndex = match.index;
        const value = match[1];
        const info = classifyCondition(body.slice(0, colonIndex), value);
        if (!info) continue;
        conditions.push({
            colonIndex,
            valueStart: colonIndex + 1,
            valueEnd: colonIndex + 1 + value.length,
            value,
            tier: info.tier,
            owner: info.owner,
            vitalKind: info.vitalKind,
            percent: info.percent,
            tooltip: info.tooltip
        });
    }

    // Prefer GMCP identities. Untagged prompts list the opponent before the buffer.
    const nonSelfConditions = conditions.filter(c => c.owner === 'opponent');
    let bufferStartIndex: number | null = null;
    let combatSeparatorIndex: number | null = null;

    if (nonSelfConditions.length > 0) {
        // Walk past leading symbols, mode flags (e.g. `CW`, `S`, `R`), and any self vital fields (e.g. `HP:Hurt Mana:Warm`).
        const selfConditions = conditions.filter(c => c.owner === 'self');
        const lastSelfEnd = selfConditions.length > 0 ? selfConditions[selfConditions.length - 1].valueEnd : leadingEnd;
        let prefixEnd = Math.max(leadingEnd, lastSelfEnd);
        const selfPrefixRe = /^\s*(?:(?:HP|MA|MN|MV|SP|Mana|Move|Health)\s*:\s*[^\s]+|[A-Z]{1,3}(?=\s))/i;
        let rest = body.slice(prefixEnd);
        let prefixMatch = selfPrefixRe.exec(rest);
        while (prefixMatch) {
            const token = prefixMatch[0].trim();
            // Only skip bare 1-3 char mode tokens when they are uppercase flags (e.g. `CW`, `S`, `R`), not words like `a`/`an`/`the`.
            if (!token.includes(':') && !/^[A-Z]{1,3}$/.test(token)) break;
            prefixEnd += prefixMatch[0].length;
            rest = body.slice(prefixEnd);
            prefixMatch = selfPrefixRe.exec(rest);
        }

        const normalizeName = (name: string | null | undefined) => normalizeCombatantName(name)
            .toLowerCase().replace(/^(?:a|an|the|some)\s+/, '');
        const targets = nonSelfConditions.slice(0, 2).map((condition, index) => {
            const start = index === 0 ? prefixEnd : nonSelfConditions[index - 1].valueEnd;
            return { start, condition, name: normalizeName(body.slice(start, condition.colonIndex)) };
        });
        const opponent = normalizeName(opponentName);
        const buffer = normalizeName(bufferName);
        const knownOpponent = opponent ? targets.findIndex(target => target.name === opponent) : -1;
        const knownBuffer = buffer ? targets.findIndex(target => target.name === buffer) : -1;
        const bufferIndex = knownOpponent === 1 || (knownOpponent === -1 && knownBuffer === 0) ? 0 : 1;

        targets.forEach(({ start, condition, name }, index) => {
            if (!name) return;
            if (index === bufferIndex) {
                condition.owner = 'buffer';
                condition.vitalKind = 'bufferHealth';
                condition.tooltip = `Buffer health: ${condition.value}`;
                bufferStartIndex = start;
            } else {
                combatSeparatorIndex = start;
            }
        });
    }

    const hasSelfHP = /\b(?:HP|Health)\s*:/i.test(body);
    const hasSelfMana = /\b(?:MA|MN|Mana|SP)\s*:/i.test(body);
    const hasSelfMove = /\b(?:MV|Move)\s*:/i.test(body);

    return {
        leadingEnd,
        leadingSymbols,
        bufferStartIndex,
        combatSeparatorIndex,
        conditions,
        trailingStart,
        hasSelfHP,
        hasSelfMana,
        hasSelfMove
    };
}

/**
 * Returns subtle full-vital hints for any player vitals omitted by MUME at 100%.
 * Only applies to gameplay prompts that have recognized leading status symbols.
 */
export function getMissingFullVitalHints(
    layout: ParsedPromptLayout,
    percentages?: { health?: number; mana?: number; move?: number }
): PromptFullVitalHint[] {
    if (layout.leadingSymbols.length === 0) return [];
    const hints: PromptFullVitalHint[] = [];

    if (!layout.hasSelfHP && (percentages?.health === undefined || percentages.health >= 95)) {
        hints.push({ kind: 'health', label: 'HP', value: 'Healthy', tooltip: 'Your health: Healthy (full)' });
    }
    if (!layout.hasSelfMana && (percentages?.mana === undefined || percentages.mana >= 95)) {
        hints.push({ kind: 'mana', label: 'MN', value: 'Full', tooltip: 'Your mana: Full' });
    }
    if (!layout.hasSelfMove && (percentages?.move === undefined || percentages.move >= 95)) {
        hints.push({ kind: 'move', label: 'MV', value: 'Fresh', tooltip: 'Your movement: Fresh (full)' });
    }

    return hints;
}

export function getObservedVitalHints(
    layout: ParsedPromptLayout,
    statuses: Partial<Record<PromptFullVitalHint['kind'], string>>
): PromptFullVitalHint[] {
    const hints: PromptFullVitalHint[] = [];
    if (!layout.hasSelfHP && statuses.health) {
        hints.push({ kind: 'health', label: 'HP', value: statuses.health, tooltip: `Observed health: ${statuses.health}` });
    }
    if (!layout.hasSelfMana && statuses.mana) {
        hints.push({ kind: 'mana', label: 'MN', value: statuses.mana, tooltip: `Observed mana: ${statuses.mana}` });
    }
    if (!layout.hasSelfMove && statuses.move) {
        hints.push({ kind: 'move', label: 'MV', value: statuses.move, tooltip: `Observed movement: ${statuses.move}` });
    }
    return hints;
}
