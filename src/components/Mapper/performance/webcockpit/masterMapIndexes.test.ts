/** @file masterMapIndexes.test.ts - Startup index and zone propagation compatibility. */
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadMasterMm2 } from './loadMasterMm2';
import { buildMasterMapIndexes } from './masterMapIndexes';

// --- Regression Section ---
it('propagates zones and keeps server and internal index rows identical', () => {
    const rooms = {
        '1': [0, 0, 0, 1, { e: { target: '2' } }, 'Road', '123', [], [], 'Bree'],
        '2': [1, 0, 0, 1, {}, 'Road', '124', [], [], ''],
        '3': [2, 0, 0, 1, {}, 'Field', '', [], [], ''],
        '4': [1000, 0, 0, 1, {}, 'Far', '', [], [], ''],
    };
    const result = buildMasterMapIndexes(rooms);
    expect(rooms['2'][9]).toBe('Bree');
    expect(rooms['3'][9]).toBe('Bree');
    expect(rooms['4'][9]).toBe('Unknown Zone');
    expect(result.nIndex.Road).toEqual(['1', '2']);
    expect(result.sIndex['123']).toBe('1');
    expect(result.baseMapExits['123']).toBe(rooms['1']);
    expect(result.index[0]['0,0']).toEqual(['1', '2', '3']);
});

it('loads the bundled map and preserves indexed row identity across structured cloning', async () => {
    const bytes = readFileSync('public/nazgum-latest.mm2');
    const result = await loadMasterMm2(Uint8Array.from(bytes).buffer);
    expect(result.canonicalMap.roomCount).toBeGreaterThan(29000);
    const cloned = structuredClone(result);
    const first = Object.keys(cloned.importedMap.rooms)[0];
    expect(cloned.indexes.baseMapExits[first]).toBe(cloned.importedMap.rooms[first]);
    expect(cloned.canonicalMap.byServerId).toBeInstanceOf(Map);
}, 20000);
