/** @file terminalDeckEditor.ts - Resolve editable filter tiles and their saved bindings. */
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import type { SuggestedTerminalTile } from './mobileTerminalSuggested';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';
import { MOBILE_TERMINAL_DIRECTIONS } from './mobileTerminalDeck';
import type { TerminalBinding } from '../stores/useTerminalDeckEditorStore';

// --- Filter tile catalog ---
export const getEditableTerminalTiles = (fixed: SuggestedTerminalTile[], tiles: MobileTerminalTile[]): SuggestedTerminalTile[] => {
    const known = new Set(fixed.map(tile => tile.suggestedKey));
    const result = [...fixed];
    const abilities = tiles.filter(tile => tile.id === 'skills' || tile.id === 'spells').flatMap(tile => tile.commands);
    for (const command of abilities) {
        const group = getTerminalAbilityGroup(command);
        const key = `fixed-${group.id}`;
        if (known.has(key)) continue;
        const base = tiles.find(tile => tile.commands.includes(command));
        if (!base) continue;
        const commands = abilities.filter(item => getTerminalAbilityGroup(item).id === group.id);
        const swipes = Object.fromEntries(commands.slice(1, 9).map((item, index) => [MOBILE_TERMINAL_DIRECTIONS[index], item.command]));
        result.push({ ...base, commands, button: { ...base.button, command: command.command, swipeCommands: swipes },
            suggestedKey: key, suggestedLabel: group.label, suggestedAccent: group.color, suggestedCommand: command });
        known.add(key);
    }
    for (const tile of tiles) {
        const command = tile.commands.find(item => item.command === tile.button.command) || tile.commands[0];
        if (!command) continue;
        const key = `family-${tile.id}`;
        result.push({ ...tile, suggestedKey: key, suggestedLabel: tile.label, suggestedAccent: tile.accent, suggestedCommand: command });
    }
    return result;
};

export const applyTerminalBinding = (tile: SuggestedTerminalTile, binding?: TerminalBinding): SuggestedTerminalTile => {
    if (!binding) return tile;
    const center = tile.commands.find(command => command.command === binding.center);
    return { ...tile, button: { ...tile.button, command: binding.center, swipeCommands: binding.swipes },
        suggestedCommand: center || tile.suggestedCommand };
};

// --- Resolve each position independently, including replacements already used elsewhere. ---
export const resolveTerminalDeckSlots = (defaults: SuggestedTerminalTile[], options: SuggestedTerminalTile[], slots: Record<string | number, string> = {}): SuggestedTerminalTile[] => {
    const byKey = new Map(options.map(tile => [tile.suggestedKey, tile]));
    return defaults.map((tile, index) => byKey.get(slots[tile.suggestedKey] || slots[index] || tile.suggestedKey) || tile);
};
