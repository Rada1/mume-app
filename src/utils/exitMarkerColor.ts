/** @file exitMarkerColor.ts — Map road, door and water colors for exit markers. */
import type { MapSeason, MapTileset } from '../components/Mapper/performance/protocol';
import { RETRO_SEASON_PALETTES } from '../components/Mapper/performance/retroSeasonPalettes';
import { PATH_COLOR_DARK, ROAD_COLOR_DARK } from '../components/Mapper/mapperUtils';
import { FAST_MAP_DOOR_COLOR_HEX } from '../components/Mapper/performance/fastMapStyle';
import { getMapTerrainTitleColor } from './mapTerrainTitleColor';

// --- Logic Section ---
export function getExitMarkerColors(tileset: MapTileset, season: MapSeason, brightness: number): Record<string, string> {
    const scale = Math.max(50, Math.min(100, brightness)) / 100;
    const mapColor = (hex: string) => `#${[1, 3, 5].map(index =>
        Math.round(parseInt(hex.slice(index, index + 2), 16) * scale).toString(16).padStart(2, '0')).join('')}`;
    const road = tileset === 'retro' ? RETRO_SEASON_PALETTES[season].roadFill : ROAD_COLOR_DARK;
    const trail = tileset === 'retro' ? RETRO_SEASON_PALETTES[season].roadFill : PATH_COLOR_DARK;
    return { '=': mapColor(road), '-': mapColor(trail), '(': FAST_MAP_DOOR_COLOR_HEX, '[': FAST_MAP_DOOR_COLOR_HEX,
        '~': getMapTerrainTitleColor('Water', tileset, season, brightness) || '#0089ff' };
}
