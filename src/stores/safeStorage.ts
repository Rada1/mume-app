/**
 * @file safeStorage.ts
 * @description localStorage wrapper for Zustand persist that never throws (e.g. QuotaExceededError).
 */
import { createJSONStorage, type StateStorage } from 'zustand/middleware';

// --- Logic Section ---
const warned = new Set<string>();

export const safeStateStorage: StateStorage = {
    getItem: (name) => {
        try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(name); } catch { return null; }
    },
    setItem: (name, value) => {
        try {
            if (typeof localStorage !== 'undefined') localStorage.setItem(name, value);
        } catch (error) {
            if (!warned.has(name)) {
                warned.add(name);
                console.warn(`[safeStorage] Could not persist "${name}":`, error);
            }
        }
    },
    removeItem: (name) => {
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(name); } catch { /* ignore */ }
    },
};

export const safeJsonStorage = createJSONStorage(() => safeStateStorage);
