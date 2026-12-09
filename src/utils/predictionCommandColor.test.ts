/** @file predictionCommandColor.test.ts - Contextual prediction action colors. */
import { expect, it } from 'vitest';
import { getPredictionCommandColor } from './predictionCommandColor';

// --- Action categories ---
it('colors health and object actions while leaving neutral actions white', () => {
 expect(getPredictionCommandColor('sug-food', 'drink water')).toBe('var(--ansi-bright-green, #44ff70)');
 expect(getPredictionCommandColor('sug-fill-water', 'pour water skin')).toBe('#c18b5b');
 expect(getPredictionCommandColor('sug-take', 'get all')).toBe('#c18b5b');
 expect(getPredictionCommandColor('sug-drain', 'drain corpse')).toBe('#c18b5b');
 expect(getPredictionCommandColor('sug-butcher', 'butcher corpse')).toBe('#c18b5b');
 expect(getPredictionCommandColor('sug-camp', 'camp')).toBe('#ffffff');
 expect(getPredictionCommandColor('sug-unknown', 'unrecognized')).toBe('#ffffff');
});
