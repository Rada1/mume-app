/** @file promptBufferTokens.test.ts - Prompt buffer identity and classification. */
import { describe, expect, it } from 'vitest';
import { markPromptBuffer } from './promptBufferTokens';
import type { Token } from '../types';

// --- Buffer matching ---
describe('prompt buffer', () => {
    const text = 'HP:Fine Mana:Warm a tree-snake:Fine Galenion:Fine>';
    it.each([{ type: 'ally', expected: 'cat-ally' }, { type: 'npc', expected: 'cat-npc' }])('marks a $type using the room classification', ({ type, expected }) => {
        const tokens: Token[] = [{type: 'text', content: text.slice(0, 39)}, {type: 'ansi', content: text.slice(39)}];
        const result = markPromptBuffer(tokens, 'Galenion', 'a tree-snake', [{id: 7, name: 'Galenion', type}]);
        expect(result.map(token => token.content).join('')).toBe(text);
        expect(result.find(token => token.type === 'entity')).toMatchObject({content:'Galenion', metadata:{category:expected, action:'menu'}});
    });
    it('does not guess when the occupant is unknown', () => {
        const tokens: Token[] = [{ type:'text', content:text }];
        expect(markPromptBuffer(tokens, 'Galenion', 'a tree-snake', [])).toBe(tokens);
    });
});
