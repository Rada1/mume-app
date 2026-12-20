/** @file selectedObjectMovement.ts - Keep log selections aligned with confirmed object movement. */
import { useUIStore } from '../../stores/useUIStore';
import { getInventoryAndWornTargetSuggestions } from '../../objects/gearTargetSuggestions';
import type { DrawerLine, UIState } from '../../types';

// --- Pending UI action tracking ---
const PENDING_TTL_MS = 8000;
type SelectedEntry = UIState['selectedObjects'][number];
interface PendingSelectionAction {
 entityId: string;
 verb: string;
 selector?: string;
 timestamp: number;
}
let pendingSelectionActions: PendingSelectionAction[] = [];

export const recordPendingSelectionAction = (entityId: string, verb: string, selector?: string) => {
 const now = Date.now();
 const lowerVerb = verb.trim().toLowerCase();
 pendingSelectionActions = [
  ...pendingSelectionActions.filter(entry => now - entry.timestamp < PENDING_TTL_MS && !(entry.entityId === entityId && entry.verb === lowerVerb)),
  { entityId, verb: lowerVerb, selector: selector?.trim().toLowerCase(), timestamp: now },
 ];
};

export const clearPendingSelectionActions = () => {
 pendingSelectionActions = [];
};

// --- Confirmed movement ---
const normalize = (value: string) => value.replace(/<[^>]*>/g, '').replace(/^(?:a|an|the)\s+/i, '').replace(/\s+\([^)]*\)\s*$/, '').replace(/[.!]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

const findMatchingSelectedObject = (
 selectedObjects: SelectedEntry[],
 name: string,
 selector?: string,
 parent?: string,
 verb?: string,
): SelectedEntry | undefined => {
 const now = Date.now();
 pendingSelectionActions = pendingSelectionActions.filter(entry => now - entry.timestamp < PENDING_TTL_MS);
 const lowerVerb = verb?.trim().toLowerCase();
 const lowerSelector = selector?.trim().toLowerCase();

 if (lowerVerb || lowerSelector) {
  const pendingIndex = pendingSelectionActions.findIndex(entry =>
   selectedObjects.some(item => item.id === entry.entityId)
   && (lowerVerb ? entry.verb === lowerVerb : entry.selector === lowerSelector));
  if (pendingIndex >= 0) {
   const [matchedPending] = pendingSelectionActions.splice(pendingIndex, 1);
   const item = selectedObjects.find(entry => entry.id === matchedPending.entityId);
   if (item) return item;
  }
 }

 const normalizedName = normalize(name);
 const parentMatches = (item: SelectedEntry) => !parent || !item.parentNoun || item.parentNoun.toLowerCase() === parent.toLowerCase();
 const exactCandidates = selectedObjects.filter(item => normalize(item.displayName || '') === normalizedName && parentMatches(item));
 if (exactCandidates.length === 1) return exactCandidates[0];
 if (exactCandidates.length > 1 && lowerSelector) {
  const bySelector = exactCandidates.find(item => item.context?.toLowerCase() === lowerSelector);
  if (bySelector) return bySelector;
 }

 if (lowerSelector) {
  const byContext = selectedObjects.filter(item => parentMatches(item) && item.context?.toLowerCase() === lowerSelector);
  if (byContext.length === 1) return byContext[0];
  const baseSelector = lowerSelector.replace(/^\d+\./, '');
  const byKeyword = selectedObjects.filter(item => parentMatches(item) && item.keyword?.toLowerCase() === baseSelector);
  if (byKeyword.length === 1) return byKeyword[0];
  if (byKeyword.length > 1 && normalizedName) {
   const inName = byKeyword.filter(item => normalizedName.includes(baseSelector));
   if (inName.length === 1) return inName[0];
  }
 }
 return undefined;
};

export const selectPurchasedObject = (name: string, stockNumber: string, item: DrawerLine, inventory: DrawerLine[], equipment: DrawerLine[]) => {
 const ui = useUIStore.getState();
 const matches = ui.selectedObjects.filter(selected => selected.category === 'cat-shop-stock'
  && selected.context === stockNumber && normalize(selected.displayName || '') === normalize(name));
 if (matches.length !== 1) return;
 const matched = matches[0];
 const target = getInventoryAndWornTargetSuggestions([...inventory, item], equipment).find(entry => entry.objectId === item.id);
 if (!target) return;
 const replacement = {...matched, id:item.id, category:'cat-inventory-object', setId:'cat-inventory-object',
  context:target.value, keyword:target.keyword, displayName:name, parentNoun:undefined};
 const selectedObjects = ui.selectedObjects.map(selected => selected.id === matched.id ? replacement : selected);
 const current = ui.popoverState;
 ui.setUI({selectedObjects, selectedObjectIds:new Set(selectedObjects.map(selected => selected.id)),
  selectedTarget:ui.selectedTarget?.id === matched.id ? replacement : ui.selectedTarget,
  ...(current?.entityId === matched.id ? {popoverState:{...current, entityId:item.id, category:replacement.category,
   setId:replacement.setId, context:replacement.context, keyword:replacement.keyword, displayName:name, parentNoun:undefined}} : {})});
};

export const removeConsumedSelection = (name: string, selector?: string, verb?: string) => {
 const ui = useUIStore.getState();
 const matched = findMatchingSelectedObject(ui.selectedObjects, name, selector, undefined, verb);
 if (!matched) return;
 const selectedObjects = ui.selectedObjects.filter(item => item.id !== matched.id);
 const last = selectedObjects[selectedObjects.length - 1] || null;
 const current = ui.popoverState;
 const popoverState = current?.entityId === matched.id
  ? last ? {...current, entityId:last.id, category:last.category, setId:last.setId || last.category || 'selection', context:last.context, keyword:last.keyword, displayName:last.displayName, parentNoun:last.parentNoun} : null
  : current;
 ui.setUI({selectedObjects, selectedObjectIds:new Set(selectedObjects.map(item => item.id)), selectedTarget:last, popoverState});
};

export const moveSelectedObject = (
 name: string,
 category: 'cat-inventory-object' | 'cat-worn-object' | 'cat-room-object',
 selector?: string,
 parent?: string,
 options?: { verb?: string; inventory?: DrawerLine[]; equipment?: DrawerLine[] },
) => {
 const ui = useUIStore.getState();
 const matched = findMatchingSelectedObject(ui.selectedObjects, name, selector, parent, options?.verb);
 if (!matched) return;
 let nextId = matched.id;
 let nextContext = matched.context;
 let nextKeyword = matched.keyword;
 if ((category === 'cat-inventory-object' || category === 'cat-worn-object') && (options?.inventory || options?.equipment)) {
  const wantMeta = category === 'cat-inventory-object' ? 'inventory' : 'worn';
  const suggestions = getInventoryAndWornTargetSuggestions(options.inventory || [], options.equipment || [])
   .filter(entry => entry.meta === wantMeta);
  const normalizedName = normalize(name);
  const byId = suggestions.find(entry => entry.objectId === matched.id);
  const byName = suggestions.filter(entry => normalize(entry.label || '') === normalizedName);
  const resolved = byId || (byName.length === 1 ? byName[0] : byName.find(entry => selector && entry.value.toLowerCase() === selector.toLowerCase()));
  if (resolved) {
   nextId = resolved.objectId || nextId;
   nextContext = resolved.value;
   nextKeyword = resolved.keyword;
  }
 }
 const selectedObjects = ui.selectedObjects.map(item => item.id === matched.id
  ? {...item, id:nextId, category, setId:category, context:nextContext, keyword:nextKeyword, parentNoun:undefined}
  : item);
 const selectedTarget = ui.selectedTarget?.id === matched.id
  ? selectedObjects.find(item => item.id === nextId) || null
  : selectedObjects.find(item => item.id === ui.selectedTarget?.id) || null;
 const current = ui.popoverState;
 ui.setUI({
  selectedObjects,
  selectedObjectIds: new Set(selectedObjects.map(item => item.id)),
  selectedTarget,
  ...(current?.entityId === matched.id
   ? {popoverState:{...current, entityId:nextId, category, setId:category, context:nextContext, keyword:nextKeyword, parentNoun:undefined}}
   : {}),
 });
};

export const moveSelectedObjectToContainer = (name: string, selector: string | undefined, parentNoun: string) => {
 const ui = useUIStore.getState();
 const matched = findMatchingSelectedObject(ui.selectedObjects, name, selector, undefined, 'put');
 if (!matched) return;
 const selectedObjects = ui.selectedObjects.map(item => item.id === matched.id
  ? {...item, category:'cat-container-item', setId:'cat-container-item', parentNoun}
  : item);
 const selectedTarget = selectedObjects.find(item => item.id === ui.selectedTarget?.id) || null;
 const current = ui.popoverState;
 ui.setUI({selectedObjects, selectedTarget, ...(current?.entityId === matched.id
  ? {popoverState:{...current, category:'cat-container-item', setId:'cat-container-item', parentNoun}}
  : {})});
};
