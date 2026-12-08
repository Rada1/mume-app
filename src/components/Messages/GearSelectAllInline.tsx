/** @file GearSelectAllInline.tsx - Selects all visible inventory or equipment items from their log header. */
import React, { useMemo } from 'react';
import { useUI } from '../../context/GameContext';
import { getCommandGearActionTargets } from '../../objects/commandActionTargetModel';
import { useUIStore } from '../../stores/useUIStore';
import { extractMumeKeyword } from '../../utils/keywordUtils';

// --- Inline header action ---
export const GearSelectAllInline = ({ location }: { location: 'inventory' | 'worn' }) => {
    const ui = useUI();
    const selectedObjects = useUIStore(state => state.selectedObjects);
    const entries = useMemo(() => getCommandGearActionTargets(ui.displayEqLines, ui.displayInventoryLines)
        .filter(entry => entry.group === location), [ui.displayEqLines, ui.displayInventoryLines, location]);
    if (!entries.length) return null;
    const allSelected = entries.every(entry => selectedObjects.some(item => item.id === entry.id));
    return <button type="button" className="inline-gear-select-all" aria-pressed={allSelected}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => {
            event.stopPropagation();
            if (allSelected) {
                useUIStore.getState().clearObjectSelection();
                ui.setPopoverState(null);
                return;
            }
            const targets = entries.map(entry => ({ id: entry.id, setId: entry.category, category: entry.category,
                context: entry.context, displayName: entry.label, keyword: entry.keyword, selectAll: true }));
            const last = targets.at(-1);
            if (!last) return;
            useUIStore.getState().setUI({ selectedObjects: targets, selectedObjectIds: new Set(targets.map(target => target.id)), selectedTarget: last });
            const rect = event.currentTarget.getBoundingClientRect();
            ui.setPopoverState({ x: rect.left, y: rect.bottom, type: 'menu', setId: last.category || 'selection',
                category: last.category, context: last.context, displayName: last.displayName, keyword: last.keyword,
                entityId: last.id, preferSide: 'top' });
        }}>(all)</button>;
};

export const ContainerSelectAllInline = ({ header, id }: { header: string; id: string }) => {
    const ui = useUI();
    const match = header.match(/^In (?:your |the )(.+?)\s*\((?:here|in inventory|worn[^)]*)\):\s*$/i)
        || header.match(/^When you look (?:in|inside) (?:your |the )?(.+?):\s*$/i);
    if (!match) return null;
    const parentNoun = extractMumeKeyword(match[1]);
    if (!parentNoun) return null;
    return <button type="button" className="inline-gear-select-all" onPointerDown={event => event.stopPropagation()}
        onClick={event => {
            event.stopPropagation();
            const item = { id: `container-all:${id}`, setId: 'cat-container-item', category: 'cat-container-item',
                context: 'all', displayName: 'all', keyword: 'all', parentNoun, selectAll: true };
            const state = useUIStore.getState();
            if (state.selectedTarget?.id === item.id) { state.clearObjectSelection(); ui.setPopoverState(null); return; }
            state.setUI({ selectedObjects: [item], selectedObjectIds: new Set([item.id]), selectedTarget: item });
            const rect = event.currentTarget.getBoundingClientRect();
            ui.setPopoverState({ x: rect.left, y: rect.bottom, type: 'menu', entityId: item.id,
                setId: item.setId, category: item.category, context: 'all', keyword: 'all', displayName: 'all', parentNoun });
        }}>(all)</button>;
};
