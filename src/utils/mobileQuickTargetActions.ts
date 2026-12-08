/** @file mobileQuickTargetActions.ts — Small, contextual actions for a tapped log target. */
import type { CharacterInfo, InlineCategoryConfig } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getCorpseCommandKeyword, getObjectTraits } from '../objects/objectTargetModel';
import { getInlineCategoryAxes } from './inlineCategoryAxes';
import { getResolvedTraitSections } from './inlineActionModel';
import { formatMumeTarget } from './keywordUtils';
import { isMountEligibleForCharacter } from './mountEligibility';
import { isButtonEligibleForCharacter } from './characterEligibility';
import { normalizeExitKey } from './gmcpExitUtils';
import { EXIT_DIRECTION_FULL } from './exitInlineUtils';

export type MobileQuickAction = { label: string; command: string; allCommand?: string };
export type MobileQuickTarget = { kind: 'corpse' | 'character' | 'mount' | 'object' | 'exit' | 'other'; target: string; actions: MobileQuickAction[] };

const STACKED_ITEM_RE = /^(?:\d+\s+|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|several|many|some|a\s+few|a\s+couple(?:\s+of)?)\b)|\((?:[2-9]|\d{2,})\)/i;
export const isStackedItem = (label: string) => STACKED_ITEM_RE.test(label.trim());

// --- Contextual action selection ---
export const getMobileQuickTarget = (entry: CommandActionTargetEntry, configs: InlineCategoryConfig[], character?: CharacterInfo, hasMultiple = false): MobileQuickTarget => {
 const target = formatMumeTarget(entry.context || entry.keyword) || '';
 const baseTarget = target.replace(/^\d+\./, '');
 const actions: MobileQuickAction[] = [];
 const add = (label: string, command: string, allCommand?: string) => actions.push(allCommand ? { label, command, allCommand } : { label, command });
 if (entry.scope === 'self' && entry.context === 'self') {
  add('Stand', 'stand');
  add('Sit', 'sit');
  add('Rest', 'rest');
  return { kind:'character', target:'', actions };
 }
 const axes = getInlineCategoryAxes(entry.category);
 if (axes.family === 'room') return { kind:'other', target, actions: [{ label:'Examine', command:'examine' }] };
 if (axes.family === 'exit' || entry.category === 'cat-exit') {
  const rawDir = (entry.keyword || entry.context || '').replace(/^exit\s+/i, '').trim();
  const dirKey = normalizeExitKey(rawDir);
  const moveCmd = EXIT_DIRECTION_FULL[dirKey] || dirKey;
  if (moveCmd) {
   if (entry.hasDoor && entry.isLocked) {
    add('Unlock', `unlock exit ${dirKey}`);
    add('Go', moveCmd);
   } else if (entry.hasDoor && entry.isClosed) {
    add('Open', `open exit ${dirKey}`);
    add('Go', moveCmd);
    add('Lock', `lock exit ${dirKey}`);
   } else if (entry.hasDoor) {
    add('Go', moveCmd);
    add('Close', `close exit ${dirKey}`);
   } else {
    add('Go', moveCmd);
   }
   add('Scout', `scout ${dirKey}`);
  }
  return { kind: 'exit', target: moveCmd, actions };
 }
 const traits = new Set([...getObjectTraits(entry.gearRow?.line || entry.label),
  ...getResolvedTraitSections(entry.category, entry.label, configs).map(section => section.trait.id)]);
 if (!target || entry.id === 'command-panel-self') return { kind:'other', target, actions };
 if (entry.scope === 'remote' || entry.category === 'cat-ally-remote') {
  if (entry.category === 'cat-ally' || entry.category === 'cat-ally-remote' || entry.groupMember) add('Whois', `whois ${target}`);
  return { kind:'other', target, actions };
 }
 if (axes.isCharacter) {
  if (entry.category === 'cat-npc' || entry.category === 'cat-enemy' || entry.category === 'cat-mount') add('Consider', `consider ${target}`);
  if (entry.category === 'cat-mount' || traits.has('trait-mount')) {
   if (isMountEligibleForCharacter(entry.label, character)) { add('Ride', `ride ${target}`); add('Lead', `lead ${target}`); }
   add('Group', `group ${target}`);
   add('Unsaddle all', `unsaddle ${target} all`);
   return {kind:'mount', target, actions};
  }
  if (entry.category === 'cat-ally' || entry.category === 'cat-ally-remote' || entry.groupMember) {
   add('Whois', `whois ${target}`);
   add('Follow', `follow ${target}`); add('Group', `group ${target}`);
  } else add('Hit', `hit ${target}`);
  return {kind:'character', target, actions};
 }
 if (!axes.isObject) return {kind:'other', target, actions};
 if (traits.has('trait-corpse') && entry.group === 'objects') {
  const ordinal = target.match(/^(\d+\.)/)?.[1] || '';
  const corpseTarget = /^(?:\d+\.)?[\w'-]+-corpse$/i.test(target)
   ? target : `${ordinal}${getCorpseCommandKeyword(entry.label).replace(/^\d+\./, '')}`;
  add('Loot', `get all ${corpseTarget}`); add('Butcher', `butcher ${corpseTarget}`);
  if (isButtonEligibleForCharacter({race:['Orc']}, character)) add('Drain', `drain ${corpseTarget}`);
  return {kind:'corpse', target:corpseTarget, actions};
 }
 const stacked = baseTarget.toLowerCase() !== 'all' && (hasMultiple || /^\d+\./.test(target) || isStackedItem(entry.label));
 if (entry.category === 'cat-container-item' || entry.parentNoun) {
  const parent = entry.parentNoun?.trim();
  const baseCmd = parent ? `get ${target} ${parent}` : `get ${target}`;
  const allCmd = stacked ? (parent ? `get all.${baseTarget} ${parent}` : `get all.${baseTarget}`) : undefined;
  add('Get', baseCmd, allCmd);
  return {kind:'object', target, actions};
 }
 if (['objects', 'inventory', 'worn'].includes(entry.group)) add('Consider', `consider ${target}`);
 if (entry.group === 'worn' || axes.location === 'worn') add('Remove', `remove ${target}`, stacked ? `remove all.${baseTarget}` : undefined);
 else if (entry.group === 'inventory' || axes.location === 'carried') {
  if (traits.has('trait-weapon')) {
   add('Wield', `wield ${target}`);
   if (/\b(?:bow|longbow|shortbow|crossbow|warbow|flatbow|greatbow|hornbow|yewbow|ashbow|recurve|knife|knives)\b/i.test(entry.label)) {
    add('Wear', `wear ${target}`);
   }
   add('Drop', `drop ${target}`, stacked ? `drop all.${baseTarget}` : undefined);
  } else {
   const wearable = ['trait-armour', 'trait-jewelry', 'trait-shield'].some(id => traits.has(id));
   add('Wear', `wear ${target}`, stacked ? `wear all.${baseTarget}` : undefined);
   if (wearable) {
    add('Drop', `drop ${target}`, stacked ? `drop all.${baseTarget}` : undefined);
   } else if (traits.has('trait-food')) { add('Hold', `hold ${target}`); add('Eat', `eat ${target}`); }
   else if (traits.has('trait-water') || traits.has('trait-fluid-container')) { add('Hold', `hold ${target}`); add('Drink', `drink ${target}`); }
   else {
    add('Hold', `hold ${target}`);
    add('Drop', `drop ${target}`, stacked ? `drop all.${baseTarget}` : undefined);
   }
  }
 } else {
  add('Get', `get ${target}`, stacked ? `get all.${baseTarget}` : undefined);
  if (traits.has('trait-food')) add('Eat', `eat ${target}`);
  else if (traits.has('trait-water') || traits.has('trait-fluid-container')) add('Drink', `drink ${target}`);
 }
 if (/\b(?:staff|wand|rod)\b/i.test(entry.label)) add('Use', `use ${target}`);
 if (/\bherbal\s+kit\b/i.test(entry.label)) add('Mix', `mix ${target}`);
 else if (traits.has('trait-herb')) add('Crush', `crush ${target}`);
 return {kind:'object', target, actions};
};
