/** @file usePendingMoodStore.ts — Tracks a queued mood change while combat delays server confirmation. */
import { create } from 'zustand';

interface PendingMoodState {
    pendingMood: string | null;
    setPendingMood: (mood: string | null) => void;
    clearPendingMood: () => void;
}

const PENDING_MOOD_TIMEOUT_MS = 12000;
let pendingMoodTimer: ReturnType<typeof setTimeout> | null = null;

const clearTimer = () => {
    if (pendingMoodTimer !== null) {
        clearTimeout(pendingMoodTimer);
        pendingMoodTimer = null;
    }
};

// --- Store Section ---
export const usePendingMoodStore = create<PendingMoodState>((set) => ({
    pendingMood: null,
    setPendingMood: (mood) => {
        clearTimer();
        const normalized = mood ? mood.trim().toLowerCase() : null;
        if (!normalized) {
            set({ pendingMood: null });
            return;
        }
        set({ pendingMood: normalized });
        pendingMoodTimer = setTimeout(() => {
            pendingMoodTimer = null;
            set({ pendingMood: null });
        }, PENDING_MOOD_TIMEOUT_MS);
    },
    clearPendingMood: () => {
        clearTimer();
        set(state => (state.pendingMood === null ? state : { pendingMood: null }));
    },
}));
