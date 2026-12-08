/** @file commandDefaultTarget.ts — Execute a command against its valid current target. */
import type { MouseEvent } from 'react';
import type { CustomButton } from '../types';
import type { useCommandTreeController } from './useCommandTreeController';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { isCommandTreeObservation } from '../utils/commandTreeObservation';
import { executeCommandTreeObservation } from './useCommandTreeObservation';
import { isCommandTreeOffensiveTargetAction, usesCommandTargetChip } from '../utils/commandTreeCurrentTarget';
import { useAutomaticTargetStore } from '../stores/useAutomaticTargetStore';
import { getMobileTileTargetToken } from '../utils/mobileTileTargetToken';
import { isCurrentCommandTarget } from '../utils/currentCommandTarget';
import { canCommandAcceptTarget } from '../utils/commandTargetUtils';
import type { SelectedTargetInfo } from '../stores/useUIStore';
import { getInlineCategoryAxes } from '../utils/inlineCategoryAxes';
// --- Default Execution Section ---
export function executeUntargetedTransferCommand(controller: ReturnType<typeof useCommandTreeController>, button: CustomButton, event: MouseEvent) {
    // A short tap sends the verb; object/recipient selection belongs to the held cascade.
    controller.game.handleButtonClick({...button, command: button.command.trim().split(/\s+/)[0], actionType: 'command'}, event);
}

export function findSelectedCharacterTarget(targets: CommandActionTargetEntry[], selected?: SelectedTargetInfo | null) {
    if (!selected || !getInlineCategoryAxes(selected.category || selected.setId).isCharacter) return null;
    const names = [selected.context, selected.keyword, selected.displayName].filter((value): value is string => Boolean(value?.trim())).map(value => value.trim().toLowerCase());
    const characters = targets.filter(candidate => candidate.scope === 'room' && ['npcs', 'players', 'group'].includes(candidate.group));
    return characters.find(candidate => candidate.id === selected.id)
        || characters.find(candidate => [candidate.context, candidate.keyword, candidate.label].some(value => names.includes(value.trim().toLowerCase()))) || null;
}

export function getDefaultCommandTarget(controller: ReturnType<typeof useCommandTreeController>, targets: CommandActionTargetEntry[], button: CustomButton,
    preferredTarget?: SelectedTargetInfo | null) {
    if (controller.isHelpMode || controller.game?.gameState !== 'playing' || controller.game?.isSpectateMode) return null;
    if (preferredTarget && canCommandAcceptTarget(button.command)) {
        const selected = findSelectedCharacterTarget(targets, preferredTarget);
        if (selected) return selected;
    }
    if (!usesCommandTargetChip(button)) return null;
    const currentTarget = targets.find(candidate => isCurrentCommandTarget(candidate, controller.vitals?.target));
    if (currentTarget) return currentTarget;
    if (useAutomaticTargetStore.getState().enabled && isCommandTreeOffensiveTargetAction(button)) {
        return targets.find(candidate => candidate.scope === 'global') || null;
    }
    return null;
}
export function executeDefaultCommandTarget(controller: ReturnType<typeof useCommandTreeController>, button: CustomButton,
    targets: CommandActionTargetEntry[], event: MouseEvent, preferredTarget?: SelectedTargetInfo | null) {
    const entry = getDefaultCommandTarget(controller, targets, button, preferredTarget);
    if (!entry) return false;
    if (isCommandTreeObservation(button)) {
        executeCommandTreeObservation(controller, entry, button.command.split(' ')[0]);
    } else if (button.setId === 'trait-communication') {
        controller.communication.handleCommand(button.command.replace(/%n/g, getMobileTileTargetToken(entry)));
    } else {
        const isBashExit = entry.category === 'cat-exit' && /^bash\s+%n(?:\|exit)?$/i.test(button.command.trim());
        const commandButton = isBashExit
            ? {...button, command:button.command.replace(/%n(?:\|exit)?/i, 'exit %n')}
            : button;
        const context = isBashExit ? entry.context.replace(/^exit\s+/i, '').trim() || entry.keyword : getMobileTileTargetToken({ ...entry, parentNoun: undefined });
        controller.game.handleButtonClick(commandButton, event, context, undefined, entry.parentNoun);
    }
    return true;
}
