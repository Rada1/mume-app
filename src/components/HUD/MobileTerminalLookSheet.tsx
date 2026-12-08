/** @file MobileTerminalLookSheet.tsx — Concise left-pane Look target sheet + right-pane 3x3 Observe Pad while holding Look. */
import React, { useMemo, useState } from 'react';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useMultiTouchDragScroll } from '../../hooks/useMobileTerminalScroll';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { COMMAND_SEARCH_PACES } from '../../utils/commandTreeSearch';
import { formatNumberedTargetLabel } from '../../utils/numberedTargetLabel';
import { useUIStore } from '../../stores/useUIStore';
import { findSelectedTerminalTarget } from '../../utils/mobileTerminalPointedTarget';

export type ObserveVerbId = 'look' | 'examine' | 'consider' | 'scout' | 'search' | 'watch' | 'track' | 'look-in' | 'flush' | 'reveal';

export interface ObserveVerbSpec {
    id: ObserveVerbId;
    label: string;
    cmd: string;
    gridArea: string;
    immediate?: boolean;
    exitsOnly?: boolean;
    defaultTab?: LookTabId;
}

export const OBSERVE_PAD_VERBS: ObserveVerbSpec[] = [
    { id: 'flush', label: 'Flush', cmd: 'flush', gridArea: '1 / 1' },
    { id: 'examine', label: 'Examine', cmd: 'examine', gridArea: '1 / 2', defaultTab: 'room' },
    { id: 'search', label: 'Search', cmd: 'search', gridArea: '1 / 3', immediate: true },
    { id: 'consider', label: 'Consider', cmd: 'consider', gridArea: '2 / 1', defaultTab: 'room' },
    { id: 'look', label: 'Look', cmd: 'look', gridArea: '2 / 2', defaultTab: 'room' },
    { id: 'watch', label: 'Watch', cmd: 'watch', gridArea: '2 / 3', exitsOnly: true, defaultTab: 'room' },
    { id: 'track', label: 'Track', cmd: 'track', gridArea: '3 / 1', defaultTab: 'room' },
    { id: 'scout', label: 'Scout', cmd: 'scout', gridArea: '3 / 2', exitsOnly: true, defaultTab: 'room' },
    { id: 'reveal', label: 'Reveal', cmd: 'reveal', gridArea: '3 / 3' },
];

export const getObserveVerb = (id: ObserveVerbId): ObserveVerbSpec =>
    OBSERVE_PAD_VERBS.find(v => v.id === id) || OBSERVE_PAD_VERBS.find(v => v.id === 'look')!;

export const getObserveReleaseCommand = (id: ObserveVerbId, targetSent: boolean, canceled: boolean): string | null =>
    targetSent || canceled ? null : `${getObserveVerb(id).cmd}${id === 'flush' || id === 'reveal' ? ' quick' : ''}`;

type LookTabId = 'room' | 'inv' | 'eq' | 'in';

interface LookItem { id: string; label: string; command: string; color?: string; }
interface LookSection { id: string; label: string; items: LookItem[]; }

const toVerbItem = (verbCmd: string, entry: CommandActionTargetEntry): LookItem => {
    const token = entry.parentNoun ? `${entry.context} ${entry.parentNoun}` : (entry.context || entry.keyword);
    return { id: entry.id, label: formatNumberedTargetLabel(entry.label, entry.context), command: `${verbCmd} ${token}`.trim() };
};

// --- Right-Pane 3x3 Observe Pad (overlays map while holding Look) ---
export const MobileTerminalLookPad: React.FC<{ activeVerbId: ObserveVerbId }> = ({ activeVerbId }) => (
    <section className="command-tree-branch mobile-terminal-observe-pad" aria-label="Observe commands">
        <div className="mobile-terminal-observe-grid">
            {OBSERVE_PAD_VERBS.map(verb => (
                <div
                    key={verb.id}
                    data-look-verb={verb.id}
                    style={{ gridArea: verb.gridArea }}
                    className={`mobile-terminal-observe-cell${activeVerbId === verb.id ? ' is-active' : ''}${verb.id === 'look' ? ' is-center' : ''}`}
                >
                    <strong>{verb.label}</strong>
                    {verb.immediate && <span>release</span>}
                </div>
            ))}
        </div>
    </section>
);

// --- Left-Pane Held Look / Observe Target Sheet ---
export const MobileTerminalLookSheet: React.FC<{
    controller: ReturnType<typeof useCommandTreeController>;
    activeVerbId: ObserveVerbId;
    onExecuted: () => void;
    onClose: () => void;
}> = ({ controller, activeVerbId, onExecuted }) => {
    const verb = getObserveVerb(activeVerbId);
    const paceOptions = verb.id === 'flush' || verb.id === 'reveal';
    const [firedId, setFiredId] = useState<string | null>(null);
    const selectedTarget = useUIStore(state => state.selectedTarget);
    const entries = controller.entries || [];
    const pointedTarget = ['look', 'examine', 'consider', 'track'].includes(verb.id)
        ? findSelectedTerminalTarget(entries.filter(entry => entry.scope === 'room'), selectedTarget) : undefined;
    const sections = useMemo<LookSection[]>(() => {
        if (paceOptions) return [{ id: 'pace', label: '', items: COMMAND_SEARCH_PACES.map(pace => ({
            id: pace, label: pace[0].toUpperCase() + pace.slice(1), command: `${verb.cmd} ${pace}`,
        })) }];
        if (verb.immediate) return [];
        const items = entries.filter(entry => entry.scope === 'room' && entry.category !== 'cat-exit'
            && (entry.group === 'players' || entry.group === 'npcs' || entry.group === 'objects')
            && entry.id !== 'command-panel-room')
            .map(entry => ({ ...toVerbItem(verb.cmd, entry), color: controller.targetSelection.colorFor(entry.category) }));
        if (verb.id === 'look') items.unshift({ id: 'look-around', label: 'Around', command: 'look around', color: undefined });
        return items.length ? [{ id: 'room', label: '', items }] : [];
    }, [controller.targetSelection, entries, verb.id, verb.cmd, verb.immediate, paceOptions]);
    const flatItems = useMemo(() => sections.flatMap(s => s.items), [sections]);

    const fireItem = (item: LookItem) => {
        controller.game.triggerHaptic(16);
        setFiredId(item.id);
        window.setTimeout(() => setFiredId(cur => (cur === item.id ? null : cur)), 280);
        executeCommandPanelInput(controller.game, item.command);
        onExecuted();
    };

    const dragScroll = useMultiTouchDragScroll(rowEl => {
        const id = rowEl.dataset.terminalTarget;
        if (!id) return;
        const match = flatItems.find(entry => entry.id === id);
        if (match) fireItem(match);
    });

    return (
        <section className="command-tree-branch terminal-inline-popover mobile-terminal-entity-sheet" aria-label={`${verb.label} targets`}>
            <div className="mobile-terminal-entity-list is-multitouch-scroll" data-terminal-scroll="true" {...dragScroll}>
                {verb.immediate ? (
                    <p className="mobile-terminal-empty">Release right thumb to run <strong>{verb.cmd}</strong>.</p>
                ) : sections.length > 0 ? sections.map(section => (
                    <React.Fragment key={section.id}>
                        {section.label && sections.length > 1 && <div className="mobile-terminal-section-hdr">{section.label}</div>}
                        {section.items.map(item => (
                            <button
                                key={item.id}
                                type="button"
                                data-terminal-target={item.id}
                                aria-pressed={pointedTarget?.id === item.id}
                                className={`mobile-terminal-row${pointedTarget?.id === item.id ? ' is-selected' : ''}${firedId === item.id ? ' is-fired' : ''}`}
                                onClick={() => fireItem(item)}
                            >
                                <span className="mobile-terminal-row-main" style={item.color ? { color: item.color } : undefined}>{firedId === item.id ? `› ${item.label}` : item.label}</span>
                            </button>
                        ))}
                    </React.Fragment>
                )) : (
                    <p className="mobile-terminal-empty">
                        Nothing to observe here.
                    </p>
                )}
            </div>
        </section>
    );
};
