/** @file compactRoomContents.ts — Short forms for occupants and objects in room listings. */
import type { Token } from '../types';

// --- Room listing projection ---
const presence = /\s+(?:is|are|stands?|lies?|sit(?:s)?|rests?|floats?|hangs?|waits?)\s+(?:(?:standing|sitting|resting|sleeping|lying|floating|waiting|mounted)\s+)?(?:here\b|(?:on|to) the (?:ground|wall)\b)/i;
const placed = /\s+(?:has|have) been left here\b/i;
const directFight = /\s+(?:is|are) fighting\s+.+?\s+here[.!]?$/i;
const fighting = /\bfighting\s+/i;
const listing = /^(?:[^,]+,\s*)?there\s+(?:is|are)\s+/i;

export function compactRoomContents(tokens: Token[]): Token[] {
    const text = tokens.map(token => token.content).join('');
    const lead = listing.exec(text);
    const direct = directFight.exec(text);
    const position = presence.exec(text) ?? placed.exec(text) ?? direct;
    if (!lead && !position) {
        const firstEntityIndex = tokens.findIndex(token => token.type === 'entity');
        if (firstEntityIndex < 0) return tokens;
        const prefix = tokens.slice(0, firstEntityIndex);
        if (!/^\s*(?:(?:a|an|the)\s+)?$/i.test(prefix.map(token => token.content).join(''))) return tokens;
        const description = tokens.slice(firstEntityIndex + 1).map(token => token.content).join('');
        if (!/^\s*,/.test(description)) return tokens;
        return [...prefix, tokens[firstEntityIndex], { type: 'text', content: ' is here.' }];
    }

    const subjectStart = lead?.[0].length ?? 0;
    const subjectEnd = position?.index ?? text.replace(/[.!]\s*$/, '').length;
    const modifier = /,\s*(?:wielding|holding|wearing|carrying|riding|looking|entitled)\b/i.exec(text.slice(subjectStart, subjectEnd));
    const nameEnd = !lead && modifier ? subjectStart + modifier.index : subjectEnd;
    const fightStart = direct?.index ?? (position ? position.index + position[0].length : text.length);
    const opponent = fighting.exec(text.slice(fightStart));
    const targetStart = opponent ? fightStart + opponent.index + opponent[0].length : -1;
    const targetEnd = direct ? text.search(/\s+here[.!]?$/i) : text.length;
    const subject: Token[] = [];
    const target: Token[] = [];
    let offset = 0;
    for (const token of tokens) {
        const end = offset + token.content.length;
        if (end > subjectStart && offset < nameEnd) {
            subject.push({ ...token, content: token.content.slice(Math.max(0, subjectStart - offset), nameEnd - offset) });
        }
        if (targetStart >= 0 && end > targetStart && offset < targetEnd) {
            target.push({ ...token, content: token.content.slice(Math.max(0, targetStart - offset), targetEnd - offset) });
        }
        offset = end;
    }
    if (!subject.some(token => token.type === 'entity')) return tokens;
    if (lead && subject[0]?.type !== 'entity') {
        subject[0].content = subject[0].content.replace(/^\p{L}/u, letter => letter.toUpperCase());
    }
    const plural = /\bthere are\b/i.test(lead?.[0] ?? '') ||
        /^\s+(?:are|have|stand|lie|sit|rest|float|hang|wait)\b/i.test(position?.[0] ?? '') ||
        subject.filter(token => token.type === 'entity').length > 1;
    const compact: Token[] = [...subject, { type: 'text', content: ` ${plural ? 'are' : 'is'} here${target.length ? ' fighting ' : '.'}` }, ...target];
    if (direct && target.length) compact.push({ type: 'text', content: '.' });
    return compact;
}
