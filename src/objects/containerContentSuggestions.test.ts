/** @file containerContentSuggestions.test.ts — Duplicate grouping and pluralization for container popovers. */
import { describe, expect, it } from 'vitest';
import type { DrawerLine } from '../types';
import { formatGroupedContainerItemLabel, getContainerContentSuggestions } from './containerContentSuggestions';

// --- Grouping and Pluralization ---
const line = (id: string, text: string): DrawerLine => ({ id, text, html: text, isItem: true });

describe('containerContentSuggestions', () => {
    it('groups duplicate items into counted plural labels while preserving accurate MUME selectors', () => {
        const result = getContainerContentSuggestions([
            line('r1', 'a rusty long sword'),
            line('s1', 'a long sword'),
            line('s2', 'a long sword'),
            line('t1', 'a torch (lit)'),
            line('t2', 'a torch (lit)'),
        ]);

        expect(result).toHaveLength(3);
        expect(result[0]).toMatchObject({ label: 'a rusty long sword', value: '1.sword' });
        expect(result[0].count).toBeUndefined();
        expect(result[1]).toMatchObject({ label: '2 long swords', value: '2.sword', count: 2 });
        expect(result[2]).toMatchObject({ label: '2 torches (lit)', value: '1.torch', count: 2 });
    });

    it('pluralizes irregular nouns, "of" phrases, and already-plural "some" items cleanly', () => {
        expect(formatGroupedContainerItemLabel('a long sword', 2)).toBe('2 long swords');
        expect(formatGroupedContainerItemLabel('a loaf of lembas bread', 3)).toBe('3 loaves of lembas bread');
        expect(formatGroupedContainerItemLabel('a steel knife', 2)).toBe('2 steel knives');
        expect(formatGroupedContainerItemLabel('some rations', 2)).toBe('2 rations');
        expect(formatGroupedContainerItemLabel('a long sword', 1)).toBe('a long sword');
    });
});
