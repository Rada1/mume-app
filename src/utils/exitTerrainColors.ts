/** @file exitTerrainColors.ts — Resolve known exit destinations to map terrain colors. */
import type { MapperRoom } from '../components/Mapper/mapperTypes';
import type { MapperPreloadedRoom, MapperPreloadedExit } from '../types/mapperRoomTracking';
import type { MapSeason, MapTileset } from '../components/Mapper/performance/protocol';
import { getExitTargetId } from '../components/Mapper/mapperUtils';
import { normalizeExitKey } from './gmcpExitUtils';
import { getMapTerrainTitleColor } from './mapTerrainTitleColor';

// --- Logic Section ---
export function getExitTerrainColors(sourceRoomNum: number, rooms: Record<string, MapperRoom>,
    preloaded: Record<string, MapperPreloadedRoom>, serverIds: Record<string, string>,
    tileset: MapTileset, season: MapSeason, brightness: number): Record<string, string> {
    const sourceId = serverIds[String(sourceRoomNum)] || Object.values(rooms).find(room => room.gmcpId === sourceRoomNum)?.id;
    if (!sourceId) return {};
    const raw = String(sourceId).replace(/^m_/, '');
    const source = rooms[String(sourceId)] || rooms[`m_${raw}`] || rooms[raw];
    const exits = { ...source?.exits, ...preloaded[raw]?.[4] };
    const colors: Record<string, string> = {};
    for (const [direction, exit] of Object.entries(exits)) {
        const value = exit as MapperPreloadedExit;
        if (typeof value === 'object' && value && value.targets && value.targets.length !== 1) continue;
        const target = (typeof value === 'object' && value && value.targets?.[0]) || getExitTargetId(value);
        if (!target) continue;
        const targetRaw = String(target).replace(/^m_/, '');
        const internal = String(preloaded[targetRaw] ? targetRaw : serverIds[targetRaw] || targetRaw).replace(/^m_/, '');
        const room = rooms[`m_${internal}`] || rooms[internal];
        const terrain = room?.terrain || preloaded[internal]?.[3];
        const color = getMapTerrainTitleColor(terrain === undefined ? null : String(terrain), tileset, season, brightness);
        if (color) colors[normalizeExitKey(direction)] = color;
    }
    return colors;
}
