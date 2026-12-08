/** @file locateLifeTargets.ts - Player and custom targets for Locate Life. */
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getOnlineCommunicationTargets } from './commandCommunication';

// --- Target choices ---
export const CUSTOM_LOCATE_LIFE_TARGET = 'locate-life-custom';
export const isLocateLifeCommand = (command: string): boolean =>
    /^(?:(?:cast|c)\s+['"]locate life['"]|locate life)(?:\s|$)/i.test(command.trim());

export const isRemotePlayerSpellCommand = (command: string): boolean =>
    /^(?:(?:cast|c)\s+['"](?:locate life|transfer|summon)['"]|(?:locate life|transfer|summon))(?:\s|$)/i.test(command.trim());

export const getLocateLifeTargets = (whoList: string[]): CommandActionTargetEntry[] => [
    { id: CUSTOM_LOCATE_LIFE_TARGET, label: 'Custom', keyword: '', context: '', category: 'cat-command-option', group: 'players', scope: 'global' },
    ...getOnlineCommunicationTargets(whoList),
];
