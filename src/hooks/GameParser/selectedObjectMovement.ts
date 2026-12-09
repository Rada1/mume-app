/** @file selectedObjectMovement.ts - Keep log selections aligned with confirmed object movement. */
import { useUIStore } from '../../stores/useUIStore';
import { getInventoryAndWornTargetSuggestions } from '../../objects/gearTargetSuggestions';
import type { DrawerLine } from '../../types';

// --- Confirmed movement ---
const normalize = (value: string) => value.replace(/<[^>]*>/g, '').replace(/^(?:a|an|the)\s+/i, '').replace(/\s+\([^)]*\)\s*$/, '').replace(/[.!]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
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
export const removeConsumedSelection = (name: string, selector?: string) => {
 const ui = useUIStore.getState();
 const candidates = ui.selectedObjects.filter(item => normalize(item.displayName || '') === normalize(name));
 const matched = candidates.length === 1 ? candidates[0] : candidates.find(item => selector && item.context?.toLowerCase() === selector.toLowerCase());
 if (!matched) return;
 const selectedObjects = ui.selectedObjects.filter(item => item.id !== matched.id);
 const last = selectedObjects[selectedObjects.length - 1] || null;
 const current = ui.popoverState;
 const popoverState = current?.entityId === matched.id
  ? last ? {...current, entityId:last.id, category:last.category, setId:last.setId || last.category || 'selection', context:last.context, keyword:last.keyword, displayName:last.displayName, parentNoun:last.parentNoun} : null
  : current;
 ui.setUI({selectedObjects, selectedObjectIds:new Set(selectedObjects.map(item => item.id)), selectedTarget:last, popoverState});
};
export const moveSelectedObject = (name: string, category: 'cat-inventory-object' | 'cat-worn-object' | 'cat-room-object', selector?: string, parent?: string) => {
 const ui = useUIStore.getState();
 const normalizedName = normalize(name);
 const candidates = ui.selectedObjects.filter(item => normalize(item.displayName || '') === normalizedName && (!parent || !item.parentNoun || item.parentNoun.toLowerCase() === parent.toLowerCase()));
 const matched = candidates.length === 1 ? candidates[0] : candidates.find(item => selector && item.context?.toLowerCase() === selector.toLowerCase());
 if (!matched) return;
 const selectedObjects = ui.selectedObjects.map(item => item.id === matched.id ? {...item, category, setId:category, parentNoun:undefined} : item);
 const selectedTarget = selectedObjects.find(item => item.id === ui.selectedTarget?.id) || null;
 const current = ui.popoverState;
 ui.setUI({selectedObjects, selectedTarget, ...(current?.entityId === matched.id ? {popoverState:{...current, category, setId:category, parentNoun:undefined}} : {})});
};

export const moveSelectedObjectToContainer = (name: string, selector: string | undefined, parentNoun: string) => {
 const ui = useUIStore.getState();
 const normalizedName = normalize(name);
 const candidates = ui.selectedObjects.filter(item => normalize(item.displayName || '') === normalizedName);
 const matched = candidates.length === 1 ? candidates[0] : candidates.find(item => selector && item.context?.toLowerCase() === selector.toLowerCase());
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
