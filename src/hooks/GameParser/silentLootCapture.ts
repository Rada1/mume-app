/** @file silentLootCapture.ts — Hide background loot and popover inspection snapshots while preserving live game messages. */

const SILENT_HIDDEN_CAPTURE_TYPES = new Set([
 'inventory',
 'equipment',
 'container',
 'examine',
 'consider',
 'board_read',
 'mail_read',
 'mail_list',
]);

// --- Response visibility ---
export const shouldHideSilentLootCapture = ({activeType, expectedType, activeSilent, pendingSilent,
 isSnoop, isPrompt, isLive, isCommunication, isEnvironment}: {
 activeType: string; expectedType: string; activeSilent: boolean; pendingSilent: boolean;
 isSnoop: boolean; isPrompt: boolean; isLive: boolean; isCommunication: boolean; isEnvironment: boolean;
}): boolean => {
 if (isSnoop || isPrompt || isLive || isCommunication || isEnvironment) return false;
 return (activeSilent && SILENT_HIDDEN_CAPTURE_TYPES.has(activeType))
  || (pendingSilent && SILENT_HIDDEN_CAPTURE_TYPES.has(expectedType));
};
