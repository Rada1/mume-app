/** @file useDesktopCommandPaletteStore.ts — Coordinates the unified left-anchored desktop command & suggestion panel. */
import { create } from 'zustand';
import type { MouseEvent } from 'react';
import type { CustomButton } from '../types';

export interface DesktopCommandRail {
    commands: readonly CustomButton[];
    choose: (button: CustomButton, event: MouseEvent<HTMLButtonElement>) => void;
}

interface DesktopCommandPaletteState {
    rail: DesktopCommandRail | null;
    setRail: (rail: DesktopCommandRail | null) => void;
    isSuggestionPopupOpen: boolean;
    setSuggestionPopupOpen: (open: boolean) => void;
}

// --- Store ---
export const useDesktopCommandPaletteStore = create<DesktopCommandPaletteState>(set => ({
    rail: null,
    setRail: rail => set(state => state.rail === rail ? state : { rail }),
    isSuggestionPopupOpen: false,
    setSuggestionPopupOpen: isSuggestionPopupOpen => set(state => (
        state.isSuggestionPopupOpen === isSuggestionPopupOpen ? state : { isSuggestionPopupOpen }
    )),
}));
