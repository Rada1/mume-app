/** @file roomFightingTokens.test.ts — Room occupant combat status keeps only the action highlighted. */
import { expect, it } from 'vitest';
import type { Token } from '../types';
import { formatRoomFightingTokens } from './roomFightingTokens';

// --- Logic Section ---
it('neutralizes surrounding server color and highlights fighting across token boundaries', () => {
    const entity: Token = { type: 'entity', entityId: 'orc', content: 'Morgundul orc-guard', metadata: { category: 'cat-npc' } };
    const tokens: Token[] = [
        { type: 'ansi', content: 'A ', style: { color: 'red' } }, entity,
        { type: 'ansi', content: ', wielding a longspear, is here fight', style: { color: 'red' } },
        { type: 'text', content: 'ing YOU.', style: { color: 'red' } },
    ];
    const result = formatRoomFightingTokens(tokens);
    expect(result.map(token => token.content).join('')).toBe(tokens.map(token => token.content).join(''));
    expect(result.filter(token => (token.type === 'text' || token.type === 'ansi') && token.classes?.includes('room-fighting-indicator')).map(token => token.content).join('')).toBe('fighting');
    expect(result.filter(token => token.type === 'text' || token.type === 'ansi').every(token => !token.style?.color)).toBe(true);
    expect(result).toContain(entity);
});

it('leaves unrelated messages and ordinary room occupants unchanged', () => {
    const ordinary: Token[] = [{ type: 'text', content: 'You are fighting for your life.' }];
    expect(formatRoomFightingTokens(ordinary)).toBe(ordinary);
    const other: Token[] = [{ type: 'entity', entityId: 'orc', content: 'orc' }, { type: 'text', content: ' is here fighting a troll.' }];
    expect(formatRoomFightingTokens(other)).toBe(other);
});
