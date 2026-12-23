/** @file sensesRecoveryTokens.ts — Highlight selected words in game messages. */
import type { Token } from '../types';
import type React from 'react';
import { getTrackMessageRanges } from './trackMessageRanges';
import { classifyEventLineColor } from './eventLineColor';

// --- Logic Section ---
export function formatEmphasizedLogTokens(tokens: Token[], enemyColor?: string): Token[] {
    const text = tokens.map(token => token.content).join('');
    const match = /\bseems to have (recovered) (?:his|her|its|their|the) senses\b/i.exec(text);
    const drink = /^\s*You (drink) the (water)\.\s*$/i.exec(text);
    const interrupted = /^\s*Argh! You (cannot concentrate) any more\.\.\.\s*$/i.exec(text);
    const trackRanges = getTrackMessageRanges(text);
    const ranges: { start: number; end: number; recovery?: boolean; enemy?: boolean; door?: boolean }[] = trackRanges.map((range, index) => ({
        ...range, enemy: index === 0 && /^\*[^*]+\*$/.test(text.slice(range.start, range.end).trim())
    }));
    if (match) {
        const start = match.index + match[0].toLowerCase().indexOf('recovered');
        ranges.push({ start, end: start + 'recovered'.length, recovery: true });
    }
    if (interrupted) {
        const start = text.toLowerCase().indexOf('cannot concentrate');
        ranges.push({ start, end: start + 'cannot concentrate'.length });
    }
    if (drink) {
        const lower = text.toLowerCase();
        for (const word of ['drink', 'water']) {
            const start = lower.indexOf(word);
            ranges.push({ start, end: start + word.length });
        }
    }
    if (classifyEventLineColor(text) === 'door') {
        for (const word of text.matchAll(/\b(?:open(?:s|ed|ing)?|clos(?:e|es|ed|ing)|lock(?:s|ed|ing)?|unlock(?:s|ed|ing)?|blurs?|shatters?)\b/gi)) {
            ranges.push({ start: word.index, end: word.index + word[0].length, door: true });
        }
    }
    if (!ranges.length) return tokens;
    let offset = 0;
    return tokens.flatMap<Token>(token => {
        const tokenStart = offset;
        offset += token.content.length;
        const matching = ranges.filter(range => range.end > tokenStart && range.start < offset);
        if (token.type === 'entity' && matching.some(range => range.enemy)) {
            return [{ ...token, metadata: { ...token.metadata, extraClasses: [...(token.metadata?.extraClasses || []), 'track-enemy-word'],
                style: { ...token.metadata?.style, '--track-enemy-color': enemyColor } as React.CSSProperties } }];
        }
        if (token.type !== 'text' && token.type !== 'ansi') return [token];
        const proseClasses = trackRanges.length ? [...(token.classes || []), 'track-prose'] : token.classes;
        if (!matching.length) return trackRanges.length ? [{ ...token, classes: proseClasses }] : [token];
        const parts: Token[] = [];
        let cursor = 0;
        for (const range of matching) {
            const start = Math.max(0, range.start - tokenStart);
            const end = Math.min(token.content.length, range.end - tokenStart);
            if (start > cursor) parts.push({ ...token, content: token.content.slice(cursor, start), classes: proseClasses });
            parts.push({ ...token, content: token.content.slice(start, end), classes: [...(token.classes || []), ...(range.door ? ['door-action-word'] : ['log-emphasis-word']), ...(range.recovery ? ['senses-recovery-word'] : []), ...(range.enemy ? ['track-enemy-word'] : [])],
                ...(range.enemy && enemyColor ? { style: { ...token.style, '--track-enemy-color': enemyColor } as React.CSSProperties } : {}) });
            cursor = end;
        }
        if (cursor < token.content.length) parts.push({ ...token, content: token.content.slice(cursor), classes: proseClasses });
        return parts;
    });
}
