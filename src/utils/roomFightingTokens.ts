/** @file roomFightingTokens.ts — Highlight the threat in room occupant descriptions. */
import type { Token } from '../types';

// --- Logic Section ---
export function formatRoomFightingTokens(tokens: Token[]): Token[] {
    const text = tokens.map(token => token.content).join('');
    const match = /\b(?:is|are)\s+(?:here\s+fighting\s+you\b|fighting\s+you\s+here\b)/i.exec(text);
    if (!match || !tokens.some(token => token.type === 'entity')) return tokens;
    const start = match.index + match[0].toLowerCase().indexOf('fighting');
    const end = start + 'fighting'.length;
    let offset = 0;
    return tokens.flatMap<Token>(token => {
        const tokenStart = offset;
        offset += token.content.length;
        if (token.type !== 'text' && token.type !== 'ansi') return [token];
        const { color: _color, ...style } = token.style || {};
        const plain = { ...token, style };
        const localStart = Math.max(0, start - tokenStart);
        const localEnd = Math.min(token.content.length, end - tokenStart);
        if (localStart >= localEnd) return [plain];
        return [
            ...(localStart ? [{ ...plain, content: token.content.slice(0, localStart) }] : []),
            { ...plain, content: token.content.slice(localStart, localEnd), classes: [...(token.classes || []), 'room-fighting-indicator'] },
            ...(localEnd < token.content.length ? [{ ...plain, content: token.content.slice(localEnd) }] : []),
        ];
    });
}
