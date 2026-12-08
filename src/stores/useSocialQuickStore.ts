import { safeJsonStorage } from './safeStorage';
/** @file useSocialQuickStore.ts - Persist social swipe assignments by character. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type SocialDirection = 'up' | 'ne' | 'right' | 'se' | 'down' | 'sw' | 'left' | 'nw';
export type SocialBindings = Record<SocialDirection, string>;
export const DEFAULT_SOCIAL_BINDINGS: SocialBindings = {
    nw: 'raise hand', up: 'nod', ne: 'thank',
    left: 'smile', right: 'wave',
    sw: 'shake', down: 'point', se: 'apologise',
};

// --- Persisted Bindings ---
export const useSocialQuickStore = create<{
    characters: Record<string, Partial<SocialBindings>>;
    lastActions: Record<string, string>;
    assign: (character: string, direction: SocialDirection, command: string) => void;
    recordLastAction: (character: string, command: string) => void;
}>()(
    persist(set => ({
        characters: {},
        lastActions: {},
        assign: (character, direction, command) => set(state => ({
            characters: { ...state.characters, [character]: { ...state.characters[character], [direction]: command } }
        })),
        recordLastAction: (character, command) => set(state => (
            state.lastActions?.[character] === command
                ? state
                : { lastActions: { ...state.lastActions, [character]: command } }
        )),
    }), { name: 'mume-social-quick-v1', storage: safeJsonStorage, version: 1, migrate: persisted => {
        const state = persisted as { characters?: Record<string, Partial<SocialBindings>>; lastActions?: Record<string, string> };
        const oldDefaults: Partial<SocialBindings> = { nw: 'bow', sw: 'grin', down: 'no', se: 'laugh' };
        const characters = Object.fromEntries(Object.entries(state.characters || {}).map(([name, bindings]) => {
            const next = { ...bindings };
            for (const key of Object.keys(oldDefaults) as SocialDirection[]) if (next[key] === oldDefaults[key]) delete next[key];
            return [name, next];
        }));
        return { characters, lastActions: state.lastActions || {} };
    } })
);
