/** @file useTerminalTargetColor.ts — Shared inline target color resolution for terminal deck and movement pad previews. */
import { useCallback } from 'react';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { useUIStore } from '../stores/useUIStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { getInlineGlowColor } from '../utils/inlineActionModel';
import { findSelectedTerminalTarget } from '../utils/mobileTerminalPointedTarget';
import { getMobileTileTargetToken } from '../utils/mobileTileTargetToken';

// --- Logic Section ---
export const useTerminalTargetColor = () => {
    const selected = useUIStore(state => state.selectedTarget);
    const categories = useSettingsStore(state => state.inlineCategories);
    const theme = useSettingsStore(state => state.theme);
    const npc = useSettingsStore(state => state.npcColor);
    const enemy = useSettingsStore(state => state.enemyColor);
    const player = useSettingsStore(state => state.playerColor);
    const neutral = useSettingsStore(state => state.neutralColor);
    const object = useSettingsStore(state => state.objectColor);

    const colorFor = useCallback((target: CommandActionTargetEntry) => {
        if (selected && findSelectedTerminalTarget([target], selected)) {
            return selected.accentColor
                || getInlineGlowColor(selected.category || target.category, categories, { npc, enemy, player, ally: player, neutral, object }, theme)
                || undefined;
        }
        return getInlineGlowColor(target.category, categories, { npc, enemy, player, ally: player, neutral, object }, theme) || undefined;
    }, [selected, categories, npc, enemy, player, neutral, object, theme]);

    const selectedToken = selected
        ? getMobileTileTargetToken({
            id: selected.id,
            label: selected.displayName || '',
            keyword: selected.keyword || '',
            context: selected.context || selected.keyword || selected.displayName || '',
            category: selected.category || '',
            group: 'objects',
            scope: 'room',
            parentNoun: selected.parentNoun,
        })
        : '';

    const selectedColor = selected?.accentColor
        || (selected ? getInlineGlowColor(selected.category || selected.setId, categories, { npc, enemy, player, ally: player, neutral, object }, theme) : undefined)
        || undefined;

    return { selected, selectedToken, selectedColor, colorFor };
};
