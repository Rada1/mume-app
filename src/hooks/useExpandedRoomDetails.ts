/** @file useExpandedRoomDetails.ts — Active room information for the expanded map header. */
import { useActiveRoom } from '../stores/useActiveGameState';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useGame } from '../context/GameContext';
import { stripAnsiCodes } from '../utils/ansi';
import { formatZoneDisplayName } from '../utils/zoneName';
import { getMapSeason, getMapTerrainTitleColor } from '../utils/mapTerrainTitleColor';
import { toThemeLinkedColor } from '../utils/themeLinkedColors';
import { getTerrainLabel } from '../components/HUD/customPromptHelpers';

// --- Active room presentation ---
export function useExpandedRoomDetails() {
    const room = useActiveRoom();
    const { currentTerrain, gameTime } = useGame();
    const settings = useSettingsStore();
    const terrain = currentTerrain || room.terrain;
    const season = getMapSeason(gameTime?.month, gameTime?.season, settings.seasonalMapTiles);
    const color = toThemeLinkedColor((settings.roomNameMatchesMap && getMapTerrainTitleColor(terrain, settings.mapTileset, season, settings.mapBrightness)) || undefined, settings.theme)
        || toThemeLinkedColor(settings.roomColor, settings.theme)
        || '#22c55e';
    return {
        name: stripAnsiCodes(room.roomName || '').trim(),
        description: stripAnsiCodes(room.roomDesc || '').trim(),
        details: [getTerrainLabel(terrain), formatZoneDisplayName(stripAnsiCodes(room.roomZone || ''))].filter(Boolean).join(', '),
        color,
    };
}
