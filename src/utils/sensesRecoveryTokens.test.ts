/** @file sensesRecoveryTokens.test.ts — Emphasize only requested words in matching game lines. */
import { expect, it } from 'vitest';
import type { Token } from '../types';
import { formatEmphasizedLogTokens } from './sensesRecoveryTokens';

// --- Logic Section ---
it('marks door action words without marking ordinary sentences', () => {
    const input: Token[] = [{ type: 'text', content: 'You put all your weight against the staircase, trying to open it.' }];
    expect(formatEmphasizedLogTokens(input).filter(token => 'classes' in token && token.classes?.includes('door-action-word')).map(token => token.content)).toEqual(['open']);
    const split: Token[] = [{ type: 'text', content: 'The door is un' }, { type: 'ansi', content: 'locked from the other side.', style: {} }];
    expect(formatEmphasizedLogTokens(split).filter(token => 'classes' in token && token.classes?.includes('door-action-word')).map(token => token.content)).toEqual(['un', 'locked']);
    for (const [text, word] of [['The door seems to blur for a while.', 'blur'], ['The door shatters.', 'shatters']]) {
        const tokens: Token[] = [{ type: 'text', content: text }];
        expect(formatEmphasizedLogTokens(tokens).filter(token => 'classes' in token && token.classes?.includes('door-action-word')).map(token => token.content)).toEqual([word]);
    }
    const other: Token[] = [{ type: 'text', content: 'You open your eyes.' }];
    expect(formatEmphasizedLogTokens(other)).toBe(other);
});
it('highlights recovered across token boundaries and keeps the entity intact', () => {
    const input: Token[] = [
        { type: 'entity', content: 'The hardened ranger', entityId: 'ranger' },
        { type: 'text', content: ' seems to have reco' },
        { type: 'ansi', content: 'vered his senses.', style: { color: 'red' } }
    ];
    const result = formatEmphasizedLogTokens(input);
    expect(result.map(token => token.content).join('')).toBe('The hardened ranger seems to have recovered his senses.');
    expect(result.filter(token => 'classes' in token && token.classes?.includes('log-emphasis-word')).map(token => token.content)).toEqual(['reco', 'vered']);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('senses-recovery-word')).map(token => token.content)).toEqual(['reco', 'vered']);
    expect(result[0]).toBe(input[0]);
});
it('highlights only the concentration failure phrase', () => {
    const input: Token[] = [{ type: 'text', content: 'Argh! You cannot concentrate any more...' }];
    const result = formatEmphasizedLogTokens(input);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('log-emphasis-word')).map(token => token.content)).toEqual(['cannot concentrate']);
});
it('dims track prose and emphasizes creature, direction and age across tokens', () => {
    const input: Token[] = [
        { type: 'text', content: '- a faint track of a striped ' },
        { type: 'ansi', content: 'snake leading east done less than 7 hours ago', style: {} }
    ];
    const result = formatEmphasizedLogTokens(input);
    expect(result.map(token => token.content).join('')).toBe(input.map(token => token.content).join(''));
    expect(result.filter(token => 'classes' in token && token.classes?.includes('log-emphasis-word')).map(token => token.content)).toEqual(['striped ', 'snake', 'leading', 'east', '7 hours']);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('track-prose')).map(token => token.content)).toEqual(['- a faint track of a ', ' ', ' ', ' done less than ', ' ago']);
});
it.each([
    ['- a plain track of *an Elf* coming from the north done less than 2 hours ago', ['*an Elf*', 'coming from', 'north', '2 hours']],
    ['- two faint tracks of a black wolf leading north done less than 3 hours ago', ['black wolf', 'leading', 'north', '3 hours']],
    ['- two vague tracks of a lithe orc coming from the northeast done less than 1 hour ago', ['lithe orc', 'coming from', 'northeast', '1 hour']]
])('emphasizes only the details of %s', (text, expected) => {
    const input: Token[] = [{ type: 'text', content: text }];
    const result = formatEmphasizedLogTokens(input);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('log-emphasis-word')).map(token => token.content)).toEqual(expected);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('track-prose')).map(token => token.content).join('')).toContain('done less than');
});
it('leaves unrelated lines containing tracking terms unchanged', () => {
    const input: Token[] = [{ type: 'text', content: 'You follow a track of footprints leading east.' }];
    expect(formatEmphasizedLogTokens(input)).toBe(input);
});
it('marks only starred track subjects as enemies even when split into tokens', () => {
    const input: Token[] = [
        { type: 'text', content: '- a plain track of *a ' },
        { type: 'entity', content: 'Man', entityId: 'man', metadata: { category: 'cat-npc' } },
        { type: 'text', content: '* coming from the east done less than 6 hours ago' }
    ];
    const result = formatEmphasizedLogTokens(input, '#cc2233');
    expect(result.filter(token => token.type === 'text' && token.classes?.includes('track-enemy-word')).map(token => token.content)).toEqual(['*a ', '*']);
    const entity = result.find(token => token.type === 'entity');
    expect(entity?.type === 'entity' && entity.metadata?.extraClasses).toContain('track-enemy-word');
    const ordinary: Token[] = [{ type: 'text', content: '- a plain track of a Man leading east done less than 6 hours ago' }];
    expect(formatEmphasizedLogTokens(ordinary).some(token => token.type === 'text' && token.classes?.includes('track-enemy-word'))).toBe(false);
});
it('highlights drink and water only in the exact drinking message', () => {
    const input: Token[] = [{ type: 'text', content: 'You drink the water.' }];
    const result = formatEmphasizedLogTokens(input);
    expect(result.filter(token => 'classes' in token && token.classes?.includes('log-emphasis-word')).map(token => token.content)).toEqual(['drink', 'water']);
    const other: Token[] = [{ type: 'text', content: 'You drink the potion.' }];
    expect(formatEmphasizedLogTokens(other)).toBe(other);
});
