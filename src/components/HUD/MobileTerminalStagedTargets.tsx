/** @file MobileTerminalStagedTargets.tsx — 2-slot staged target picker for give, put, get from, and fill. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomButton } from '../../types';
import type { CommandTargetSuggestion } from '../../objects/targetSuggestionTypes';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { TerminalTileId } from '../../utils/mobileTerminalDeck';
import { useCommandTreeTransfer } from '../../hooks/useCommandTreeTransfer';
import { useCommandTreeGetFrom } from '../../hooks/useCommandTreeGetFrom';
import { useMultiTouchDragScroll } from '../../hooks/useMobileTerminalScroll';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';

export type TwoArgKind = 'give' | 'put' | 'get-from' | 'fill';

export const getTwoArgKind = (command: CustomButton | null | undefined): TwoArgKind | null => {
    if (!command) return null;
    const trimmed = command.command.trim().toLowerCase();
    if (/^give(?:\s|$)/.test(trimmed)) return 'give';
    if (/^put(?:\s|$)/.test(trimmed)) return 'put';
    if (/^get\s+from(?:\s|$)/.test(trimmed) || command.id === 'mobile-terminal-get-from') return 'get-from';
    if (/^fill(?:\s|$)/.test(trimmed)) return 'fill';
    return null;
};

interface StageEntry {
    key: string;
    label: string;
    value: string;
    meta?: string;
    raw?: CommandTargetSuggestion;
    category?: string;
}

interface MobileTerminalStagedTargetsProps {
    controller: ReturnType<typeof useCommandTreeController>;
    tileId: TerminalTileId;
    command: CustomButton;
    kind: TwoArgKind;
    haptic?: (duration: number) => void;
    onExecuted: () => void;
}

const META_CONFIG: Record<TwoArgKind, { verb: string; prep: string; arg1Label: string; arg2Label: string; defaultStep: 1 | 2 }> = {
    give: { verb: 'give', prep: 'to', arg1Label: 'Item', arg2Label: 'To', defaultStep: 1 },
    put: { verb: 'put', prep: 'in', arg1Label: 'Item', arg2Label: 'In', defaultStep: 1 },
    'get-from': { verb: 'get', prep: 'from', arg1Label: 'Item', arg2Label: 'From', defaultStep: 2 },
    fill: { verb: 'fill', prep: 'from', arg1Label: 'Vessel', arg2Label: 'Source', defaultStep: 1 },
};

// --- Two-Slot Staged Target Component ---
export const MobileTerminalStagedTargets: React.FC<MobileTerminalStagedTargetsProps> = ({
    controller,
    tileId,
    command,
    kind,
    haptic,
    onExecuted,
}) => {
    const cfg = META_CONFIG[kind];
    const transfer = useCommandTreeTransfer(controller, command);
    const getFrom = useCommandTreeGetFrom(controller);

    const [activeStep, setActiveStep] = useState<1 | 2>(cfg.defaultStep);
    const [arg1, setArg1] = useState<StageEntry | null>(null);
    const [arg2, setArg2] = useState<StageEntry | null>(null);
    const [arg2Pinned, setArg2Pinned] = useState(false);
    const [firedKey, setFiredKey] = useState<string | null>(null);
    const flashRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setActiveStep(META_CONFIG[kind].defaultStep);
        setArg1(null);
        setArg2(null);
        setArg2Pinned(false);
    }, [kind, command.command]);

    useEffect(() => () => {
        if (flashRef.current) clearTimeout(flashRef.current);
    }, []);

    const flash = (key: string) => {
        setFiredKey(key);
        if (flashRef.current) clearTimeout(flashRef.current);
        flashRef.current = setTimeout(() => setFiredKey(null), 280);
    };

    const arg1List = useMemo<StageEntry[]>(() => {
        if (kind === 'give' || kind === 'put') {
            return transfer.sources
                .filter(src => !arg2 || (src.key !== arg2.key && (!src.objectId || src.objectId !== arg2.raw?.objectId)))
                .map(src => ({ key: src.key, label: src.label, value: src.value, meta: src.value === 'all' ? 'all' : 'inv', raw: src }));
        }
        if (kind === 'get-from') {
            return getFrom.items.map(item => ({
                key: item.key,
                label: item.label,
                value: item.value,
                meta: item.value === 'all' ? 'all' : 'inside',
                raw: item,
            }));
        }
        return (controller.entries || [])
            .filter(e => e.group === 'inventory')
            .map(e => ({ key: e.id, label: e.label, value: e.context, meta: 'inv', category: e.category }));
    }, [arg2, controller.entries, getFrom.items, kind, transfer.sources]);

    const arg2List = useMemo<StageEntry[]>(() => {
        if (kind === 'give') {
            return transfer.sections.flatMap(sec =>
                sec.targets.map(t => ({ key: t.key, label: t.label, value: t.value, meta: t.meta === 'cat-ally' ? 'pc' : 'npc', raw: t }))
            );
        }
        if (kind === 'put') {
            return transfer.containers
                .filter(c => !arg1 || (c.key !== arg1.key && (!c.objectId || c.objectId !== arg1.raw?.objectId)))
                .map(c => ({ key: c.key, label: c.label, value: c.value, meta: c.meta, raw: c }));
        }
        if (kind === 'get-from') {
            const metaFilter = tileId === 'equipped' ? 'worn' : tileId === 'inventory' ? 'inventory' : tileId === 'room' ? 'room' : null;
            return getFrom.fromSections
                .filter(sec => !metaFilter || sec.meta === metaFilter)
                .flatMap(sec =>
                    sec.targets.filter(t => tileId !== 'loot' || (sec.meta === 'room' && t.category === 'corpse')).map(t => ({ key: t.key, label: t.label, value: t.value, meta: t.meta, raw: t }))
                );
        }
        return (controller.entries || [])
            .filter(e => (e.group === 'objects' && e.scope === 'room' && e.category !== 'cat-exit') || e.group === 'inventory')
            .filter(e => !arg1 || e.id !== arg1.key)
            .map(e => ({ key: e.id, label: e.label, value: e.context, meta: e.group === 'inventory' ? 'inv' : 'room', category: e.category }));
    }, [arg1, controller.entries, getFrom.fromSections, kind, tileId, transfer.containers, transfer.sections]);

    const firePair = (a1: StageEntry, a2: StageEntry, event: React.MouseEvent, rowKey: string) => {
        haptic?.(22);
        flash(rowKey);
        if (kind === 'get-from' && a1.raw) {
            getFrom.getItem(a1.raw);
        } else if ((kind === 'give' || kind === 'put') && a1.raw && a2.raw) {
            transfer.transferDirect(a1.raw, a2.raw, event);
        } else {
            executeCommandPanelInput(controller.game, `${cfg.verb} ${a1.value} ${a2.value}`.trim());
        }
        onExecuted();
    };

    const handlePick = (entry: StageEntry, event: React.MouseEvent) => {
        if (activeStep === 1) {
            if (arg2) {
                firePair(entry, arg2, event, entry.key);
                setArg1(null);
            } else {
                haptic?.(10);
                setArg1(entry);
                setActiveStep(2);
            }
            return;
        }
        if (kind === 'get-from' && entry.raw) {
            haptic?.(10);
            getFrom.selectContainer(entry.raw as Parameters<typeof getFrom.selectContainer>[0]);
            setArg2(entry);
            setArg2Pinned(true);
            setActiveStep(1);
            return;
        }
        if (arg1) {
            const chosenA1 = arg1;
            setArg1(null);
            setArg2(entry);
            setArg2Pinned(false);
            setActiveStep(1);
            firePair(chosenA1, entry, event, entry.key);
        } else {
            haptic?.(10);
            setArg2(entry);
            setArg2Pinned(true);
            setActiveStep(1);
        }
    };

    const entries = activeStep === 1 ? arg1List : arg2List;
    const dragScroll = useMultiTouchDragScroll((rowEl, event) => {
        const key = rowEl.dataset.stageKey;
        if (!key) return;
        const match = entries.find(e => e.key === key);
        if (match) handlePick(match, event as unknown as React.MouseEvent);
    });

    const slotTap = (step: 1 | 2) => ({
        onPointerUp: (e: React.PointerEvent) => { e.stopPropagation(); setActiveStep(step); },
        onClick: (e: React.MouseEvent) => { e.stopPropagation(); setActiveStep(step); },
    });

    return (
        <div className="mobile-terminal-staged">
            <div className="mobile-terminal-stage-slots">
                <button
                    type="button"
                    className={`mobile-terminal-slot-btn${activeStep === 1 ? ' is-active' : ''}${arg1 ? ' is-filled' : ''}`}
                    {...slotTap(1)}
                >
                    {arg1 ? arg1.value : `${cfg.arg1Label}?`}
                </button>
                <span className="mobile-terminal-slot-prep">{cfg.prep}</span>
                <button
                    type="button"
                    className={`mobile-terminal-slot-btn${activeStep === 2 ? ' is-active' : ''}${arg2Pinned ? ' is-pinned' : arg2 ? ' is-filled' : ''}`}
                    {...slotTap(2)}
                >
                    {arg2 ? (arg2Pinned ? `* ${arg2.value}` : arg2.value) : `${cfg.arg2Label}?`}
                </button>
            </div>

            <div className="mobile-terminal-targets-list" data-terminal-scroll="true" {...dragScroll}>
                {kind === 'get-from' && activeStep === 1 && getFrom.loading ? (
                    <p className="mobile-terminal-empty">Inspecting {arg2?.label || 'container'}…</p>
                ) : entries.length === 0 ? (
                    <p className="mobile-terminal-empty">
                        {kind === 'get-from' && activeStep === 1 && !arg2
                            ? 'Pick a container first.'
                            : `No ${activeStep === 1 ? cfg.arg1Label.toLowerCase() : cfg.arg2Label.toLowerCase()} targets.`}
                    </p>
                ) : (
                    entries.map(entry => {
                        const isHi = firedKey === entry.key
                            || (activeStep === 1 && arg1?.key === entry.key)
                            || (activeStep === 2 && arg2?.key === entry.key);
                        return (
                            <button
                                key={entry.key}
                                type="button"
                                data-stage-key={entry.key}
                                className={`mobile-terminal-row${isHi ? ' is-selected' : ''}`}
                                onClick={event => { event.stopPropagation(); handlePick(entry, event); }}
                            >
                                <span className="mobile-terminal-row-main" style={{ color: controller.targetSelection.colorFor(entry.category || entry.raw?.category || (entry.raw?.meta?.startsWith('cat-') ? entry.raw.meta : 'cat-inventory-object')) }}>{isHi ? '› ' : ''}{entry.label}</span>
                                {entry.meta && <span className="mobile-terminal-row-meta">{entry.meta}</span>}
                            </button>
                        );
                    })
                )}
            </div>

            {arg2 && (
                <div className="mobile-terminal-stage-footer">
                    <span>{arg2Pinned ? `Pinned ${cfg.prep} ${arg2.value}` : `Last: ${arg2.value}`}</span>
                    <button
                        type="button"
                        className="mobile-terminal-stage-pin"
                        onPointerUp={e => {
                            e.stopPropagation();
                            if (arg2Pinned) { setArg2(null); setArg2Pinned(false); if (kind === 'get-from') setActiveStep(2); }
                            else setArg2Pinned(true);
                        }}
                    >
                        {arg2Pinned ? '[unpin]' : `[pin ${arg2.value}]`}
                    </button>
                </div>
            )}
        </div>
    );
};
