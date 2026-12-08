/** @file movementPadSwipeCommands.ts - Commands in the movement and observation grids. */
import type { SwipeDirection, CustomButton } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { normalizeExitKey } from './gmcpExitUtils';

// --- Spatial grid commands ---
export const DIRECTION_GRID_VERBS = ['open', 'look', 'unlock', 'knock', 'scout', 'pick', 'close', 'watch', 'lock'];
const SLOT_INDEX: Record<SwipeDirection, number> = { nw: 0, up: 1, ne: 2, left: 3, right: 5, sw: 6, down: 7, se: 8 };
const VIEW_COMMANDS: Record<SwipeDirection, string> = { nw: 'flush quick', up: 'examine', ne: 'search', left: 'consider', right: 'watch', sw: 'track', down: 'scout', se: 'reveal quick' };

export const getMovementPadSwipeCommand = (cell: string, swipe: SwipeDirection, entries: CommandActionTargetEntry[], doorButtons: CustomButton[]): string | null => {
    if (cell === 'look') return VIEW_COMMANDS[swipe];
    if (cell === 'flee') return swipe === 'up' ? 'disengage' : swipe === 'right' ? 'escape' : null;
    if (cell === 'follow') return swipe === 'down' ? 'pursue' : null;
    if (!['n', 's', 'e', 'w', 'u', 'd'].includes(cell)) return null;
    const verb = DIRECTION_GRID_VERBS[SLOT_INDEX[swipe]];
    const exit = entries.find(entry => entry.category === 'cat-exit' && normalizeExitKey(entry.keyword || entry.context.replace(/^exit\s+/i, '')) === cell);
    if (verb === 'look') return `look ${cell}`;
    if (verb === 'scout' || verb === 'watch') return exit ? `${verb} ${cell}` : null;
    if (!exit?.hasDoor || !doorButtons.some(button => button.command.trim().split(/\s+/)[0]?.toLowerCase() === verb)) return null;
    return `${verb} exit ${cell}`;
};
