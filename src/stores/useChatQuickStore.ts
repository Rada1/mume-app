/** @file useChatQuickStore.ts - Remember the last chat channel and recipient per character. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ParleyState } from '../types/game';

type Destination = { command: Exclude<ParleyState['command'], 'none'>; target: string | null };

// --- Remembered chat destination ---
export const useChatQuickStore = create<{
    characters: Record<string, Destination>;
    remember: (character: string, destination: Destination) => void;
}>()(persist(set => ({
    characters: {},
    remember: (character, destination) => set(state => {
        const previous = state.characters[character];
        if (previous?.command === destination.command && previous.target === destination.target) return state;
        return { characters: { ...state.characters, [character]: destination } };
    }),
}), { name:'mume-chat-quick-v1', storage: createJSONStorage(() => ({
    getItem: key => { try { return localStorage.getItem(key); } catch { return null; } },
    setItem: (key, value) => { try { localStorage.setItem(key, value); } catch { /* Keep the destination for this session. */ } },
    removeItem: key => { try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ } },
})) }));
