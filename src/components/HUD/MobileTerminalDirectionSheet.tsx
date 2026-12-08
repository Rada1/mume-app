/** @file MobileTerminalDirectionSheet.tsx — Concise left-pane held direction actions (Doors first, then Observe). */
import React, { useMemo, useState } from 'react';
import type { CustomButton } from '../../types';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { normalizeExitKey } from '../../utils/gmcpExitUtils';
import { useMultiTouchDragScroll } from '../../hooks/useMobileTerminalScroll';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { DIRECTION_GRID_VERBS } from '../../utils/movementPadSwipeCommands';
import './MobileTerminalDeck.css';
import './MobileTerminalDirectionSheet.css';

const DIR_NAMES: Record<string, string> = { n: 'North', s: 'South', e: 'East', w: 'West', u: 'Up', d: 'Down' };
const DOOR_VERB_ORDER = ['open', 'close', 'unlock', 'lock', 'pick', 'knock', 'bash'];

interface DirAction { id: string; label: string; command: string; section: 'doors' | 'observe'; disabled?: boolean; }

interface MobileTerminalDirectionSheetProps {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    direction: string;
    onExecuted: () => void;
    onClose?: () => void;
}

// --- Concise Left-Pane Held Direction Sheet ---
export const MobileTerminalDirectionSheet: React.FC<MobileTerminalDirectionSheetProps> = ({
    controller,
    tree,
    direction,
    onExecuted,
}) => {
    const [firedId, setFiredId] = useState<string | null>(null);
    const dirKey = normalizeExitKey(direction);
    const dirLabel = DIR_NAMES[dirKey] || direction;
    const disabled = controller.game.gameState !== 'playing' || controller.game.isSpectateMode;

    const exitEntry = useMemo(
        () => controller.entries.find(e => e.category === 'cat-exit' && normalizeExitKey(e.keyword || e.context.replace(/^exit\s+/i, '')) === dirKey),
        [controller.entries, dirKey],
    );
    const hasDoor = Boolean(exitEntry?.hasDoor);

    const actions = useMemo<DirAction[]>(() => {
        const doors: DirAction[] = hasDoor ? [
            ...(tree.grouped[1]?.buttons ?? [])
                .filter(b => tree.sectionFor(b) === 'Doors' && !/^(?:call|say\s+open)(?:\s|$)/i.test(b.command.trim()))
                .sort((a, b) => {
                    const va = a.command.trim().split(/\s+/)[0].toLowerCase();
                    const vb = b.command.trim().split(/\s+/)[0].toLowerCase();
                    const ia = DOOR_VERB_ORDER.indexOf(va);
                    const ib = DOOR_VERB_ORDER.indexOf(vb);
                    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
                })
                .map((b: CustomButton): DirAction => {
                    const verb = b.command.trim().split(/\s+/)[0].toLowerCase();
                    return { id: b.id, label: b.label.replace(/%n/g, '').trim(), command: `${verb} exit ${dirKey}`, section: 'doors', disabled };
                }),
        ] : [];

        const observe: DirAction[] = [
            { id: `look-${dirKey}`, label: 'Look', command: `look ${dirKey}`, section: 'observe', disabled },
            { id: `scout-${dirKey}`, label: 'Scout', command: `scout ${dirKey}`, section: 'observe', disabled: disabled || !exitEntry },
            { id: `watch-${dirKey}`, label: 'Watch', command: `watch ${dirKey}`, section: 'observe', disabled: disabled || !exitEntry },
            { id: `search-${dirKey}`, label: 'Search', command: `search ${dirKey}`, section: 'observe', disabled },
        ];

        return [...doors, ...observe];
    }, [dirKey, disabled, exitEntry, hasDoor, tree]);

    const fireAction = (act: DirAction) => {
        if (act.disabled) return;
        controller.game.triggerHaptic?.(16);
        setFiredId(act.id);
        window.setTimeout(() => setFiredId(cur => (cur === act.id ? null : cur)), 280);
        executeCommandPanelInput(controller.game, act.command);
        onExecuted();
    };

    const dragScroll = useMultiTouchDragScroll(rowEl => {
        const id = rowEl.dataset.terminalTarget;
        if (!id) return;
        const match = actions.find(a => a.id === id);
        if (match) fireAction(match);
    });

    const gridVerbs = [...DIRECTION_GRID_VERBS];
    const emptySlot = gridVerbs.findIndex(verb => !actions.some(action => action.command.split(/\s+/)[0].toLowerCase() === verb));
    if (emptySlot < 0) gridVerbs.push('search');
    else gridVerbs[emptySlot] = 'search';
    return (
        <section className="command-tree-branch terminal-inline-popover mobile-terminal-entity-sheet" aria-label={`${dirLabel} actions`}>
            <div className="mobile-terminal-direction-grid is-multitouch-scroll" data-terminal-scroll="true" {...dragScroll}>
                {gridVerbs.map(verb => {
                    const act = actions.find(action => action.command.split(/\s+/)[0].toLowerCase() === verb);
                    return act ? <button key={verb} type="button" disabled={act.disabled}
                    data-terminal-target={act.id}
                    className={`mobile-terminal-row mobile-terminal-direction-tile is-${act.section}${firedId === act.id ? ' is-fired' : ''}${act.disabled ? ' is-disabled' : ''}`}
                    onClick={() => fireAction(act)}>
                    <span className="mobile-terminal-tile-label">{act.label}</span>
                </button> : <span key={verb} aria-hidden="true" />;
                })}
            </div>
        </section>
    );
};
