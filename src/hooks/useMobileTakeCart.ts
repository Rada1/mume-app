/** @file useMobileTakeCart.ts - Select room loot by source and build safe ordered commands. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCommandTreeGetFrom } from './useCommandTreeGetFrom';
import { getRoomTargetSuggestions } from '../objects/roomTargetSuggestions';
import type { CommandTargetSuggestion } from '../objects/targetSuggestionTypes';
import type { useCommandTreeController } from './useCommandTreeController';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { buildSelectedGearCommands } from '../utils/selectedGearBatch';

interface CartItem { key: string; value: string; source: string; }
// --- Source and cart state ---
export const useMobileTakeCart = (controller: ReturnType<typeof useCommandTreeController>) => {
 const getFrom = useCommandTreeGetFrom(controller);
 const [source, setSource] = useState('ground');
 const [selected, setSelected] = useState<Record<string, CartItem>>({});
 const [allSources, setAllSources] = useState<Record<string, string>>({});
 const snapshots = useRef<Record<string, CommandTargetSuggestion[]>>({});
 const sources = getFrom.fromSections.filter(section => section.meta === 'room').flatMap(section => section.targets);
 const ground = useMemo(() => getRoomTargetSuggestions([], controller.game.roomItems || [], 'objects')
  .filter(item => !item.objectTraits?.includes('trait-corpse')), [controller.game.roomItems]);
 const currentSource = sources.find(entry => entry.key === source);
 const items = source === 'ground' ? ground : getFrom.selected?.key === source ? getFrom.individualItems : [];
 useEffect(() => { setSource('ground'); setSelected({}); setAllSources({}); snapshots.current = {}; }, [controller.game.roomNum]);
 useEffect(() => { if (source === 'ground' || (getFrom.selected?.key === source && !getFrom.loading)) snapshots.current[source] = items; }, [source, items, getFrom.selected?.key, getFrom.loading]);
 const selectSource = (target: CommandTargetSuggestion | null) => {
  if (!target) { setSource('ground'); getFrom.clearSelection(); return; }
  const sourceTarget = sources.find(entry => entry.key === target.key);
  if (!sourceTarget) return;
  setSource(sourceTarget.key); getFrom.selectContainer(sourceTarget);
 };
 const toggle = (item: CommandTargetSuggestion) => {
  const key = `${source}\u0000${item.key}`;
  setAllSources(previous => { const next = {...previous}; delete next[source]; return next; });
  setSelected(previous => {
   const next = {...previous};
   if (next[key]) delete next[key]; else next[key] = {key, value:item.value, source:currentSource?.value || ''};
   return next;
  });
 };
 const selectAll = () => {
  const allSelected = items.length > 0 && items.every(item => selected[`${source}\u0000${item.key}`]);
  setSelected(previous => {
   const next = {...previous};
   items.forEach(item => { const key = `${source}\u0000${item.key}`; if (allSelected) delete next[key]; else next[key] = {key, value:item.value, source:currentSource?.value || ''}; });
   return next;
  });
  setAllSources(previous => { const next = {...previous}; if (allSelected || source === 'ground') delete next[source]; else next[source] = currentSource?.value || ''; return next; });
 };
 const count = Object.keys(selected).length;
 const transferItems = () => Object.values(selected).map(item => {
  const sourceKey = item.key.split('\u0000')[0];
  const id = item.key.slice(sourceKey.length + 1);
  const label = snapshots.current[sourceKey]?.find(entry => entry.key === id)?.label || item.value;
  return {target:item.value,label,source:item.source || undefined};
 });
 const commands = () => {
  const bulk = new Map(Object.entries(allSources));
  const rows = Object.values(selected).filter(item => !bulk.has(item.key.split('\u0000')[0]));
  const sourceKeys = [...new Set(rows.map(item => item.key.split('\u0000')[0]))].sort((a,b) => Number(a === 'ground') - Number(b === 'ground'));
  const result = sourceKeys.flatMap(sourceKey => {
   const sourceRows = rows.filter(item => item.key.split('\u0000')[0] === sourceKey);
   const snapshot = snapshots.current[sourceKey];
   if (!snapshot) return sourceRows.map(item => `get ${item.value}${item.source ? ` ${item.source}` : ''}`);
   const toEntry = (item: CommandTargetSuggestion): CommandActionTargetEntry => ({id:item.key,label:item.label,context:item.value,keyword:item.value,category:'cat-room-object',group:'objects',scope:'room'});
   const available = snapshot.map(toEntry);
   const ids = new Set(sourceRows.map(item => item.key.slice(sourceKey.length + 1)));
   const chosen = available.filter(item => ids.has(item.id));
   if (chosen.length !== sourceRows.length) return sourceRows.map(item => `get ${item.value}${item.source ? ` ${item.source}` : ''}`);
   const from = sourceRows[0].source;
   return buildSelectedGearCommands(`get %n${from ? ` ${from}` : ''}`, chosen, available, true, 'objects');
  });
  return [...Array.from(bulk.values(), value => `get all ${value}`), ...result];
 };
 return {source, sources, items, selected, count, loading: source !== 'ground' && getFrom.loading, disabled:getFrom.disabled,
  selectSource, toggle, selectAll, commands, transferItems, clear: () => {setSelected({}); setAllSources({});}};
};
