/** @file masterMapIndexes.ts - Build startup indexes and fill missing zones off-thread. */
import type { CompactMapExit } from '../../mapperTypes';

// --- Logic Section ---
type MasterRoomRow = [number, number, number, unknown, Record<string, CompactMapExit>, string, string, unknown, unknown, string, ...unknown[]];
export function buildMasterMapIndexes(rooms: Record<string, readonly unknown[]>) {
    const data = rooms as Record<string, MasterRoomRow>;
    // --- Zone Name Propagation and Fallbacks ---
    // 1. Queue all rooms that have a valid, non-empty zone name
    const queue: string[] = [];
    for (const vnum in data) {
        const zone = data[vnum][9];
        if (zone && typeof zone === 'string' && zone.trim() !== '') {
            queue.push(vnum);
        }
    }

    // 2. Propagate zone names along exit connections (BFS)
    let head = 0;
    while (head < queue.length) {
        const curr = queue[head++];
        const currZone = data[curr][9];
        const exits = data[curr][4];
        if (!exits) continue;
        for (const dir in exits) {
            const exitObj = exits[dir];
            const target = exitObj && exitObj.target ? String(exitObj.target) : null;
            if (target && data[target]) {
                const targetZone = data[target][9];
                if (!targetZone || typeof targetZone !== 'string' || targetZone.trim() === '') {
                    data[target][9] = currZone;
                    queue.push(target);
                }
            }
        }
    }

    // 3. For any remaining empty zones, use a 3D geographic proximity
    // search (threshold 30 units). Bucket known rooms into 30-unit cells
    // first, so each room checks only adjacent cells instead of scanning
    // every known room (previously ~126 million comparisons at startup).
    const zoneCellSize = 30;
    const getZoneCellKey = (x: number, y: number, z: number) =>
        `${Math.floor(x / zoneCellSize)},${Math.floor(y / zoneCellSize)},${Math.floor(z / zoneCellSize)}`;
    const zoneCells: Record<string, { x: number; y: number; z: number; zone: string }[]> = {};
    for (const vnum in data) {
        const r = data[vnum];
        if (r[9] && typeof r[9] === 'string' && r[9].trim() !== '') {
            const room = { x: r[0], y: r[1], z: r[2] || 0, zone: r[9] };
            const cellKey = getZoneCellKey(room.x, room.y, room.z);
            (zoneCells[cellKey] ||= []).push(room);
        }
    }

    for (const vnum in data) {
        const r = data[vnum];
        if (!r[9] || typeof r[9] !== 'string' || r[9].trim() === '') {
            let minD = Infinity;
            let bestZone = '';
            const rx = r[0], ry = r[1], rz = r[2] || 0;
            const cellX = Math.floor(rx / zoneCellSize);
            const cellY = Math.floor(ry / zoneCellSize);
            const cellZ = Math.floor(rz / zoneCellSize);

            for (let dxCell = -1; dxCell <= 1; dxCell++) {
                for (let dyCell = -1; dyCell <= 1; dyCell++) {
                    for (let dzCell = -1; dzCell <= 1; dzCell++) {
                        const nearbyRooms = zoneCells[`${cellX + dxCell},${cellY + dyCell},${cellZ + dzCell}`];
                        if (!nearbyRooms) continue;
                        for (const kr of nearbyRooms) {
                            const dx = kr.x - rx;
                            const dy = kr.y - ry;
                            const dz = kr.z - rz;
                            const dist = dx * dx + dy * dy + dz * dz;
                            if (dist < minD) {
                                minD = dist;
                                bestZone = kr.zone;
                            }
                        }
                    }
                }
            }
            if (minD < 900) {
                r[9] = bestZone;
            } else {
                r[9] = 'Unknown Zone';
            }
        }
    }

    const index: Record<number, Record<string, string[]>> = {};
    const nIndex: Record<string, string[]> = {};
    const sIndex: Record<string, string> = {};
    const baseMapExits: Record<string, MasterRoomRow> = {};

    for (const vnum in data) {
        const rData = data[vnum], [x, y, z] = rData;
        const rName = rData[5];
        const floor = Math.round(z);
        if (!index[floor]) index[floor] = {};
        const bucketX = Math.floor(x / 5), bucketY = Math.floor(y / 5), key = `${bucketX},${bucketY}`;
        if (!index[floor][key]) index[floor][key] = [];
        index[floor][key].push(vnum);
        
        if (rName && typeof rName === 'string') { 
            if (!nIndex[rName]) nIndex[rName] = []; 
            nIndex[rName].push(vnum); 
        }
        baseMapExits[String(vnum)] = rData;
        
        const rServerId = rData[6];
        if (rServerId) {
            baseMapExits[String(rServerId)] = rData;
        }
    }
    for (const vnum in data) {
        const rServerId = data[vnum][6];
        if (rServerId && String(rServerId) !== '0') {
            sIndex[String(rServerId)] = vnum;
        }
    }
    return { index, nIndex, sIndex, baseMapExits };
}
