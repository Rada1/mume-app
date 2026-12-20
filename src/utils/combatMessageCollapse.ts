/**
 * @file combatMessageCollapse.ts
 * @description Detects collapsible body-part/damage-flavor tails and verbose avoid/miss
 * clauses on MUME combat lines, producing compact Token[] slices while preserving
 * entity highlights and combat verb styling.
 */

import { Message, TextToken, Token } from '../types';
import { getCompactCombatAction } from './compactCombatActions';

// --- Patterns ---

export const BODY_PART_PATTERN =
    '(?:(?:left|right|front|back|rear|hind|fore|upper|lower)\\s+)?' +
    '(?:head|body|chest|torso|neck|back|belly|abdomen|thorax|throat|face|skull|ribcage|ribs?|' +
    'shoulders?|arms?|forearms?|elbows?|wrists?|hands?|limbs?|legs?|thighs?|knees?|shins?|calves|calf|ankles?|feet|foot|' +
    'wings?|tail|claws?|paws?|forelegs?|hindlegs?|forepaws?|hindpaws?|forefeet|forefoot|hindfeet|hindfoot|' +
    'talons?|horns?|antlers?|tusks?|hooves|hoof|tentacles?|appendages?|coils?|' +
    'hips?|flanks?|sides?|eyes?|ears?|antennae?|mandibles?|pincers?|fangs?|stingers?|' +
    'beak|snout|jaw|mouth|muzzle|mane|crest|feathers?|fins?|scales?|shell|carapace|chitin|' +
    'branch(?:es)?|boughs?|trunk|bark|roots?|leaves|leaf|crown|fronds?|vines?|stems?|stalks?|gills?|caps?)';

const TAIL_CONTINUATION_PATTERN = '(?:\\b(?:[\\s,][\\s\\S]*|[.!]?))';

const POSSESSIVE_BODY_TAIL_RE = new RegExp(
    `'(?:s)?\\s+${BODY_PART_PATTERN}${TAIL_CONTINUATION_PATTERN}$`,
    'i'
);

const PLAYER_BODY_TAIL_RE = new RegExp(
    `\\byour\\s+${BODY_PART_PATTERN}${TAIL_CONTINUATION_PATTERN}$`,
    'i'
);

const NON_HIT_GUARD_RE = /\b(?:ready to|tries to|try to|attempt to|attempts to)\b/i;

const AVOID_VERBS = '(?:parr(?:y|ies)|dodg(?:e|es)|block(?:s)?|evad(?:e|es)|deflect(?:s)?|avoid(?:s)?)';

const PLAYER_TRY_OPPONENT_AVOID_RE = new RegExp(
    `^\\s*You\\s+try\\s+to\\s+\\S+\\s+(.+?),\\s+but\\s+(?:he|she|it|they)\\s+(?:[a-z]+\\s+)?(${AVOID_VERBS})\\b`,
    'i'
);

const PLAYER_TRY_MISS_RE = /^\s*You\s+try\s+to\s+\S+\s+(.+?),\s+but\s+(?:you\s+)?(miss(?:es)?)\b/i;

const OPPONENT_TRY_PLAYER_AVOID_RE = new RegExp(
    `^\\s*(.+?)\\s+tries\\s+to\\s+\\S+\\s+you,\\s+but\\s+(?:you(?:\\s+[a-z]+)?|your)\\s+(${AVOID_VERBS})\\b`,
    'i'
);

const OPPONENT_TRY_MISS_RE = /^\s*(.+?)\s+tries\s+to\s+\S+\s+you,\s+but\s+(?:(?:he|she|it|they)\s+)?(miss(?:es)?)\b/i;

const THIRD_PARTY_TRY_AVOID_RE = new RegExp(
    `^\\s*(.+?)\\s+tries\\s+to\\s+\\S+\\s+(.+?),\\s+but\\s+(?:he|she|it|they)\\s+(?:[a-z]+\\s+)?(${AVOID_VERBS})\\b`,
    'i'
);

const THIRD_PARTY_TRY_MISS_RE = /^\s*(.+?)\s+tries\s+to\s+\S+\s+(.+?),\s+but\s+(?:(?:he|she|it|they)\s+)?(miss(?:es)?)\b/i;

const OPPONENT_AVOID_ATTEMPT_TAIL_RE = /\s+your\s+attempt\s+to\s+[\s\S]+$/i;
const ENTITY_AVOID_ATTEMPT_TAIL_RE = /'(?:s)?\s+attempt\s+to\s+[\s\S]+$/i;

const COMPACT_OUTCOME_TAILS = [
    /^.+?\s+avoids? being bashed by .+?(,?\s+who\s+(?:stumbles? and\s+)?loses?\s+(?:his|her|its|their) balance[.!]?)$/i,
    /^(?:.+?)\s+(?:is|are) incapacitated(\s+and will (?:slowly )?die,? if not aided[.!]?)$/i,
    /^You dodge a bash from .+?(,?\s+and (?:he|she|it|they|.+?) stumbles? and loses? (?:his|her|its|it's|their) balance[.!]?)$/i,
];

export interface CollapsedCombatResult {
    isCollapsible: boolean;
    collapsedTokens: Token[];
}

// --- Token Helpers ---

const sliceTokensRange = (tokens: Token[], start: number, end: number): Token[] => {
    const result: Token[] = [];
    let offset = 0;

    for (const token of tokens) {
        const len = token.content.length;
        const tokenEnd = offset + len;

        if (tokenEnd <= start) {
            offset = tokenEnd;
            continue;
        }
        if (offset >= end) break;

        const sliceStart = Math.max(0, start - offset);
        const sliceEnd = Math.min(len, end - offset);
        const content = token.content.slice(sliceStart, sliceEnd);
        if (content.length > 0) {
            result.push({ ...token, content });
        }
        offset = tokenEnd;
    }

    return result;
};

const makeDimmedText = (content: string, template?: Token): TextToken => {
    const styled = template && (template.type === 'text' || template.type === 'ansi') ? template : undefined;
    return {
        type: 'text',
        content,
        classes: styled?.classes?.length ? [...styled.classes] : ['combat-dimmed'],
        ...(styled?.style ? { style: styled.style } : {})
    };
};

const capitalizeLeadingArticle = (tokens: Token[]): Token[] => {
    if (tokens.length === 0 || tokens[0].type !== 'text') return tokens;
    const updated = tokens[0].content.replace(/^(a|an|the)(\s+)/, (_, art: string, ws: string) =>
        `${art[0].toUpperCase()}${art.slice(1)}${ws}`
    );
    if (updated === tokens[0].content) return tokens;
    return [{ ...tokens[0], content: updated }, ...tokens.slice(1)];
};

const lowercaseLeadingArticle = (tokens: Token[]): Token[] => {
    if (tokens.length === 0 || tokens[0].type !== 'text') return tokens;
    const updated = tokens[0].content.replace(/^(A|An|The)(\s+)/, (_, art: string, ws: string) =>
        `${art.toLowerCase()}${ws}`
    );
    if (updated === tokens[0].content) return tokens;
    return [{ ...tokens[0], content: updated }, ...tokens.slice(1)];
};

const findMatchSpan = (fullText: string, regex: RegExp, groupValue: string, searchFrom = 0): [number, number] | null => {
    const idx = fullText.indexOf(groupValue, searchFrom);
    if (idx < 0) return null;
    void regex;
    return [idx, idx + groupValue.length];
};

// --- Collapse Strategies ---

const collapseAvoidOrMiss = (tokens: Token[], trimmedEnd: string): Token[] | null => {
    const opponentAvoid = PLAYER_TRY_OPPONENT_AVOID_RE.exec(trimmedEnd);
    if (opponentAvoid) {
        const targetSpan = findMatchSpan(trimmedEnd, PLAYER_TRY_OPPONENT_AVOID_RE, opponentAvoid[1]);
        const verbSpan = targetSpan ? findMatchSpan(trimmedEnd, PLAYER_TRY_OPPONENT_AVOID_RE, opponentAvoid[2], targetSpan[1]) : null;
        if (targetSpan && verbSpan) {
            const targetTokens = capitalizeLeadingArticle(sliceTokensRange(tokens, targetSpan[0], targetSpan[1]));
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            return [...targetTokens, makeDimmedText(' '), ...verbTokens, makeDimmedText(' you')];
        }
    }

    const playerMiss = PLAYER_TRY_MISS_RE.exec(trimmedEnd);
    if (playerMiss) {
        const targetSpan = findMatchSpan(trimmedEnd, PLAYER_TRY_MISS_RE, playerMiss[1]);
        const verbSpan = targetSpan ? findMatchSpan(trimmedEnd, PLAYER_TRY_MISS_RE, playerMiss[2], targetSpan[1]) : null;
        if (targetSpan && verbSpan) {
            const targetTokens = sliceTokensRange(tokens, targetSpan[0], targetSpan[1]);
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            return [makeDimmedText('You '), ...verbTokens, makeDimmedText(' '), ...targetTokens];
        }
    }

    const playerAvoid = OPPONENT_TRY_PLAYER_AVOID_RE.exec(trimmedEnd);
    if (playerAvoid) {
        const targetSpan = findMatchSpan(trimmedEnd, OPPONENT_TRY_PLAYER_AVOID_RE, playerAvoid[1]);
        const verbSpan = targetSpan ? findMatchSpan(trimmedEnd, OPPONENT_TRY_PLAYER_AVOID_RE, playerAvoid[2], targetSpan[1]) : null;
        if (targetSpan && verbSpan) {
            const targetTokens = lowercaseLeadingArticle(sliceTokensRange(tokens, targetSpan[0], targetSpan[1]));
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            return [makeDimmedText('You '), ...verbTokens, makeDimmedText(' '), ...targetTokens];
        }
    }

    const opponentMiss = OPPONENT_TRY_MISS_RE.exec(trimmedEnd);
    if (opponentMiss) {
        const targetSpan = findMatchSpan(trimmedEnd, OPPONENT_TRY_MISS_RE, opponentMiss[1]);
        const verbSpan = targetSpan ? findMatchSpan(trimmedEnd, OPPONENT_TRY_MISS_RE, opponentMiss[2], targetSpan[1]) : null;
        if (targetSpan && verbSpan) {
            const targetTokens = sliceTokensRange(tokens, targetSpan[0], targetSpan[1]);
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            return [...targetTokens, makeDimmedText(' '), ...verbTokens, makeDimmedText(' you')];
        }
    }

    const thirdPartyAvoid = THIRD_PARTY_TRY_AVOID_RE.exec(trimmedEnd);
    if (thirdPartyAvoid) {
        const attackerSpan = findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_AVOID_RE, thirdPartyAvoid[1]);
        const defenderSpan = attackerSpan ? findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_AVOID_RE, thirdPartyAvoid[2], attackerSpan[1]) : null;
        const verbSpan = defenderSpan ? findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_AVOID_RE, thirdPartyAvoid[3], defenderSpan[1]) : null;
        if (attackerSpan && defenderSpan && verbSpan) {
            const defenderTokens = capitalizeLeadingArticle(sliceTokensRange(tokens, defenderSpan[0], defenderSpan[1]));
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            const attackerTokens = lowercaseLeadingArticle(sliceTokensRange(tokens, attackerSpan[0], attackerSpan[1]));
            return [...defenderTokens, makeDimmedText(' '), ...verbTokens, makeDimmedText(' '), ...attackerTokens];
        }
    }

    const thirdPartyMiss = THIRD_PARTY_TRY_MISS_RE.exec(trimmedEnd);
    if (thirdPartyMiss) {
        const attackerSpan = findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_MISS_RE, thirdPartyMiss[1]);
        const defenderSpan = attackerSpan ? findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_MISS_RE, thirdPartyMiss[2], attackerSpan[1]) : null;
        const verbSpan = defenderSpan ? findMatchSpan(trimmedEnd, THIRD_PARTY_TRY_MISS_RE, thirdPartyMiss[3], defenderSpan[1]) : null;
        if (attackerSpan && defenderSpan && verbSpan) {
            const attackerTokens = sliceTokensRange(tokens, attackerSpan[0], attackerSpan[1]);
            const verbTokens = sliceTokensRange(tokens, verbSpan[0], verbSpan[1]);
            const defenderTokens = sliceTokensRange(tokens, defenderSpan[0], defenderSpan[1]);
            return [...attackerTokens, makeDimmedText(' '), ...verbTokens, makeDimmedText(' '), ...defenderTokens];
        }
    }

    const oppAttempt = OPPONENT_AVOID_ATTEMPT_TAIL_RE.exec(trimmedEnd);
    if (oppAttempt && oppAttempt.index > 0) {
        return [...sliceTokensRange(tokens, 0, oppAttempt.index), makeDimmedText(' you')];
    }

    const entityAttempt = ENTITY_AVOID_ATTEMPT_TAIL_RE.exec(trimmedEnd);
    if (entityAttempt && entityAttempt.index > 0) {
        return sliceTokensRange(tokens, 0, entityAttempt.index);
    }

    return null;
};

const collapseHitBodyTail = (tokens: Token[], trimmedEnd: string): Token[] | null => {
    if (NON_HIT_GUARD_RE.test(trimmedEnd)) return null;

    const possessiveMatch = POSSESSIVE_BODY_TAIL_RE.exec(trimmedEnd);
    if (possessiveMatch && possessiveMatch.index > 0) {
        return sliceTokensRange(tokens, 0, possessiveMatch.index);
    }

    const playerMatch = PLAYER_BODY_TAIL_RE.exec(trimmedEnd);
    if (playerMatch && playerMatch.index > 0) {
        const prefixTokens = sliceTokensRange(tokens, 0, playerMatch.index);
        const matchedTokens = sliceTokensRange(tokens, playerMatch.index, playerMatch.index + 4);
        return [...prefixTokens, makeDimmedText('you', matchedTokens[0])];
    }

    return null;
};

// --- Public API ---

/**
 * Returns whether a combat message has collapsible detail text and, if so,
 * the compact Token[] slice to render when combat details are collapsed.
 */
export function getCollapsedCombatTokens(
    msg: Pick<Message, 'isCombat' | 'isHitImpact' | 'isDamageImpact' | 'isRoomName' | 'isRipMessage' | 'isComm' | 'tokens'>
): CollapsedCombatResult {
    const tokens = msg.tokens;
    const isCombatLine = Boolean(msg.isCombat || msg.isHitImpact || msg.isDamageImpact);
    if (msg.isRoomName || msg.isRipMessage || msg.isComm || !tokens || tokens.length === 0) {
        return { isCollapsible: false, collapsedTokens: tokens || [] };
    }

    const fullText = tokens.map(t => t.content).join('');
    const trimmedEnd = fullText.trimEnd();
    if (!trimmedEnd) {
        return { isCollapsible: false, collapsedTokens: tokens };
    }

    for (const pattern of COMPACT_OUTCOME_TAILS) {
        const match = pattern.exec(trimmedEnd);
        if (match) return {
            isCollapsible: true,
            collapsedTokens: sliceTokensRange(tokens, 0, trimmedEnd.length - match[1].length),
        };
    }

    const action = getCompactCombatAction(trimmedEnd, isCombatLine);
    if (action) {
        const target = action.target ? sliceTokensRange(tokens, action.target.start, action.target.end) : [];
        const actor = action.actor ? sliceTokensRange(tokens, action.actor.start, action.actor.end) : [];
        const verbClass = action.verb === 'bash' ? 'combat-verb-player'
            : /^you$/i.test(target.map(token => token.content).join('')) ? 'combat-verb-incoming' : 'combat-verb';
        const lead: TextToken = action.verb
            ? { type: 'text', content: action.verb, classes: ['combat-verb', verbClass] }
            : { type: 'text', content: action.prefix };
        return {
            isCollapsible: true,
            collapsedTokens: action.verb ? [...actor, makeDimmedText(' '), lead, makeDimmedText(' '), ...target] : [lead, ...target],
        };
    }

    const collapsedTokens = isCombatLine && (collapseAvoidOrMiss(tokens, trimmedEnd) || collapseHitBodyTail(tokens, trimmedEnd));
    if (!collapsedTokens || collapsedTokens.length === 0) {
        return { isCollapsible: false, collapsedTokens: tokens };
    }

    return {
        isCollapsible: true,
        collapsedTokens
    };
}
