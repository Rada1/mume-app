/** @file scoreVitalRanges.test.ts — Score values retain their vital type. */
import { expect, it } from 'vitest';
import { getScoreVitalRanges } from './scoreVitalRanges';

// --- Logic Section ---
it('finds score values with and without mana or regeneration', () => {
    const text = 'You have 191/191 (+5) hits, 80/100 (+2) mana, and 50/90 (+3) moves.';
    expect(getScoreVitalRanges(text).map(range => [text.slice(range.start, range.end), range.vitalType])).toEqual([
        ['191/191', 'health'], ['80/100', 'mana'], ['50/90', 'move'],
    ]);
    expect(getScoreVitalRanges('12(20) hits and 30(40) movement points.').map(range => range.vitalType))
        .toEqual(['health', 'move']);
});
