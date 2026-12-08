/** @file MobileTerminalEntitySheet.tsx — Left-pane (50%) inline log entity action card keeping the map live on the right. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PopoverState } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { getMobileQuickTarget, type MobileQuickAction } from '../../utils/mobileQuickTargetActions';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';

interface MobileTerminalEntitySheetProps {
    controller: ReturnType<typeof useCommandTreeController>;
    popoverState: PopoverState;
    onClose: () => void;
}

const getKindLabel = (kind: string, category: string): string => {
    if (category === 'cat-ally' || category === 'cat-ally-remote') return 'player';
    if (category === 'cat-enemy') return 'enemy';
    if (category === 'cat-npc') return 'npc';
    if (category === 'cat-mount') return 'mount';
    if (kind === 'corpse') return 'corpse';
    if (kind === 'exit' || category === 'cat-exit') return 'exit';
    if (category === 'cat-worn-object') return 'equipped';
    if (category === 'cat-inventory-object') return 'inventory';
    return 'object';
};

// --- Left-Pane Inline Entity Sheet ---
export const MobileTerminalEntitySheet: React.FC<MobileTerminalEntitySheetProps> = ({
    controller,
    popoverState,
    onClose,
}) => {
    const [firedCmd, setFiredCmd] = useState<string | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (timerRef.current) clearTimeout(timerRef.current);
    }, []);

    const { entry, model, actions } = useMemo(() => {
        const liveEntry = controller.entries.find(e =>
            e.id === popoverState.entityId
            || (popoverState.context && e.context.toLowerCase() === popoverState.context.toLowerCase())
        );
        const category = liveEntry?.category || popoverState.category || popoverState.setId || 'cat-room-object';
        const resolvedEntry: CommandActionTargetEntry = liveEntry || {
            id: popoverState.entityId || popoverState.context || 'inline-target',
            label: popoverState.displayName || popoverState.context || 'Target',
            keyword: popoverState.keyword || popoverState.context || '',
            context: popoverState.context || popoverState.keyword || '',
            category,
            group: category === 'cat-inventory-object' ? 'inventory' : category === 'cat-worn-object' ? 'worn' : 'objects',
            scope: category === 'cat-ally-remote' ? 'remote' : 'room',
            parentNoun: popoverState.parentNoun,
            hasDoor: popoverState.hasDoor,
        };
        const quick = getMobileQuickTarget(resolvedEntry, controller.game.inlineCategories || [], controller.vitals.characterInfo);
        const list: MobileQuickAction[] = [];
        const canExamine = Boolean(
            quick.target
            && resolvedEntry.category !== 'cat-room'
            && quick.kind !== 'exit'
            && resolvedEntry.scope !== 'remote'
            && resolvedEntry.category !== 'cat-ally-remote'
        );
        if (canExamine && !quick.actions.some(a => /^examine(?:\s|$)/i.test(a.command))) {
            list.push({ label: 'Examine', command: `examine ${quick.target}` });
        }
        list.push(...quick.actions);
        return { entry: resolvedEntry, model: quick, actions: list };
    }, [controller.entries, controller.game.inlineCategories, controller.vitals.characterInfo, popoverState]);

    const label = popoverState.displayName || entry.label || popoverState.context || 'Target';
    const entityColor = popoverState.accentColor || controller.targetSelection.colorFor(entry.category) || '#f5e6b3';
    const kindLabel = getKindLabel(model.kind, entry.category);

    const runAction = (action: MobileQuickAction) => {
        controller.game.triggerHaptic(16);
        setFiredCmd(action.command);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setFiredCmd(null), 260);
        executeCommandPanelInput(controller.game, action.command);
    };

    return (
        <section
            className="command-tree-branch mobile-terminal-entity-sheet"
            aria-label={`Actions for ${label}`}
        >
            <header className="mobile-terminal-entity-hdr">
                <div className="mobile-terminal-entity-title">
                    <span className="mobile-terminal-entity-name" style={{ color: entityColor }}>{label}</span>
                    <span className="mobile-terminal-entity-kind">{kindLabel}</span>
                </div>
                <button
                    type="button"
                    className="mobile-terminal-entity-close"
                    aria-label="Close entity actions"
                    onClick={onClose}
                >
                    ×
                </button>
            </header>

            <div className="mobile-terminal-entity-list">
                {actions.length === 0 ? (
                    <p className="mobile-terminal-empty">No actions available.</p>
                ) : (
                    actions.map(action => {
                        const isFired = firedCmd === action.command;
                        return (
                            <button
                                key={`${action.label}:${action.command}`}
                                type="button"
                                className={`mobile-terminal-entity-row${isFired ? ' is-selected' : ''}`}
                                onClick={() => runAction(action)}
                            >
                                <span style={{ color: getCommandTextColor(action.command) }}>
                                    {isFired ? '› ' : ''}{action.label}
                                </span>
                                <span className="mobile-terminal-entity-cmd">{action.command}</span>
                            </button>
                        );
                    })
                )}
                {controller.shop.atShop && entry.group === 'inventory' && !entry.parentNoun && model.target && model.target !== 'all' && <section aria-label="Shop actions">
                    {(['sell', 'value', 'mend'] as const).map(verb => <button key={verb} type="button" className="mobile-terminal-entity-row" onClick={() => runAction({ label: verb, command: `${verb} ${model.target}` })}>
                        <span style={{ color: getCommandTextColor(verb) }}>{verb[0].toUpperCase() + verb.slice(1)}</span><span className="mobile-terminal-entity-cmd">{verb} {model.target}</span>
                    </button>)}
                </section>}
            </div>
        </section>
    );
};
