/** @file masterMap.worker.ts - Decode and adapt the bundled map off the UI thread. */
import { readMm2 } from './mm2';
import { mapDataToLegacyImport } from './mm2ImportAdapter';
import { buildMasterMapIndexes } from './masterMapIndexes';

// --- Worker Logic ---
self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
    try {
        const canonicalMap = await readMm2(new Uint8Array(event.data));
        const importedMap = mapDataToLegacyImport(canonicalMap);
        const indexes = buildMasterMapIndexes(importedMap.rooms);
        self.postMessage({ canonicalMap, importedMap, indexes });
    } catch (error) {
        self.postMessage({ error: error instanceof Error ? error.message : String(error) });
    }
};
