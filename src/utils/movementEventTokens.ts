/**
 * @file movementEventTokens.ts
 * @description Marks only the arrival or departure verb in room movement lines.
 */

import type { Token, TextToken, AnsiToken } from '../types';

// --- Logic Section ---

const MOVEMENT_VERB_PATTERNS = {
    in: /\b(arrived|arrives|enters)\b/gi,
    out: /\b(leaves|leave|flees|flee|fled|enters)\b/gi,
} as const;

export const markMovementEventVerb = (tokens: Token[], event: 'in' | 'out'): Token[] => {
    const pattern = MOVEMENT_VERB_PATTERNS[event];

    return tokens.flatMap(token => {
        if (token.type !== 'text' && token.type !== 'ansi') return [token];

        const parts: Token[] = [];
        let lastIndex = 0;
        pattern.lastIndex = 0;

        for (const match of token.content.matchAll(pattern)) {
            const index = match.index ?? 0;
            const verb = match[0];
            if (index > lastIndex) {
                parts.push({ ...token, content: token.content.slice(lastIndex, index) });
            }

            parts.push({
                ...token,
                content: verb,
                classes: [...(token.classes || []), 'movement-event-verb'],
            } as TextToken | AnsiToken);
            lastIndex = index + verb.length;
        }

        if (lastIndex === 0) return [token];
        if (lastIndex < token.content.length) {
            parts.push({ ...token, content: token.content.slice(lastIndex) });
        }
        return parts;
    });
};
