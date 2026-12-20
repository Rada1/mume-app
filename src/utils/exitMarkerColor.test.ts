/** @file exitMarkerColor.test.ts — Exit route markers follow map palette and brightness. */
import { expect, it } from 'vitest';
import { getExitMarkerColors } from './exitMarkerColor';
import { getMapTerrainTitleColor } from './mapTerrainTitleColor';

// --- Logic Section ---
it('uses the retro road and trail fill for the current season and brightness', () => {
    expect(getExitMarkerColors('retro', 'summer', 100)).toEqual({ '-': '#c2a66e', '=': '#c2a66e', '(': '#f97316', '[': '#f97316', '~': getMapTerrainTitleColor('Water', 'retro', 'summer', 100) });
    expect(getExitMarkerColors('retro', 'winter', 50)).toEqual({ '-': '#666b71', '=': '#666b71', '(': '#f97316', '[': '#f97316', '~': getMapTerrainTitleColor('Water', 'retro', 'winter', 50) });
});
