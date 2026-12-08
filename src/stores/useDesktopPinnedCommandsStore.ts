import { safeJsonStorage } from './safeStorage';
/** @file useDesktopPinnedCommandsStore.ts — Per-character pinned 1-click desktop commands. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// --- Logic Section ---
const DEFAULT_PINNED_COMMANDS = ['look', 'kill %n', 'flee'];
const MAX_PINNED_COMMANDS = 6;

const characterKey = (name?: string | null) => (name?.trim().toLowerCase() || 'guest');

interface DesktopPinnedCommandsState {
    byCharacter: Record<string, string[]>;
    togglePin: (characterName: string | null | undefined, command: string) => void;
    getPinned: (characterName: string | null | undefined) => string[];
}

export const useDesktopPinnedCommandsStore = create<DesktopPinnedCommandsState>()(
    persist(
        (set, get) => ({
            byCharacter: {},
            togglePin: (characterName, command) => {
                const key = characterKey(characterName);
                const current = get().byCharacter[key] ?? DEFAULT_PINNED_COMMANDS;
                const exists = current.includes(command);
                const next = exists
                    ? current.filter(item => item !== command)
                    : [...current.slice(-(MAX_PINNED_COMMANDS - 1)), command];
                set(state => ({
                    byCharacter: { ...state.byCharacter, [key]: next },
                }));
            },
            getPinned: (characterName) => {
                const key = characterKey(characterName);
                return get().byCharacter[key] ?? DEFAULT_PINNED_COMMANDS;
            },
        }),
        { name: 'mume-desktop-pinned-commands-v1', storage: safeJsonStorage }
    )
);
