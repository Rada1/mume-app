/** @file useAdaptiveTerminalAbilities.ts - Conservative center actions for the terminal ability tiles. */
import { useRef } from 'react';
import type { CustomButton } from '../types';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import { getTerminalAbilityGroup } from '../utils/mobileTerminalVerbGroups';
import { PRACTICE_CLASS_SKILLS } from '../utils/practiceClassCatalog';

// --- Context and combat stability ---
interface Context {
 character: string; combat: boolean; nearbyNpc: boolean; hungry: boolean; thirsty: boolean;
 hp: number; maxHp: number; hpStatus: string | null; moveStatus: string | null;
 conditions: Record<string, boolean> | undefined; affects: string[] | undefined;
 customized: string[];
}
const nameOf = (button: CustomButton) => (button.command.match(/^(?:cast|commune)\s+['"]([^'"]+)['"]/i)?.[1]
 || button.label.replace(/%n(?:\|[^\s]+)?/g, '').trim()).toLowerCase();
const choose = (commands: CustomButton[], names: string[]) => names.flatMap(name => commands.filter(command => nameOf(command) === name))[0];

export const useAdaptiveTerminalAbilities = (tiles: MobileTerminalTile[], context: Context): MobileTerminalTile[] => {
 const lock = useRef<{ character: string; combat: boolean; skills?: string; spells?: string }>({ character: '', combat: false });
 const effects = useRef<{ character: string; previous: string[]; expired?: string }>({ character: '', previous: [] });
 if (effects.current.character !== context.character) effects.current = { character: context.character, previous: [] };
 const currentEffects = (context.affects || []).map(value => value.toLowerCase().trim());
 if (currentEffects !== effects.current.previous && context.affects) {
  const expired = effects.current.previous.find(name => !currentEffects.includes(name)
   && tiles.some(tile => tile.id === 'spells' && tile.commands.some(command => nameOf(command) === name && getTerminalAbilityGroup(command).id === 'buffs')));
  if (expired) effects.current.expired = expired;
  if (effects.current.expired && currentEffects.includes(effects.current.expired)) effects.current.expired = undefined;
  effects.current.previous = currentEffects;
 }
 if (lock.current.character !== context.character) lock.current = { character: context.character, combat: false };
 const activeConditions = [...(context.affects || []), ...Object.entries(context.conditions || {}).filter(([, active]) => active).map(([name]) => name)].map(value => value.toLowerCase());
 const has = (pattern: RegExp) => activeConditions.some(value => pattern.test(value));
 const wounded = has(/\b(?:wound|bleeding|unbound|unbandaged)\b|\bnot\s+(?:bandaged|bound)\b/);
 const hurt = context.maxHp > 0 && context.hp > 0 && context.hp < context.maxHp
  || /^(?:hurt|wounded|bad|awful|dying|stunned)$/i.test(context.hpStatus || '');
 const spell = tiles.find(tile => tile.id === 'spells');
 const skill = tiles.find(tile => tile.id === 'skills');
 const fallback = (tile?: MobileTerminalTile) => tile?.commands.find(entry => entry.command === tile.button.command) || tile?.commands[0];
 const combatChoice = (tile?: MobileTerminalTile) => {
  if (!tile) return undefined;
  if (tile.id === 'skills') return choose(tile.commands, ['bash'])
   || tile.commands.find(entry => getTerminalAbilityGroup(entry).id === 'damage') || fallback(tile);
  const rank = (entry: CustomButton) => Math.max(
   PRACTICE_CLASS_SKILLS.mage.findIndex(name => name.toLowerCase() === nameOf(entry)),
   PRACTICE_CLASS_SKILLS.cleric.findIndex(name => name.toLowerCase() === nameOf(entry))
  );
  return tile.commands.filter(entry => getTerminalAbilityGroup(entry).id === 'damage')
   .reduce<CustomButton | undefined>((best, entry) => !best || rank(entry) > rank(best) ? entry : best, undefined)
   || fallback(tile);
 };
 if (context.combat && !lock.current.combat) {
  lock.current = { character: context.character, combat: true, skills: combatChoice(skill)?.command, spells: combatChoice(spell)?.command };
 } else if (!context.combat && lock.current.combat) lock.current = { character: context.character, combat: false };
 return tiles.map(tile => {
  if (!['skills', 'spells'].includes(tile.id) || context.customized.includes(tile.button.id)) return tile;
  let chosen: CustomButton | undefined;
  if (context.combat) {
   const locked = tile.id === 'skills' ? lock.current.skills : lock.current.spells;
   chosen = tile.commands.find(entry => entry.command === locked);
   if (!locked) {
    chosen = combatChoice(tile);
    if (tile.id === 'skills') lock.current.skills = chosen?.command; else lock.current.spells = chosen?.command;
   }
  } else if (tile.id === 'skills') {
   if (wounded) chosen = choose(tile.commands, ['bandage']);
   else if (nameOf(fallback(tile) || tile.button) === 'bandage') {
    chosen = tile.commands.find(entry => nameOf(entry) !== 'bandage');
    if (!chosen) return { ...tile, button: { ...tile.button, command: '' } };
   }
  } else {
   if (has(/\b(?:poison|poisoned)\b/)) chosen = choose(tile.commands, ['remove poison']);
   if (!chosen && has(/\b(?:blind|blindness|blinded)\b/)) chosen = choose(tile.commands, ['cure blindness']);
   if (!chosen && has(/\b(?:disease|diseased)\b/)) chosen = choose(tile.commands, ['cure disease']);
   if (!chosen && hurt) chosen = choose(tile.commands, ['cure light', 'cure serious', 'cure critic', 'cure critical', 'heal']);
   if (!chosen && context.hungry) chosen = choose(tile.commands, ['create food']);
   if (!chosen && context.thirsty) chosen = choose(tile.commands, ['create water']);
   if (!chosen && /^(?:tired|slow|weak|fainting|exhausted)$/i.test(context.moveStatus || '')) chosen = choose(tile.commands, ['breath of briskness']);
   if (!chosen && effects.current.expired) chosen = choose(tile.commands, [effects.current.expired]);
  }
  if (!chosen || chosen.command === tile.button.command) return tile;
  return { ...tile, button: { ...tile.button, command: chosen.command, actionType: chosen.actionType || 'command' } };
 });
};
