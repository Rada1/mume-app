/** @file useMapPersistence.ts — Load and save room snapshots without exhausting localStorage. */
import { useEffect, useState } from 'react';
import { MapperRoom, MapperMarker } from '../mapperTypes';
import { perfMonitor } from '../../../utils/perfMonitor';
import { withoutDeletedMapMarkers } from '../../../utils/deletedMapMarkers';
import { loadMapSnapshot, saveMapSnapshot } from '../../../utils/storage/mapStorage';

interface UseMapPersistenceProps {
    characterName: string | null;
    rooms: Record<string, MapperRoom>;
    setRooms: React.Dispatch<React.SetStateAction<Record<string, MapperRoom>>>;
    markers: Record<string, MapperMarker>;
    setMarkers: React.Dispatch<React.SetStateAction<Record<string, MapperMarker>>>;
    exploredVnums: Set<string>;
    setExploredVnums: React.Dispatch<React.SetStateAction<Set<string>>>;
    exploredMarkers: Set<string>;
    setExploredMarkers: React.Dispatch<React.SetStateAction<Set<string>>>;
    currentRoomId: string | null;
    setCurrentRoomId: React.Dispatch<React.SetStateAction<string | null>>;
    currentRoomIdRef: React.MutableRefObject<string | null>;
    cameraRef?: React.MutableRefObject<{ x: number; y: number; zoom: number }>;
    allowPersistence: boolean;
    unveilMap: boolean;
}

export const useMapPersistence = ({
    characterName,
    rooms, setRooms,
    markers, setMarkers,
    exploredVnums, setExploredVnums,
    exploredMarkers, setExploredMarkers,
    currentRoomId, setCurrentRoomId,
    currentRoomIdRef,
    cameraRef,
    allowPersistence,
    unveilMap
}: UseMapPersistenceProps) => {
    const memoizedName = (characterName || 'default').replace(/^\{FULLNAME:/i, '').replace(/\}$/, '').toLowerCase();
    const storageKey = `mume_mapper_data_${memoizedName}`;
    const markerStorageKey = `mume_mapper_markers_${memoizedName}`;
    const posStorageKey = `mume_mapper_pos_${memoizedName}`;
    const [loadedKey, setLoadedKey] = useState<string | null>(null);

    // Persistence Loading
    useEffect(() => {
        let cancelled = false;
        const savedRooms = localStorage.getItem(storageKey);
        const loadRooms = async () => {
            try {
                const data = savedRooms ?? await loadMapSnapshot(storageKey);
                if (!cancelled && data) setRooms(JSON.parse(data));
            } catch (error) {
                console.warn('[MapperPersistence] Failed to load map data:', error);
            } finally {
                if (!cancelled) setLoadedKey(storageKey);
            }
        };
        if (typeof indexedDB === 'undefined') {
            if (savedRooms) try { setRooms(JSON.parse(savedRooms)); } catch { /* Keep current rooms. */ }
            setLoadedKey(storageKey);
        } else void loadRooms();
        const savedMarkers = localStorage.getItem(markerStorageKey);
        if (savedMarkers) try { setMarkers(withoutDeletedMapMarkers(JSON.parse(savedMarkers))); } catch (e) { }
        const savedPos = localStorage.getItem(posStorageKey) || localStorage.getItem('mume_mapper_last_pos_global');
        if (savedPos) {
            try {
                const { roomId, camX, camY, zoom } = JSON.parse(savedPos);
                if (roomId) { setCurrentRoomId(roomId); currentRoomIdRef.current = roomId; }
                if (cameraRef && cameraRef.current) {
                    if (camX !== undefined) cameraRef.current.x = camX;
                    if (camY !== undefined) cameraRef.current.y = camY;
                    if (zoom !== undefined) {
                        cameraRef.current.zoom = zoom;
                        (cameraRef.current as any).targetZoom = zoom;
                    }
                }
            } catch (e) { }
        } else {
            // Default to center of world (0,0) if never saved
            if (cameraRef && cameraRef.current) {
                cameraRef.current.x = -400; // Offset a bit to show Bree area usually
                cameraRef.current.y = -400;
                cameraRef.current.zoom = 1.0;
                (cameraRef.current as any).targetZoom = 1.0;
            }
        }
        return () => { cancelled = true; };
    }, [storageKey, markerStorageKey, posStorageKey, setRooms, setMarkers, setCurrentRoomId, currentRoomIdRef, cameraRef]);

    // Persistence Saving - Debounced for performance and to prevent infinite loops
    useEffect(() => {
        if (!allowPersistence || loadedKey !== storageKey) return;

        const saveFullData = () => {
            try {
                const t0 = performance.now();
                const roomsJson = JSON.stringify(rooms);
                if (typeof indexedDB === 'undefined') localStorage.setItem(storageKey, roomsJson);
                else void saveMapSnapshot(storageKey, roomsJson).catch(error => {
                    try { localStorage.setItem(storageKey, roomsJson); }
                    catch { console.warn('[MapperPersistence] Failed to save full map data:', error); }
                });
                localStorage.setItem(markerStorageKey, JSON.stringify(markers));
                localStorage.setItem('mume_mapper_explored', JSON.stringify(Array.from(exploredVnums)));
                localStorage.setItem('mume_mapper_explored_markers_v2', JSON.stringify(Array.from(exploredMarkers)));
                localStorage.setItem('mume_mapper_unveil', String(unveilMap));
                perfMonitor.recordSave('full', performance.now() - t0, roomsJson.length, Object.keys(rooms).length);
            } catch (e) {
                console.warn('[MapperPersistence] Failed to save full map data (likely storage full):', e);
            }
        };

        const savePosData = () => {
            try {
                const t0 = performance.now();
                const posData = JSON.stringify({
                    roomId: currentRoomId,
                    camX: cameraRef?.current?.x,
                    camY: cameraRef?.current?.y,
                    zoom: cameraRef?.current?.zoom
                });
                localStorage.setItem(posStorageKey, posData);
                // Save to a global key for auto-loading before character login
                localStorage.setItem('mume_mapper_last_pos_global', posData);
                perfMonitor.recordSave('pos', performance.now() - t0, posData.length, Object.keys(rooms).length);
            } catch (e) {
                // Ignore position save failures
            }
        };

        // Debounce full data save (2s) - this is the expensive one
        const fullDataTimer = setTimeout(saveFullData, 2000);
        
        // Slightly faster save for position (500ms)
        const posDataTimer = setTimeout(savePosData, 500);

        return () => {
            clearTimeout(fullDataTimer);
            clearTimeout(posDataTimer);
        };
    }, [rooms, markers, exploredVnums, exploredMarkers, currentRoomId, allowPersistence, loadedKey, storageKey, markerStorageKey, posStorageKey, unveilMap, cameraRef]);

    return { storageKey };
};
