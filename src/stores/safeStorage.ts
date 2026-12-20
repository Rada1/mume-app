/**
 * @file safeStorage.ts
 * @description localStorage wrapper for Zustand persist that never throws (e.g. QuotaExceededError).
 */
import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { migrateMapSnapshots } from '../utils/storage/mapStorage';

// --- Logic Section ---
const warned = new Set<string>();
const pending = new Map<string, string>();
let recovery: Promise<void> | undefined;

function recoverStorage() {
    if (recovery || typeof indexedDB === 'undefined') return;
    recovery = migrateMapSnapshots().then(() => {
        for (const [key, value] of pending) {
            try { localStorage.setItem(key, value); pending.delete(key); } catch { /* Leave the latest value queued. */ }
        }
    }).catch(error => console.warn('[safeStorage] Could not free storage by migrating map data:', error))
        .finally(() => { recovery = undefined; });
}

export const safeStateStorage: StateStorage = {
    getItem: (name) => {
        try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(name); } catch { return null; }
    },
    setItem: (name, value) => {
        try {
            if (typeof localStorage !== 'undefined') { localStorage.setItem(name, value); pending.delete(name); }
        } catch (error) {
            pending.set(name, value);
            if (error instanceof DOMException && error.name === 'QuotaExceededError') recoverStorage();
            if (!warned.has(name)) {
                warned.add(name);
                console.warn(`[safeStorage] Could not persist "${name}":`, error);
            }
        }
    },
    removeItem: (name) => {
        pending.delete(name);
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(name); } catch { /* ignore */ }
    },
};

export const safeJsonStorage = createJSONStorage(() => safeStateStorage);
