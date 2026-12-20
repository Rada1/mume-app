/** @file useDesktopTerminalSelection.ts — Resolve selected log targets for desktop tile previews and actions. */
import { useCallback } from 'react';
import type { CustomButton } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';
import { getMobileTerminalPointedTarget } from '../utils/mobileTerminalPointedTarget';
import { useTerminalTargetColor } from './useTerminalTargetColor';

// --- Logic Section ---
type DeckTile = MobileTerminalTile | SuggestedTerminalTile;
export const useDesktopTerminalSelection = (getTargets: (id: MobileTerminalTile['id'], button: CustomButton) => CommandActionTargetEntry[]) => {
    const { selected, selectedToken, selectedColor, colorFor } = useTerminalTargetColor();
    const resolve = useCallback((tile: DeckTile, command: CustomButton) =>
        getMobileTerminalPointedTarget(tile, command, getTargets(tile.id, command), selected), [getTargets, selected]);
    return { selected, keyword: selectedToken, color: selectedColor, colorFor, resolve };
};
