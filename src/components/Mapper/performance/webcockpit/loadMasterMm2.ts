/** @file loadMasterMm2.ts - Worker-backed startup decoding with a local fallback. */
import { readMm2 } from './mm2';
import { mapDataToLegacyImport, type LegacyMapImport } from './mm2ImportAdapter';
import type { MapData } from './model';
import { buildMasterMapIndexes } from './masterMapIndexes';
import { uiPerformance } from '../../../../utils/uiPerformance';

// --- Logic Section ---
type DecodedMap = { canonicalMap: MapData; importedMap: LegacyMapImport; indexes: ReturnType<typeof buildMasterMapIndexes> };
export async function loadMasterMm2(buffer: ArrayBuffer): Promise<DecodedMap> {
    if (typeof Worker !== 'undefined') {
        try {
            return await new Promise<DecodedMap>((resolve, reject) => {
                const worker = new Worker(new URL('./masterMap.worker.ts', import.meta.url), { type: 'module' });
                const close = () => { clearTimeout(timeout); worker.terminate(); };
                const timeout = setTimeout(() => { close(); reject(new Error('Map worker timed out')); }, 30000);
                worker.onmessage = (event: MessageEvent<DecodedMap | { error: string }>) => {
                    close();
                    if ('error' in event.data) reject(new Error(event.data.error));
                    else resolve(event.data);
                };
                worker.onerror = () => { close(); reject(new Error('Map worker failed')); };
                try { worker.postMessage(buffer); }
                catch (error) { close(); reject(error); }
            });
        } catch (error) { console.warn('[Mapper] Worker decode unavailable:', error); }
    }
    const canonicalMap = await readMm2(new Uint8Array(buffer));
    const finish = uiPerformance.startWork('Master map adaptation fallback');
    try {
        const importedMap = mapDataToLegacyImport(canonicalMap);
        return { canonicalMap, importedMap, indexes: buildMasterMapIndexes(importedMap.rooms) };
    }
    finally { finish(); }
}
