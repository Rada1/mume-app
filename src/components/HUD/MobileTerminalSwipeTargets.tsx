/** @file MobileTerminalSwipeTargets.tsx — Right-pane live target list shown while holding or swiping a left-grid tile. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { TerminalTargetHeading, TerminalTargetRow } from './TerminalTargetLane';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { getTerminalCommandShortLabel, type TerminalTileId } from '../../utils/mobileTerminalDeck';
import { isMobileCommandTargetless } from '../../utils/mobileCommandTiles';
import { useMultiTouchDragScroll } from '../../hooks/useMobileTerminalScroll';
import { isCommandTreeSearchAction } from '../../utils/commandTreeSearch';
import { useScavengeLootSlotStore } from '../../stores/useScavengeLootSlotStore';
import { getTwoArgKind, MobileTerminalStagedTargets } from './MobileTerminalStagedTargets';
import { useUIStore } from '../../stores/useUIStore';
import { getMobileTerminalPointedTarget } from '../../utils/mobileTerminalPointedTarget';

interface MobileTerminalSwipeTargetsProps {
    controller: ReturnType<typeof useCommandTreeController>;
    tile: MobileTerminalTile;
    command: CustomButton;
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    onSelectTarget: (command: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onStagedExecuted: () => void;
    haptic?: (duration: number) => void;
}


// --- Right-Pane Live Two-Handed Target List ---
export const MobileTerminalSwipeTargets: React.FC<MobileTerminalSwipeTargetsProps> = ({
    controller,
    tile,
    command,
    getValidTargetsForCommand,
    onSelectTarget,
    onStagedExecuted,
    haptic,
}) => {
    const twoArgKind = getTwoArgKind(command);
    const toMount = useScavengeLootSlotStore(state => state.toMount);
    const setToMount = useScavengeLootSlotStore(state => state.setToMount);
    const targetless = !twoArgKind && !isCommandTreeSearchAction(command) && (isMobileCommandTargetless(command) || tile.id === 'info');
    const selectedTarget = useUIStore(state => state.selectedTarget);
    const targets = useMemo(
        () => (targetless ? [] : getValidTargetsForCommand(tile.id, command)),
        [command, getValidTargetsForCommand, targetless, tile.id],
    );
    const shortLabel = getTerminalCommandShortLabel(command);
    const pointedTarget = targetless || twoArgKind ? undefined : getMobileTerminalPointedTarget(tile, command, targets, selectedTarget);
    const [pressedId, setPressedId] = useState<string | null>(null);
    const [firedFeedback, setFiredFeedback] = useState<{ id: string; label: string } | null>(null);
    const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    }, []);

    const triggerTarget = (entry: CommandActionTargetEntry, event: React.MouseEvent) => {
        haptic?.(22);
        setFiredFeedback({ id: entry.id, label: entry.label });
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setFiredFeedback(null), 320);
        onSelectTarget(command, entry, event);
    };

    const dragScroll = useMultiTouchDragScroll((rowEl, event) => {
        const targetId = rowEl.dataset.terminalTarget;
        setPressedId(null);
        if (!targetId) return;
        const match = targets.find(entry => entry.id === targetId);
        if (match) {
            triggerTarget(match, event as unknown as React.MouseEvent);
        }
    });

    return (
        <section
            className="command-tree-branch terminal-inline-popover is-ability-side-branch mobile-terminal-targets-branch"
            aria-label={`Targets for ${shortLabel}`}
        >
            <TerminalTargetHeading command={command} targetless={targetless} showCommand={false}>
                {tile.id === 'loot' ? <button type="button" role="switch" aria-label="Loot to mount" aria-checked={toMount} onClick={() => setToMount(!toMount)}>Mount: {toMount ? 'On' : 'Off'}</button>
                    : <small>{twoArgKind ? '2-step' : targetless ? 'release' : 'tap target'}</small>}
            </TerminalTargetHeading>

            {twoArgKind && tile.id !== 'loot' ? (
                <MobileTerminalStagedTargets
                    controller={controller}
                    tileId={tile.id}
                    command={command}
                    kind={twoArgKind}
                    haptic={haptic}
                    onExecuted={onStagedExecuted}
                />
            ) : (
            <div
                className="mobile-terminal-targets-list"
                data-terminal-scroll="true"
                {...dragScroll}
                onPointerDown={event => {
                    const hit = event.target instanceof Element
                        ? event.target.closest<HTMLElement>('[data-terminal-target]')
                        : null;
                    setPressedId(hit?.dataset.terminalTarget || null);
                    dragScroll.onPointerDown(event);
                }}
                onPointerMove={event => {
                    if (pressedId && Math.abs(event.movementY) > 3) setPressedId(null);
                    dragScroll.onPointerMove(event);
                }}
                onPointerUp={event => {
                    setPressedId(null);
                    dragScroll.onPointerUp(event);
                }}
                onPointerCancel={event => {
                    setPressedId(null);
                    dragScroll.onPointerCancel(event);
                }}
            >
                {targetless ? (
                    <p className="mobile-terminal-empty">Release to run &ldquo;{shortLabel}&rdquo;.</p>
                ) : targets.length === 0 ? (
                    <p className="mobile-terminal-empty">No targets available.</p>
                ) : (
                    targets.map(entry => <TerminalTargetRow key={entry.id} entry={entry} tileId={tile.id}
                        selected={pressedId === entry.id || pointedTarget?.id === entry.id} fired={firedFeedback?.id === entry.id}
                        color={controller.targetSelection.colorFor(entry.category)} showSource
                        onClick={event => { event.stopPropagation(); triggerTarget(entry, event); }} />)
                )}
            </div>
            )}
        </section>
    );
};
