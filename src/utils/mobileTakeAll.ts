/** @file mobileTakeAll.ts - Commands for a quick sweep of visible room loot. */
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { isTerminalLootTarget } from './mobileTerminalSuggested';

// --- Room loot sweep ---
export const getMobileTakeAllCommands = (entries: CommandActionTargetEntry[]): string[] => {
 const objects = entries.filter(entry => isTerminalLootTarget(entry, 'take'));
 if (!objects.length) return [];
 const isCorpse = (entry: CommandActionTargetEntry) => isTerminalLootTarget(entry, 'loot');
 const isChest = (entry: CommandActionTargetEntry) => /\bchest\b/i.test(`${entry.label} ${entry.keyword}`);
 const corpses = objects.some(isCorpse);
 const ground = objects.some(entry => !isCorpse(entry) && !isChest(entry));
 const chests = objects.filter(isChest);
 const commands: string[] = [];
 if (ground || !corpses) commands.push('get all');
 if (corpses) commands.push('get all.coins all.corpse');
 if (chests.length) {
  chests.forEach(chest => commands.push(`open ${chest.context}`));
  commands.push('get all all.chest');
 }
 return commands;
};
