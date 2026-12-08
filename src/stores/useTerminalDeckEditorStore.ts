import { safeJsonStorage } from './safeStorage';
/** @file useTerminalDeckEditorStore.ts - Character-specific suggested tile and swipe choices. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SwipeDirection } from '../types';

export type TerminalBinding = { center: string; swipes: Partial<Record<SwipeDirection, string>> };
type CharacterDeck = { slots: Record<string, string>; bindings: Record<string, TerminalBinding> };
// --- Persistent editor state ---
export const useTerminalDeckEditorStore = create<{
    characters: Record<string, CharacterDeck>;
    setSlot: (character: string, slotKey: string | number, key: string) => void;
    setBinding: (character: string, key: string, binding: TerminalBinding) => void;
}>()(persist(set => ({
    characters: {},
    setSlot: (character, slotKey, key) => set(state => ({ characters: { ...state.characters, [character]: {
        slots: { ...state.characters[character]?.slots, [String(slotKey)]: key }, bindings: state.characters[character]?.bindings || {}
    } } })),
    setBinding: (character, key, binding) => set(state => ({ characters: { ...state.characters, [character]: {
        slots: state.characters[character]?.slots || {}, bindings: { ...state.characters[character]?.bindings, [key]: binding }
    } } }))
}), { name: 'mume-terminal-deck-editor-v3', storage: safeJsonStorage }));
