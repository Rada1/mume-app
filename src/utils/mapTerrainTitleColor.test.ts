/** @file mapTerrainTitleColor.test.ts — Terrain heading colors follow the map tileset. */
import { describe, expect, it } from 'vitest';
import { getMapSeason, getMapTerrainFeatureColor, getMapTerrainTitleColor } from './mapTerrainTitleColor';

// --- Logic Section ---
describe('room name map colors', () => {
    it('uses the classic tile background and map brightness', () => {
        expect(getMapTerrainTitleColor('water', 'classic', 'summer', 100)).toBe('#6eb2ed');
        expect(getMapTerrainTitleColor('water', 'classic', 'summer', 50)).toBe('#3795e6');
        expect(getMapTerrainTitleColor('~', 'classic', 'summer', 100)).toBe('#6eb2ed');
        expect(getMapTerrainTitleColor(null, 'classic', 'summer', 100)).toBeNull();
    });
    it('tracks the seasonal retro tile background and keeps shared-ground features as accents', () => {
        expect(getMapSeason('Astron', undefined, true)).toBe('spring');
        expect(getMapSeason('Astron', undefined, false)).toBe('summer');
        expect(getMapTerrainTitleColor('Field', 'retro', 'spring', 100)).toBe('#7edd8e');
        expect(getMapTerrainTitleColor('Field', 'retro', 'summer', 100)).toBe('#b7e278');
        expect(getMapTerrainTitleColor('Forest', 'retro', 'summer', 100)).toBe('#b7e278');
        expect(getMapTerrainTitleColor('Mountains', 'retro', 'summer', 100)).toBe('#b7e278');
        expect(getMapTerrainTitleColor('Road', 'retro', 'summer', 100)).toBe('#e1bf7a');
        expect(getMapTerrainFeatureColor('Field', 'retro', 'summer', 100)).toBeNull();
        expect(getMapTerrainFeatureColor('Forest', 'retro', 'summer', 100)).toBe('#7edd89');
        expect(getMapTerrainFeatureColor('Hills', 'retro', 'summer', 100)).toBe('#e6c774');
        expect(getMapTerrainFeatureColor('Mountains', 'retro', 'summer', 100)).toBe('#7ea7dd');
    });
    it('keeps retro building text a legible warm brown at both brightness limits', () => {
        expect(getMapTerrainTitleColor('Building', 'retro', 'summer', 50)).toBe('#e2843c');
        expect(getMapTerrainTitleColor('Building', 'retro', 'summer', 100)).toBe('#eaa671');
        expect(getMapTerrainTitleColor('Building', 'classic', 'summer', 100)).toBe('#d1d1d1');
    });
});
