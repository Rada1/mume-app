/** @file promptVitalText.test.ts — Identifies player, opponent and buffer prompt health. */
import { expect, it } from 'vitest';
import { getPromptVitalValueRanges } from './promptVitalText';

// --- Logic Section ---
it('distinguishes the opponent and buffer in the original prompt', () => {
    const text = '*W HP:Healthy a guard:Fine an ally:Wounded>';
    expect(getPromptVitalValueRanges(text).map(range => [text.slice(range.start, range.end), range.vitalType])).toEqual([
        ['Healthy', 'health'], ['Fine', 'opponentHealth'], ['Wounded', 'bufferHealth'],
    ]);
});
