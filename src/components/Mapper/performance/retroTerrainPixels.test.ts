/**
 * @file Verifies procedural retro terrain pixel generation across all 15 MUME terrain ordinals.
 */
// --- Logic Section ---

import { describe, expect, it } from 'vitest';
import {
  RETRO_TERRAIN_LAYER_COUNT,
  RETRO_WALL_PAD_LAYER_COUNT,
  RETRO_WALL_PAD_LAYER_START,
  createRetroTerrainPixels,
  createRetroWallPadPixels,
} from './retroTerrainPixels';
import { RETRO_ROAD_LAYER_COUNT, createRetroRoadPixels } from './retroRoadPixels';

describe('createRetroTerrainPixels', () => {
  it('generates RGBA buffers for all 15 terrain ordinals', () => {
    const size = 32;
    for (let layer = 0; layer < RETRO_TERRAIN_LAYER_COUNT; layer++) {
      const pixels = createRetroTerrainPixels(layer, size);
      expect(pixels).toBeInstanceOf(Uint8Array);
      expect(pixels?.length).toBe(size * size * 4);
      expect(pixels?.[3]).toBe(255);
    }
  });

  it('returns null for out-of-range layers or non-positive sizes', () => {
    expect(createRetroTerrainPixels(-1, 32)).toBeNull();
    expect(createRetroTerrainPixels(RETRO_TERRAIN_LAYER_COUNT, 32)).toBeNull();
    expect(createRetroTerrainPixels(0, 0)).toBeNull();
  });

  it('generates directional wall-padding buffers for layers 96..103', () => {
    const size = 32;
    for (let i = 0; i < RETRO_WALL_PAD_LAYER_COUNT; i++) {
      const layer = RETRO_WALL_PAD_LAYER_START + i;
      const retro = createRetroWallPadPixels(layer, size, false);
      const classic = createRetroWallPadPixels(layer, size, true);
      expect(retro?.length).toBe(size * size * 4);
      expect(classic?.length).toBe(size * size * 4);
      expect(classic?.[3]).toBe(0);
    }
    expect(createRetroWallPadPixels(95, size, false)).toBeNull();
    expect(createRetroWallPadPixels(104, size, false)).toBeNull();
  });

  it('generates road and trail buffers for all 16 exit masks', () => {
    for (let mask = 0; mask < RETRO_ROAD_LAYER_COUNT; mask++) {
      const road = createRetroRoadPixels(mask, 32, false);
      const trail = createRetroRoadPixels(mask, 16, true);
      expect(road?.length).toBe(32 * 32 * 4);
      expect(road?.[3]).toBe(255);
      expect(trail?.length).toBe(16 * 16 * 4);
      expect(trail?.[3]).toBe(0);
    }
    expect(createRetroRoadPixels(-1, 32, false)).toBeNull();
    expect(createRetroRoadPixels(16, 32, false)).toBeNull();
  });

  it('produces distinct seasonal terrain and road buffers across all four seasons', () => {
    const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
    const fieldSignatures = seasons.map(season => {
      const terrain = createRetroTerrainPixels(3, 16, season);
      const road = createRetroRoadPixels(5, 16, false, season);
      expect(terrain?.length).toBe(16 * 16 * 4);
      expect(road?.length).toBe(16 * 16 * 4);
      return `${terrain?.[0]},${terrain?.[1]},${terrain?.[2]}`;
    });
    expect(new Set(fieldSignatures).size).toBe(4);
  });
});
