/** @file compactRoomContents.test.ts — Compact listings preserve interactive room targets. */
import { expect, it } from 'vitest';
import type { EntityToken, Token } from '../types';
import { compactRoomContents } from './compactRoomContents';

// --- Room contents fixtures ---
const entity = (content: string, entityId: string): EntityToken => ({ type: 'entity', content, entityId });
const text = (content: string): Token => ({ type: 'text', content });
const display = (tokens: Token[]) => tokens.map(token => token.content).join('');

it('shortens descriptive occupant listings without a presence verb', () => {
    const innkeeper = entity('Barliman Butterbur', 'innkeeper');
    const tokens = compactRoomContents([innkeeper, text(', the innkeeper, offers you a room in his inn.')]);
    expect(display(tokens)).toBe('Barliman Butterbur is here.');
    expect(tokens[0]).toBe(innkeeper);
});

it('preserves the occupant and opponent while trimming posture and gear', () => {
    const ally = entity('Goraak', 'ally');
    const opponent = entity('an elven trader', 'npc');
    const tokens = compactRoomContents([
        ally, text(', wielding '), entity('a mattock', 'weapon'), text(', is standing here fighting '), opponent, text('.'),
    ]);
    expect(display(tokens)).toBe('Goraak is here fighting an elven trader.');
    expect(tokens.filter(token => token.type === 'entity')).toEqual([ally, opponent]);
});

it('keeps every object in a multi-item listing and uses a plural verb', () => {
    const knife = entity('knife', 'knife');
    const bottle = entity('bottle', 'bottle');
    const tokens = compactRoomContents([
        text('On the table, there are a '), knife, text(' and a '), bottle, text('.'),
    ]);
    expect(display(tokens)).toBe('A knife and a bottle are here.');
    expect(tokens.filter(token => token.type === 'entity')).toEqual([knife, bottle]);
});

it('shortens placement details for an object on the ground', () => {
    const cloak = entity('cloak', 'cloak');
    expect(display(compactRoomContents([text('A '), cloak, text(' lies on the ground (glows blue).')])))
        .toBe('A cloak is here.');
});
