/** @file mobileTerminalMagicKeys.ts - Saved portkeys for the mobile ability picker. */
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { TeleportTarget } from '../types';
import { getMagicKeyTargetSuggestions } from './commandSuggestionUtils';

// --- Target projection ---
export const getMobileTerminalMagicKeys = (keys: TeleportTarget[]): CommandActionTargetEntry[] =>
    getMagicKeyTargetSuggestions(keys).map(key => ({
        id: key.key, label: key.customLabel || key.label, keyword: key.value, context: key.value,
        category: 'cat-command-option', group: 'objects', scope: 'global',
    }));
