/** @file mobileTerminalPointedTarget.ts - Resolve the target used by a held terminal command. */
import type { CustomButton } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import type { SuggestedTerminalTile } from './mobileTerminalSuggested';
import type { SelectedTargetInfo } from '../stores/useUIStore';
import { isMobileCommandTargetless } from './mobileCommandTiles';
import { isCommandTreeOffensiveTargetAction } from './commandTreeCurrentTarget';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';

// --- Target selection ---
export function getMobileTerminalPointedTarget(tile: MobileTerminalTile | SuggestedTerminalTile, command: CustomButton,
    targets: CommandActionTargetEntry[], selected: SelectedTargetInfo | null) {
    if (isMobileCommandTargetless(command, tile.id)) return undefined;
    const isAbility = tile.id === 'skills' || tile.id === 'spells';
    const selectedInline = isAbility || isCommandTreeOffensiveTargetAction(command)
        ? findSelectedTerminalTarget(targets, selected) : undefined;
    if (selectedInline) return selectedInline;
    if (!('suggestedKey' in tile)) return undefined;
    const suggested = tile.suggestedKey.startsWith('sug-') || (['fixed-fight', 'fixed-damage'].includes(tile.suggestedKey)
        && isCommandTreeOffensiveTargetAction(command)) || (tile.suggestedKey === 'fixed-control'
        && getTerminalAbilityGroup(command).id === 'control') ? tile.suggestedTarget : undefined;
    const validSuggested = suggested ? findSelectedTerminalTarget(targets, suggested) : undefined;
    const isSuggestedCommand = tile.suggestedCommand.command === command.command;
    return !isAbility || isSuggestedCommand || (validSuggested?.scope !== 'self' && (getTerminalAbilityGroup(command).id === 'damage'
        || (['sug-control', 'fixed-control'].includes(tile.suggestedKey) && getTerminalAbilityGroup(command).id === 'control'))) ? validSuggested : undefined;
}

export function findSelectedTerminalTarget(targets: CommandActionTargetEntry[], selected: SelectedTargetInfo | null) {
    if (!selected) return undefined;
    const exact = targets.find(entry => entry.id === selected.id);
    if (exact) return exact;
    const wanted = [selected.context, selected.keyword, selected.displayName].filter((value): value is string => Boolean(value?.trim()))
        .map(value => value.trim().toLowerCase());
    const matches = targets.filter(entry => [entry.context, entry.keyword, entry.label].some(value => wanted.includes(value.trim().toLowerCase())));
    return matches.length === 1 ? matches[0] : undefined;
}
