/** @file selectedGearBatch.ts - Build compact commands for selected carried objects. */
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { DrawerLine } from '../types';

// --- Matching and command planning ---
const COMMON_WORDS = ['mail', 'metal', 'leather', 'cloth'];
export const hasInventorySnapshot = (lines: DrawerLine[], status: string): boolean => status === 'ready' || lines.some(line => line.isHeader && /\b(?:you are carrying|inventory contains)\b/i.test(line.text));
const noun = (entry: CommandActionTargetEntry) => entry.context.toLowerCase().replace(/^\d+\./, '');
const mentions = (entry: CommandActionTargetEntry, keyword: string) => {
 const words: string[] = `${entry.label} ${noun(entry)}`.toLowerCase().match(/[a-z0-9_-]+/g) || [];
 return words.includes(keyword);
};

export const buildSelectedGearCommands = (template: string, selection: CommandActionTargetEntry[], inventory: CommandActionTargetEntry[], ready: boolean, scope: CommandActionTargetEntry['group'] = 'inventory'): string[] => {
 const individual = () => [...selection].sort((a,b) => Number(b.context.match(/^(\d+)\./)?.[1] || 1) - Number(a.context.match(/^(\d+)\./)?.[1] || 1)).map(entry => template.replace(/%n/g, entry.context));
 if (!ready || !/^(?:(?:drop|wear|mend|remove|sell)\s+%n|(?:get|put|give)\s+%n(?:\s+[^;%]+)?)\s*$/i.test(template) || selection.some(entry => entry.group !== scope || entry.parentNoun) || selection.some(entry => !inventory.some(item => item.id === entry.id))) return individual();
 const selected = new Set(selection.map(item => item.id));
 const removesFromScope = !/^mend\b/i.test(template.trim());
 const remaining = new Set(selected);
 const removed = new Set<string>();
 const result: string[] = [];
 const words = [...new Set([...COMMON_WORDS, ...selection.map(noun).filter(word => /^[a-z][a-z0-9_-]*$/.test(word))])];
 for (;;) {
  const candidates = words.map(word => {
   const matches = inventory.filter(item => !removed.has(item.id) && mentions(item, word));
   return {word, matches};
  }).filter(group => group.matches.length > 1 && group.matches.every(item => remaining.has(item.id)))
   .sort((a,b) => b.matches.length - a.matches.length);
  const best = candidates[0];
  if (!best) break;
  result.push(template.replace(/%n/g, `all.${best.word}`));
  best.matches.forEach(item => { remaining.delete(item.id); removed.add(item.id); });
 }
 const current = inventory.filter(item => !removed.has(item.id));
 const leftovers = current.filter(item => remaining.has(item.id)).map(item => {
  const word = noun(item);
  const oldOrdinal = Number(item.context.match(/^(\d+)\./)?.[1] || 1);
  const ordinal = oldOrdinal - (removesFromScope ? inventory.filter(other => removed.has(other.id) && noun(other) === word && Number(other.context.match(/^(\d+)\./)?.[1] || 1) < oldOrdinal).length : 0);
  return {ordinal, selector:ordinal > 1 ? `${ordinal}.${word}` : word};
 }).sort((a,b) => b.ordinal - a.ordinal);
 return [...result, ...leftovers.map(item => template.replace(/%n/g, item.selector))];
};
