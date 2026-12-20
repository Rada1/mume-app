/** @file PinnedGearReport.tsx - Compact gear overlay panel above the live log. */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUI } from '../../context/GameContext';
import { usePanelData } from '../../hooks/usePanelData';
import { useGearPanel } from '../../hooks/useGearPanel';
import type { DrawerLine } from '../../types';
import { getCommandGearActionTargets } from '../../objects/commandActionTargetModel';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { useUIStore } from '../../stores/useUIStore';
import { LineItem } from '../Drawers/LineItem';
import { isItemContainer } from '../../utils/gameUtils';
import { classifyItemTier } from '../../utils/itemTier';
import { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { isButtonValidForEntity } from '../../utils/actionUtils';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { CommandTreeAction } from '../HUD/CommandTreeAction';
import { buildSelectedGearCommands, hasInventorySnapshot } from '../../utils/selectedGearBatch';
import { COMMAND_TREE_SHOP_BUTTONS } from '../../utils/commandTreeShop';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import './PinnedGearReport.css';

const GEAR_CONDITIONS = new Set([
    'flawless', 'well-maintained', 'satisfactory', 'worn',
    'marred', 'neglected', 'unavailing', 'damaged', 'broken'
]);

const parseGearSideRow = (rawText: string, rawPrefix?: string) => {
    let text = rawText.replace(/<\/?object[^>]*>/gi, '').replace(/^\|?\s*/, '').trim();
    let slot = '';
    const prefixText = (rawPrefix || '').replace(/<\/?[^>]+>/g, m => m).trim();
    const prefixMatch = prefixText.match(/<([^>]+)>/);
    if (prefixMatch) {
        slot = prefixMatch[1].replace(/^worn\s+(?:as|on|about|around)\s+/i, '').trim();
    } else {
        const slotMatch = text.match(/^<([^>]+)>\s*/);
        if (slotMatch) {
            slot = slotMatch[1].replace(/^worn\s+(?:as|on|about|around)\s+/i, '').trim();
            text = text.slice(slotMatch[0].length).trim();
        }
    }
    let condition = '';
    const condMatch = text.match(/\s*\(([^)]+)\)\s*$/);
    if (condMatch && GEAR_CONDITIONS.has(condMatch[1].trim().toLowerCase())) {
        condition = condMatch[1].trim().toLowerCase();
        text = text.slice(0, condMatch.index).trim();
    }
    const name = text.replace(/^(?:a|an)\s+/i, '');
    return { slot, name, condition };
};

// --- Report display ---
export const PinnedGearReport = ({ onLogClick }: { onLogClick: React.MouseEventHandler<HTMLDivElement> }) => {
    const report = usePinnedGearReportStore(state => state.report);
    const popoverState = useUIStore(state => state.popoverState);
    const activeEntityId = popoverState?.entityId;
    const activeContext = popoverState?.context;
    const { displayEqLines, displayInventoryLines } = useUI();
    const data = usePanelData();
    const gear = useGearPanel();
    const controller = useCommandTreeController('room', undefined, true, { retainPreview: true, followPanelRequests: false });
    const [selection, setSelection] = useState<CommandActionTargetEntry[]>([]);
    const [allMode, setAllMode] = useState(false);
    const [moneySelected, setMoneySelected] = useState(false);
    const [moneyCurrency, setMoneyCurrency] = useState<'gold' | 'silver' | 'copper'>('gold');
    const [moneyAmount, setMoneyAmount] = useState('1');
    const [giveOpen, setGiveOpen] = useState(false);
    const [path, setPath] = useState<Array<{ line: DrawerLine; selector: string }>>([]);
    const [loading, setLoading] = useState<{ line: DrawerLine; selector: string; previous: DrawerLine[] | undefined } | null>(null);
    useEffect(() => { setPath([]); setLoading(null); setSelection([]); setAllMode(false); setMoneySelected(false); setGiveOpen(false); }, [report]);
    useEffect(() => { setGiveOpen(false); }, [selection.length, moneySelected]);
    useEffect(() => {
        if (!loading) return;
        const contents = gear.containerContents[loading.line.id];
        if (contents && contents !== loading.previous) {
            setPath(previous => [...previous, { line: loading.line, selector: loading.selector }]);
            setLoading(null);
        }
    }, [gear.containerContents, loading]);
    useEffect(() => { if (report) data.request(report, true); }, [report, data.request]);
    useEffect(() => { if (report) data.request(report); }, [report, data.request, data.revision]);
    const entries = useMemo(() => getCommandGearActionTargets(displayEqLines, displayInventoryLines), [displayEqLines, displayInventoryLines]);
    const selected = selection[0];
    const actions = selected && controller.activeState.entityId === selected.id ? controller.actionGroups.flatMap(group => group.buttons).filter((button, index, all) => all.findIndex(other => other.command === button.command) === index) : [];
    const sharedActions = (selection.length <= 1 ? actions : actions.filter(button => /^(?:wear|remove|drop|get|light)\s+%n\s*$/i.test(button.command) && selection.every(entry => !entry.parentNoun && isButtonValidForEntity(button, entry.id, entry.category, {
        buttons: controller.menuButtons, inlineCategories: controller.game.inlineCategories, entities: controller.game.entities,
        roomNpcs: controller.game.roomNpcs, characterInfo: controller.vitals.characterInfo, currentTerrain: controller.game.currentTerrain,
    }, undefined, entry.label)))).filter(button => !/^(?:sell|mend|value|give)\s/i.test(button.command) && (!allMode || !/^(?:consider|con|examine|look)\b/i.test(button.command)));
    const shopActions = report === 'inventory' && !path.length && selected && controller.shop?.atShop
        ? COMMAND_TREE_SHOP_BUTTONS.filter(button => /^(?:sell|mend|value)\s/i.test(button.command)) : [];
    const showGive = report === 'inventory' && !path.length && (Boolean(selected) || moneySelected);
    const moneyAmountValid = /^[1-9]\d*$/.test(moneyAmount.trim());
    const giveRecipients = useMemo(() => (controller.entries || []).filter(entry =>
        entry.scope === 'room' && ['players', 'npcs'].includes(entry.group)
        && entry.keyword.toLowerCase() !== 'self'
        && entry.label.toLowerCase() !== controller.game.characterName?.toLowerCase()
    ), [controller.entries, controller.game.characterName]);
    if (!report) return null;
    const equipment = report === 'equipment';
    const current = path.at(-1);
    const lines = current ? gear.containerContents[current.line.id] || [] : equipment ? displayEqLines : displayInventoryLines;
    const category = current ? 'cat-container-item' : equipment ? 'cat-worn-object' : 'cat-inventory-object';
    const selectableEntries = entries.filter(entry => entry.group === (equipment ? 'worn' : 'inventory'));
    const useSelectAll = Boolean(!current && selectableEntries.length);
    const allSelected = useSelectAll && selectableEntries.every(entry => selection.some(item => item.id === entry.id));
    const allLine: DrawerLine | null = lines.length && !useSelectAll ? {
        id: `pinned-gear-all-${current?.line.id || report}`,
        stableId: `pinned-gear-all-${current?.line.id || report}`,
        entityId: `pinned-gear-all-${current?.line.id || report}`,
        text: 'All',
        html: 'All',
        isItem: true,
        context: 'all',
    } : null;
    const displayLines = allLine ? [allLine, ...lines] : lines;
    const portraitHost = document.querySelector<HTMLElement>('.app-container.is-mobile.retro-mobile-terminal-deck:has(:is(#portrait-panel-toggles, #landscape-panel-toggles))');
    const desktopTuiMode = !current;
    const itemCount = selectableEntries.length;
    const content = <section className="pinned-gear-report" data-gear-inspection="true" aria-label={`Pinned ${report}`}>
        {loading && <div className="pinned-gear-loading" role="status">Loading…</div>}
        <div className="pinned-gear-report-lines" onClick={onLogClick}>
            {desktopTuiMode ? (
                lines.length > 0 && (
                    <div className="pinned-gear-meta-bar">
                        <span>
                            {itemCount} {equipment ? 'worn' : 'items'}
                            {useSelectAll && (
                                <>
                                    {' · '}
                                    <button
                                        type="button"
                                        className="pinned-gear-inline-select-all"
                                        aria-pressed={allSelected}
                                        onClick={event => {
                                            event.stopPropagation();
                                            const next = allSelected ? [] : selectableEntries;
                                            setAllMode(!allSelected);
                                            setMoneySelected(false);
                                            setSelection(next);
                                            controller.previewEntity(next[0] || null);
                                        }}
                                    >
                                        (all)
                                    </button>
                                </>
                            )}
                        </span>
                        {useSelectAll && !equipment && (
                            <button
                                type="button"
                                className={`pinned-gear-money-row${moneySelected ? ' is-selected' : ''}`}
                                aria-pressed={moneySelected}
                                onClick={event => {
                                    event.stopPropagation();
                                    setSelection([]);
                                    controller.previewEntity(null);
                                    setMoneySelected(prev => !prev);
                                }}
                            >
                                Money
                            </button>
                        )}
                    </div>
                )
            ) : (
                useSelectAll && !equipment && <div className="pinned-gear-top-controls">
                    <button type="button" className={`pinned-gear-money-row${moneySelected ? ' is-selected' : ''}`} aria-pressed={moneySelected} onClick={event => {
                        event.stopPropagation();
                        setSelection([]); controller.previewEntity(null); setMoneySelected(prev => !prev);
                    }}>Money</button>
                </div>
            )}
            {current && <button type="button" className="pinned-gear-back" onClick={() => setPath(previous => previous.slice(0, -1))}>‹ Back</button>}
            {current && !gear.containerContents[current.line.id] ? <p>Loading.</p> : data.status[report] === 'loading' && !lines.length && !current ? <p>Loading…</p> : displayLines.length ? displayLines.map(line => {
                if (current && /^\s*when you look (?:in|inside)\b/i.test(line.text)) return null;
                const entry = entries.find(item => item.gearRow?.line === line || item.id === (line.entityId || line.stableId || line.id));
                const rowEntityId = entry?.id || line.entityId || line.stableId || line.id;
                const rowContext = entry?.context || line.context;
                const isSelected = selection.some(item => item.id === rowEntityId) || Boolean(!selection.length && line.isItem && ((activeEntityId && rowEntityId === activeEntityId) || (!activeEntityId && activeContext && rowContext === activeContext)));
                const isLocationHeader = !current && /^(?:you are (?:carrying|using)|you have)(?:\s*(?::|\.\.\.))?\s*$/i.test(line.text.trim());
                if (desktopTuiMode && isLocationHeader) return null;
                if (desktopTuiMode && line.isItem) {
                    const parsed = parseGearSideRow(line.text, line.prefix);
                    const tier = classifyItemTier(line.text);
                    const isSpecial = Boolean(tier?.tier);
                    const isContainer = isItemContainer(line.text);
                    return (
                        <div
                            key={line.stableId || line.id}
                            className={`pinned-gear-item-row is-tui-row${isSelected ? ' is-selected' : ''}`}
                            onClick={event => {
                                if (entry && !(event.target as Element).closest('button, a')) {
                                    event.stopPropagation();
                                    const next = selection.some(item => item.id === entry.id)
                                        ? selection.filter(item => item.id !== entry.id)
                                        : [...selection, entry];
                                    setAllMode(false);
                                    setMoneySelected(false);
                                    setSelection(next);
                                    controller.previewEntity(next[0] || null);
                                }
                            }}
                        >
                            <div className="pinned-gear-tui-left">
                                {parsed.slot && <span className="pinned-gear-slot">{parsed.slot}</span>}
                                <span className={`pinned-gear-name${isSpecial ? ' is-special' : ''}`}>{parsed.name}</span>
                            </div>
                            <div className="pinned-gear-tui-right">
                                {parsed.condition && (
                                    <span className="pinned-gear-cond" data-cond={parsed.condition}>
                                        {parsed.condition}
                                    </span>
                                )}
                                {isContainer && (
                                    <button
                                        type="button"
                                        className="pinned-gear-chevron"
                                        aria-label="Open container"
                                        title={`Open ${parsed.name}`}
                                        onClick={event => {
                                            event.stopPropagation();
                                            if (loading) return;
                                            setLoading({ line, selector: entry?.context || line.context || '', previous: gear.containerContents[line.id] });
                                            if (gear.expandedContainers.has(line.id)) gear.refreshContainer(line.id);
                                            else gear.toggleContainer(line, lines);
                                        }}
                                    >
                                        &rsaquo;
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                }
                return <div key={line.stableId || line.id} className={`${line.isItem ? `pinned-gear-item-row${isSelected ? ' is-selected' : ''}` : ''}${isLocationHeader ? ' pinned-gear-location-header' : ''}`} onClick={event => {
                    if (entry && line.isItem && !current && !(event.target as Element).closest('button, a')) {
                        event.stopPropagation();
                        const next = selection.some(item => item.id === entry.id) ? selection.filter(item => item.id !== entry.id) : [...selection, entry];
                        setAllMode(false); setMoneySelected(false); setSelection(next); controller.previewEntity(next[0] || null); return;
                    }
                    if (!line.isItem || !(event.target instanceof Element) || event.target.closest('.inline-btn, button, a')) return;
                    const target = event.currentTarget.querySelector<HTMLElement>('.inline-btn[data-action="menu"]');
                    if (!target) return;
                    event.stopPropagation();
                    target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: event.clientX, clientY: event.clientY }));
                }}><LineItem line={isLocationHeader ? { ...line, prefix: undefined } : entry ? { ...line, context: entry.context, entityId: entry.id } : line} category={category} parentNoun={current?.selector} onToggleExpand={() => {
                    if (loading) return;
                    setLoading({ line, selector: entry?.context || line.context || '', previous: gear.containerContents[line.id] });
                    if (gear.expandedContainers.has(line.id)) gear.refreshContainer(line.id);
                    else gear.toggleContainer(line, lines);
                }} />{isLocationHeader && <button type="button" className="pinned-gear-inline-select-all" aria-pressed={allSelected}
                    onClick={event => { event.stopPropagation(); const next = allSelected ? [] : selectableEntries; setAllMode(!allSelected); setMoneySelected(false); setSelection(next); controller.previewEntity(next[0] || null); }}>(all)</button>}</div>;
            }) : <p>No items.</p>}
        </div>
        {(selected || moneySelected) && <div className="pinned-gear-selection-actions" aria-label="Selected item actions"><button type="button" onClick={() => {setSelection([]); setMoneySelected(false); setGiveOpen(false); controller.previewEntity(null);}}>{moneySelected ? 'Clear (Money)' : `Clear (${selection.length})`}</button>
            {shopActions.map(button => <button key={button.id} type="button" style={{color:getCommandTextColor(button.command, button.setId)}} onClick={() => {
                buildSelectedGearCommands(button.command, selection, entries.filter(item => item.group === 'inventory'), hasInventorySnapshot(displayInventoryLines, data.status.inventory)).forEach(command => gear.executeCommand(command));
                setSelection([]); controller.previewEntity(null);
            }}>{button.label}</button>)}
            {showGive && <div className="pinned-gear-give-menu">
                <button type="button" aria-haspopup="menu" aria-expanded={giveOpen} style={{color:getCommandTextColor('give %n', 'items')}} onClick={() => setGiveOpen(open => !open)}>Give</button>
                {giveOpen && <div className="pinned-gear-give-popover" role="menu" aria-label="Give recipients">
                    {moneySelected && <div className="pinned-gear-money-controls" onClick={event => event.stopPropagation()}>
                        <div className="pinned-gear-money-currencies" role="group" aria-label="Currency">
                            {(['gold', 'silver', 'copper'] as const).map(unit => <button key={unit} type="button" aria-pressed={moneyCurrency === unit} onClick={() => setMoneyCurrency(unit)}>{unit[0].toUpperCase() + unit.slice(1)}</button>)}
                        </div>
                        <div className="pinned-gear-money-amount">
                            <input type="number" min={1} inputMode="numeric" aria-label="Money amount" value={moneyAmount} onChange={event => setMoneyAmount(event.target.value)} />
                            {['1', '5', '10', '20', '50', '100'].map(preset => <button key={preset} type="button" aria-pressed={moneyAmount === preset} onClick={() => setMoneyAmount(preset)}>{preset}</button>)}
                        </div>
                    </div>}
                    {giveRecipients.length ? giveRecipients.map(recipient => <button key={recipient.id} type="button" role="menuitem" disabled={moneySelected && !moneyAmountValid} onClick={() => {
                        if (moneySelected) gear.executeCommand(`give ${moneyAmount.trim()} ${moneyCurrency} ${recipient.context}`);
                        else buildSelectedGearCommands(`give %n ${recipient.context}`, selection, entries.filter(item => item.group === 'inventory'), hasInventorySnapshot(displayInventoryLines, data.status.inventory)).forEach(command => gear.executeCommand(command));
                        setGiveOpen(false); setMoneySelected(false); setSelection([]); controller.previewEntity(null);
                    }}>{recipient.label}</button>) : <span className="pinned-gear-give-empty">No recipients here.</span>}
                </div>}
            </div>}
            {sharedActions.map(button => selection.length === 1 ? <div key={button.id} onClick={() => setSelection([])}><CommandTreeAction controller={controller} button={button} directObservation /></div>
                : <button key={button.id} type="button" style={{color:getCommandTextColor(button.command, button.setId)}} onClick={() => { const scope = selection[0].group; const ready = scope === 'worn' ? data.status.equipment === 'ready' : hasInventorySnapshot(displayInventoryLines, data.status.inventory); (allMode ? [button.command.replace(/%n/g, 'all')] : buildSelectedGearCommands(button.command, selection, entries.filter(item => item.group === scope), ready, scope)).forEach(command => gear.executeCommand(command)); setSelection([]); setAllMode(false); }}>{button.label}</button>)}
        </div>}
    </section>;
    const desktopHost = document.querySelector<HTMLElement>('.app-container:not(.is-mobile)');
    const host = portraitHost || desktopHost;
    return host ? createPortal(content, host) : content;
};
