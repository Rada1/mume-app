/** @file exitTerrainColors.test.ts — Destination colors use the originating room's map links. */
import { describe, expect, it } from 'vitest';
import { getExitTerrainColors } from './exitTerrainColors';
import { getMapTerrainTitleColor } from './mapTerrainTitleColor';
import type { MapperPreloadedRoom } from '../types/mapperRoomTracking';

// --- Logic Section ---
describe('exit terrain colors', () => {
    const map: Record<string, MapperPreloadedRoom> = {
        '10': [0, 0, 0, 'Field', { n: '11', east: '12', s: '13', w: { targets: ['11', '12'] } }],
        '11': [0, 1, 0, 'Forest'],
        '12': [1, 0, 0, 'Water'],
        '13': [0, -1, 0, 'unknown']
    };
    it('resolves each known destination and skips unknown or ambiguous exits', () => {
        expect(getExitTerrainColors(100, {}, map, { '100': 'm_10' }, 'classic', 'summer', 100)).toEqual({
            n: getMapTerrainTitleColor('Forest', 'classic', 'summer', 100),
            e: getMapTerrainTitleColor('Water', 'classic', 'summer', 100)
        });
    });
    it('does not guess when the source room is unknown', () => {
        expect(getExitTerrainColors(101, {}, map, {}, 'classic', 'summer', 100)).toEqual({});
    });
    it('uses the same deeper building color for destination exits', () => {
        const buildingMap: Record<string, MapperPreloadedRoom> = {
            '10': [0, 0, 0, 'Field', { n: '11' }], '11': [0, 1, 0, 'Building']
        };
        expect(getExitTerrainColors(100, {}, buildingMap, { '100': '10' }, 'retro', 'summer', 50)).toEqual({ n: '#e2843c' });
    });
});
