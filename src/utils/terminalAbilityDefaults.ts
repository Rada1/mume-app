/** @file terminalAbilityDefaults.ts - Stable, character-specific directions for learned abilities. */
import type { CustomButton, SwipeDirection } from '../types';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';

// --- Stable defaults ---
const SPELL_DIRECTIONS: Array<[SwipeDirection, string[]]> = [
 ['up',['damage']], ['nw',['damage']], ['ne',['damage']],
 ['down',['heal']], ['sw',['heal']], ['se',['heal']],
 ['left',['buffs']], ['right',['control']],
];
const SKILL_DIRECTIONS: Array<[SwipeDirection, string[]]> = [
 ['up',['damage']], ['nw',['damage']], ['ne',['damage']],
 ['down',['heal']], ['sw',['stealth']], ['se',['blink']],
 ['left',['stealth']], ['right',['blink']],
];

export const fillTerminalAbilityDirections = (button: CustomButton, commands: CustomButton[], initial: boolean): CustomButton => {
 const definitions = button.id === 'mobile-terminal-spells' ? SPELL_DIRECTIONS : SKILL_DIRECTIONS;
 const swipes: Partial<Record<SwipeDirection, string>> = initial ? {} : { ...button.swipeCommands };
 const types: NonNullable<CustomButton['swipeActionTypes']> = initial ? {} : { ...button.swipeActionTypes };
 const used = new Set([button.command, ...Object.values(swipes)].filter(Boolean));
 for (const [direction, groups] of definitions) {
  if (swipes[direction]) continue;
  const match = commands.find(entry => !used.has(entry.command) && groups.includes(getTerminalAbilityGroup(entry).id));
  if (!match) continue;
  swipes[direction] = match.command;
  types[direction] = match.actionType || 'command';
  used.add(match.command);
 }
 // Fill any remaining empty 3x3 swipe slots before pushing commands below the grid.
 for (const [direction] of definitions) {
  if (swipes[direction]) continue;
  const match = commands.find(entry => !used.has(entry.command));
  if (!match) break;
  swipes[direction] = match.command;
  types[direction] = match.actionType || 'command';
  used.add(match.command);
 }
 return { ...button, swipeCommands: swipes, swipeActionTypes: types };
};
