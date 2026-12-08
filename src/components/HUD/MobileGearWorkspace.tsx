/** @file MobileGearWorkspace.tsx - Mobile inventory and equipment with contextual actions. */
import React, { useEffect, useState } from 'react';
import type { DrawerLine, CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { createObjectTargetEntries, getGearObjectCandidates } from '../../objects/objectTargetModel';
import { toGearRow, WORN_EQUIPMENT_SLOTS } from '../../utils/gearPanelUtils';
import { useGearPanel } from '../../hooks/useGearPanel';
import { useGearPanelData } from '../../hooks/useGearPanelData';
import { useObjectDragCommands } from '../../hooks/useObjectDragCommands';
import { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { CommandTreeAction } from './CommandTreeAction';
import { createButton } from '../../utils/buttonFactory';
import { isButtonValidForEntity } from '../../utils/actionUtils';
import { buildSelectedGearCommands, hasInventorySnapshot } from '../../utils/selectedGearBatch';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import './MobileGearWorkspace.css';

type Side = 'inventory' | 'worn';
type Container = { line: DrawerLine; selector: string; label: string; source: DrawerLine[] };

// --- Render Section ---
export const MobileGearWorkspace = ({ onClose }: { onClose: () => void }) => {
    const controller = useCommandTreeController('room', undefined, true, { retainPreview: true, followPanelRequests: false });
    const gear = useGearPanel();
    const data = useGearPanelData(true, true);
    const [paths, setPaths] = useState<Record<Side, Container[]>>({ inventory: [], worn: [] });
    const [selected, setSelected] = useState<CommandActionTargetEntry | null>(null);
    const [selection, setSelection] = useState<CommandActionTargetEntry[]>([]);
    const startDrag = useObjectDragCommands({ executeCommand: gear.executeCommand, triggerHaptic: gear.triggerHaptic,
        mouseDragOnMove: true, touchDragOnMove: true, touchDragOnHorizontalMove: true,
        onDrop: (source, target) => {
            const id = target.type === 'container' ? target.containerId : source.parentContainerId;
            if (id) gear.refreshContainer(id);
        } });
    useEffect(() => () => controller.previewEntity(null), [controller.previewEntity]);

    const closeActions = () => { setSelected(null); setSelection([]); controller.previewEntity(null); };
    const openActions = (entry: CommandActionTargetEntry, _element: HTMLElement) => {
        const next = selection.some(item => item.id === entry.id) ? selection.filter(item => item.id !== entry.id) : [...selection, entry];
        setSelection(next); setSelected(next[0] || null); controller.previewEntity(next[0] || null); gear.triggerHaptic?.(10);
    };
    const renderSide = (side: Side) => {
        const path = paths[side];
        const current = path[path.length - 1];
        const lines = current ? gear.containerContents[current.line.id] || [] : side === 'worn' ? gear.displayEqLines : gear.displayInventoryLines;
        const entries: CommandActionTargetEntry[] = current
            ? createObjectTargetEntries(getGearObjectCandidates(lines, 'inventory')).map(item => ({
                id: `${current.line.id}:${item.id}`, label: item.label, keyword: item.selector, context: item.selector,
                category: 'cat-container-item', group: 'inventory', scope: 'self', parentNoun: current.selector,
                parentId: current.line.id, gearRow: toGearRow(item.source as DrawerLine) || undefined,
            }))
            : controller.entries.filter(entry => entry.group === side && entry.gearRow);
        const name = side === 'worn' ? 'Equipment' : 'Inventory';
        const ready = current ? Boolean(gear.containerContents[current.line.id]) : data.status[side === 'worn' ? 'equipment' : 'inventory'] === 'ready';
        const displayEntries: Array<{ entry: CommandActionTargetEntry | null; empty: string }> = side === 'worn' && !current
            ? [...WORN_EQUIPMENT_SLOTS.flatMap(slot => {
                const matching = entries.filter(entry => slot.prefixes.some(prefix => prefix === entry.gearRow?.slot.trim().toLowerCase()));
                return matching.length ? matching.map(entry => ({ entry, empty: '' })) : [{ entry: null, empty: slot.label }];
            }), ...entries.filter(entry => !WORN_EQUIPMENT_SLOTS.some(slot => slot.prefixes.some(prefix => prefix === entry.gearRow?.slot.trim().toLowerCase())))
                .map(entry => ({ entry, empty: '' }))]
            : entries.map(entry => ({ entry, empty: '' }));
        const setPath = (next: Container[]) => { closeActions(); setPaths(previous => ({ ...previous, [side]: next })); };
        return <section className={`mobile-terminal-col ${side === 'inventory' ? 'mobile-terminal-col-actions' : 'mobile-terminal-col-targets'} mobile-gear-side mobile-gear-${side}`} aria-label={name}>
            <header className="mobile-gear-breadcrumb">
                <button type="button" onClick={() => setPath([])}>{name}</button>
                {path.map((item, index) => <React.Fragment key={item.line.id}> › <button type="button" onClick={() => setPath(path.slice(0, index + 1))}>{item.label}</button></React.Fragment>)}
            </header>
            <div className="gear-section-body mobile-gear-list" data-object-drop-row={side}
                data-object-drop-container={current?.line.id} data-object-drop-noun={current?.selector} data-object-drop-label={current?.label}>
                {!ready ? <p className="mobile-terminal-empty">Loading…</p> : displayEntries.length ? displayEntries.map(({ entry, empty }) => {
                    if (!entry) return <div className="mobile-gear-row mobile-gear-empty-slot" key={empty}><span className="mobile-gear-slot">{empty}</span> -</div>;
                    const row = entry.gearRow!;
                    const isContainer = row.isContainer;
                    return <div className={`mobile-gear-row${selection.some(item => item.id === entry.id) ? ' is-selected' : ''}`} key={entry.id} data-object-drop-container={isContainer ? row.line.id : undefined}
                        data-object-drop-noun={isContainer ? entry.context : undefined} data-object-drop-label={isContainer ? entry.label : undefined}>
                        <button type="button" className="mobile-gear-item" onPointerDown={event => startDrag(event, {
                            row: current ? 'inventory' : side, noun: entry.context, label: row.name, itemId: row.line.id,
                            parentContainerNoun: current?.selector, parentContainerId: current?.line.id,
                        })} onClick={event => {
                            if (!isContainer) { openActions(entry, event.currentTarget); return; }
                            if (!gear.containerContents[row.line.id]) {
                                if (gear.expandedContainers.has(row.line.id)) gear.refreshContainer(row.line.id);
                                else gear.toggleContainer(row.line, lines);
                            }
                            setPath([...path, { line: row.line, selector: entry.context, label: row.name, source: lines }]);
                        }} onContextMenu={event => { event.preventDefault(); openActions(entry, event.currentTarget); }}>
                            {side === 'worn' && !current && row.slotLabel && <span className="mobile-gear-slot">{row.slotLabel} </span>}{row.name}
                        </button>
                        {isContainer && <button type="button" className="mobile-gear-more" aria-label={`Actions for ${row.name}`}
                            onClick={event => openActions(entry, event.currentTarget)}>⋯</button>}
                    </div>;
                }) : <p className="mobile-terminal-empty">{current ? 'Empty.' : 'Nothing here.'}</p>}
            </div>
        </section>;
    };
    const actions = selected && controller.activeState.entityId === selected.id
        ? controller.actionGroups.flatMap(group => [
            ...group.buttons,
            ...group.inspectionCommands.map(command => createButton({ id: `item-inspect-${command}`,
                label: command === 'look' ? 'Look' : 'Consider', command: `${command} %n`,
                setId: 'trait-examine', actionType: 'command' }))
        ]).filter((button, index, all) =>
            all.findIndex(other => other.command === button.command) === index)
        : [] as CustomButton[];
    const sharedActions = selection.length <= 1 ? actions : actions.filter(button =>
        /^(?:wear|remove|drop|mend|sell|get)\s+%n\s*$/i.test(button.command) && selection.every(entry => !entry.parentNoun &&
            isButtonValidForEntity(button, entry.id, entry.category, {
                buttons: controller.menuButtons, inlineCategories: controller.game.inlineCategories,
                entities: controller.game.entities, roomNpcs: controller.game.roomNpcs,
                characterInfo: controller.vitals.characterInfo, currentTerrain: controller.game.currentTerrain,
            }, undefined, entry.label)));
    return <section className="command-tree-branch mobile-terminal-picker mobile-gear-workspace" aria-label="Gear">
        <header className="mobile-terminal-focal-bar"><strong className="mobile-terminal-focal-title">Gear</strong>
            <button type="button" className="mobile-terminal-focal-close" aria-label="Close" onClick={onClose}>x</button></header>
        <div className="mobile-terminal-picker-cols mobile-terminal-picker-cols-clean">{renderSide('inventory')}{renderSide('worn')}</div>
        {selected && <div className="mobile-gear-selection-actions" aria-label="Selected item actions">
            <button type="button" onClick={closeActions}>Clear ({selection.length})</button>
            {sharedActions.length ? sharedActions.map(button => selection.length === 1
                ? <div key={button.id} onClick={closeActions}><CommandTreeAction controller={controller} button={button} directObservation /></div>
                : <button type="button" key={button.id} style={{color:getCommandTextColor(button.command, button.setId)}} onClick={() => {
                    const scope = selection[0].group;
                    const ready = scope === 'worn' ? data.status.equipment === 'ready' : hasInventorySnapshot(gear.displayInventoryLines, data.status.inventory);
                    buildSelectedGearCommands(button.command, selection, controller.entries.filter(entry => entry.group === scope), ready, scope)
                        .forEach(command => controller.game.executeCommand(command));
                    closeActions();
                }}>{button.label}</button>) : <span>No shared actions.</span>}
        </div>}
    </section>;
};
