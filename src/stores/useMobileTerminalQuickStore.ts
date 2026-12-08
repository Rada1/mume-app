import { safeJsonStorage } from './safeStorage';
/** @file useMobileTerminalQuickStore.ts — Character-scoped custom quick commands for the Mobile Terminal Strip. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface MobileTerminalQuickCommand {
    id: string;
    label: string;
    command: string;
}

interface MobileTerminalQuickState {
    characters: Record<string, MobileTerminalQuickCommand[]>;
    add: (character: string, command: string, label?: string) => void;
    remove: (character: string, id: string) => void;
}

// --- Persisted Quick Commands Store ---
export const useMobileTerminalQuickStore = create<MobileTerminalQuickState>()(
    persist(
        set => ({
            characters: {},
            add: (character, command, label) => {
                const trimmed = command.trim();
                if (!trimmed) return;
                const entry: MobileTerminalQuickCommand = {
                    id: `mtq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    label: (label || trimmed).trim(),
                    command: trimmed,
                };
                set(state => ({
                    characters: {
                        ...state.characters,
                        [character]: [...(state.characters[character] || []), entry],
                    },
                }));
            },
            remove: (character, id) =>
                set(state => ({
                    characters: {
                        ...state.characters,
                        [character]: (state.characters[character] || []).filter(item => item.id !== id),
                    },
                })),
        }),
        { name: 'mume-mobile-terminal-quick-v1', storage: safeJsonStorage },
    ),
);
