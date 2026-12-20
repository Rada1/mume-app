/**
 * @file MovementPad.tsx
 * @description Directional controls for map overlays and the mobile command guide.
 */

import { useMovementFeedback } from '../../hooks/interactions/useHaptics';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUIStore } from '../../stores/useUIStore';
import { AsciiFrame } from '../AsciiFrame';
import React, { FC } from 'react';
import { heldTargetPreviewRef } from '../../utils/heldTargetPreview';
import {
    ArrowUp, ArrowDown, ArrowLeft, ArrowRight,
    ChevronsUp, ChevronsDown, Eye, DoorOpen, Map, CircleAlert, UserRound
} from 'lucide-react';
import { useCommandDispatch } from '../../context/GameContext';
import { useActiveRoomExits } from '../../stores/useActiveGameState';
import { useWimpyThresholdControl } from '../../hooks/useWimpyThresholdControl';
import { usePressAndHold } from '../../hooks/usePressAndHold';
import { useMovementPadSwipe } from '../../hooks/useMovementPadSwipe';
import type { SwipeDirection } from '../../types';
import { useMovementPadExits } from '../../hooks/useMovementPadExits';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { matchesTutorialCommand } from '../../utils/tutorialHintCommands';
import { applyTacticalCommandPrefix } from '../../stores/useTacticalCommandPrefixStore';
import { useTerminalTargetColor } from '../../hooks/useTerminalTargetColor';
import { getMobileTerminalPreviewParts } from '../../utils/mobileTerminalPreviewLabel';
import './MovementPad.css';
import './MovementPadMap.css';

interface PadCell {
    cmd: string;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    className: string;
    hotkey?: string;
}

type MovementPadLayout = 'panel' | 'map' | 'menu';

const MOVEMENT_DIRS = new Set(['u', 'n', 'w', 'e', 's', 'd']);

const CELLS: PadCell[] = [
    { cmd: 'u', label: 'Up', icon: ChevronsUp, className: 'pad-u', hotkey: 'Num 7' },
    { cmd: 'n', label: 'North', icon: ArrowUp, className: 'pad-n', hotkey: 'Num 8' },
    { cmd: 'exits', label: 'Exits', icon: DoorOpen, className: 'pad-exits' },
    { cmd: 'w', label: 'West', icon: ArrowLeft, className: 'pad-w', hotkey: 'Num 4' },
    { cmd: 'look', label: 'Look', icon: Eye, className: 'pad-look', hotkey: 'Num 5' },
    { cmd: 'e', label: 'East', icon: ArrowRight, className: 'pad-e', hotkey: 'Num 6' },
    { cmd: 'map', label: 'Map', icon: Map, className: 'pad-map' },
    { cmd: 's', label: 'South', icon: ArrowDown, className: 'pad-s', hotkey: 'Num 2' },
    { cmd: 'd', label: 'Down', icon: ChevronsDown, className: 'pad-d', hotkey: 'Num 3' }
];
const FLEE_CELL: PadCell = { cmd: 'flee', label: 'Flee', icon: CircleAlert, className: 'pad-flee' };

const MAP_LABELS: Record<string, string> = {
    u: 'Up', n: 'North', w: 'West', e: 'East', s: 'South', d: 'Down'
};

export const MovementPad: FC<{
    layout?: MovementPadLayout;
    onCommand?: (command: string, event: React.MouseEvent<HTMLButtonElement>) => void;
    onPreviewDirection?: (command: string | null) => void;
    onDirectionHover?: (command: string, element: HTMLElement) => void;
    onFollowHover?: (element: HTMLElement) => void;
    doorNamesByDirection?: Record<string, string>;
    disabled?: boolean;
    hideFlee?: boolean;
    doorSelectionOnly?: boolean;
    ariaLabel?: string;
    onDirectionHold?: (direction: string) => void;
    onDirectionRelease?: (direction: string) => void;
    heldDirection?: string | null;
    onFollowClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
    onFollowHold?: () => void;
    onFollowRelease?: (canceled: boolean) => void;
    followTargetsOpen?: boolean;
    onLookClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
    onLookBrowse?: () => void;
    onDirectionBrowse?: (direction: string, element: HTMLElement) => void;
    onLookHold?: () => void;
    onLookRelease?: (canceled: boolean) => void;
    lookTargetsOpen?: boolean;
    onFleeHold?: () => void;
    onFleeRelease?: (canceled: boolean) => void;
    onGridSwipe?: (cell: string, direction: SwipeDirection) => void;
    resolveGridSwipe?: (cell: string, direction: SwipeDirection) => string | null;
    onGridSwipeHold?: (cell: string, command: string) => boolean;
    onGridSwipeHoldRelease?: (canceled: boolean) => void;
    fleeTargetsOpen?: boolean;
}> = React.memo(({ layout = 'panel', onCommand, onPreviewDirection, onDirectionHover, onFollowHover, doorNamesByDirection, disabled = false, hideFlee = false, doorSelectionOnly = false, ariaLabel = 'Movement controls', onDirectionHold, onDirectionRelease, heldDirection, onFollowClick, onFollowHold, onFollowRelease, followTargetsOpen = false, onLookClick, onLookBrowse, onDirectionBrowse, onLookHold, onLookRelease, lookTargetsOpen = false, onFleeHold, onFleeRelease, fleeTargetsOpen = false, onGridSwipe, resolveGridSwipe, onGridSwipeHold, onGridSwipeHoldRelease }) => {
    const retro = useSettingsStore(state => state.isRetroMode);
    const selectedTarget = useUIStore(state => state.selectedTarget);
    const { selectedToken, selectedColor } = useTerminalTargetColor();
    const renderSwipeCommand = (command: string | null | undefined) => {
        if (!command) return '—';
        if (!selectedToken || !selectedColor) return command;
        const parts = getMobileTerminalPreviewParts(command, selectedToken);
        if (!parts.target) return command;
        return <>{parts.command}{parts.command ? ' ' : ''}<span className="movement-pad-preview-target" style={{ color: selectedColor }}>{parts.target}</span></>;
    };
    const lookTarget = selectedTarget?.context || selectedTarget?.keyword;
    const lookCommand = lookTarget ? `look ${lookTarget}` : 'look';
    const { executeCommand, triggerHaptic } = useCommandDispatch();
    const { exits, rawExits } = useActiveRoomExits();
    const tutorialCommand = useTutorialHintCommand();
    const { value: wimpyValue, canChange: canChangeWimpy, changeThreshold } = useWimpyThresholdControl();
    const padRef = React.useRef<HTMLDivElement>(null);
    const pressTimersRef = React.useRef(new globalThis.Map<string, number>());
    const beginDirectionHold = React.useCallback((direction: string) => onDirectionHold?.(direction), [onDirectionHold]);
    const endDirectionHold = React.useCallback((direction: string) => onDirectionRelease?.(direction), [onDirectionRelease]);
    const directionHold = usePressAndHold(beginDirectionHold, endDirectionHold, layout === 'menu' && Boolean(onDirectionHold && onDirectionRelease));
    const followHold = usePressAndHold(() => onFollowHold?.(), (_value, canceled) => onFollowRelease?.(canceled), layout === 'menu' && Boolean(onFollowHold), 220);
    const lookHold = usePressAndHold(() => onLookHold?.(), (_value, canceled) => onLookRelease?.(canceled), layout === 'menu' && Boolean(onLookHold), 220);
    const fleeHold = usePressAndHold(() => onFleeHold?.(), (_value, canceled) => onFleeRelease?.(canceled), layout === 'menu' && Boolean(onFleeHold), 220);
    const { activeSwipe, ...swipeHandlers } = useMovementPadSwipe(onGridSwipe, () => { directionHold.cancel(); followHold.cancel(); lookHold.cancel(); fleeHold.cancel(); }, resolveGridSwipe, onPreviewDirection, onGridSwipeHold, onGridSwipeHoldRelease);
    React.useEffect(() => {
        const pad = padRef.current;
        if (!pad) return;
        const cancelHolds = () => { directionHold.cancel(); followHold.cancel(); lookHold.cancel(); fleeHold.cancel(); };
        pad.addEventListener('mume:movement-pad-map-gesture', cancelHolds);
        return () => pad.removeEventListener('mume:movement-pad-map-gesture', cancelHolds);
    }, [directionHold.cancel, followHold.cancel, lookHold.cancel, fleeHold.cancel]);
    const { normalizedExitSet, getDoorState, isExitClosed } = useMovementPadExits(exits, rawExits);
    const tutorialDoorName = tutorialCommand?.match(/^open (.+)$/)?.[1];
    const tutorialDoors = tutorialDoorName && (onDirectionHold || onDirectionHover) ? [...normalizedExitSet].filter(direction => {
        const door = getDoorState(direction);
        return door?.hasDoor && door.isClosed && !door.isLocked && (tutorialDoorName === 'exit' || door.doorName.toLowerCase() === tutorialDoorName);
    }) : [];
    const tutorialDoorDirection = tutorialDoors.length === 1 ? tutorialDoors[0] : undefined;

    const getDoorActions = (cmd: string): Array<{ command: string; isApplicable: boolean }> => {
        const doorState = getDoorState(cmd);
        if (!doorState?.hasDoor) return [];
        const { isLocked, isClosed } = doorState;
        return [
            { command: 'open', isApplicable: isClosed && !isLocked }, { command: 'close', isApplicable: !isClosed },
            { command: 'lock', isApplicable: isClosed && !isLocked }, { command: 'unlock', isApplicable: isLocked },
        ];
    };

    const flashPressed = React.useCallback((cmd: string) => {
        const pad = padRef.current;
        if (!pad) return;
        const selector = cmd === 'flee' ? 'button.movement-pad-flee, button.pad-flee' : `button.pad-${cmd}`;
        const el = pad.querySelector<HTMLElement>(selector);
        if (!el) return;
        const prevTimer = pressTimersRef.current.get(cmd);
        if (prevTimer !== undefined) window.clearTimeout(prevTimer);
        el.classList.add('is-key-pressed');
        const nextTimer = window.setTimeout(() => {
            el.classList.remove('is-key-pressed');
            pressTimersRef.current.delete(cmd);
        }, 140);
        pressTimersRef.current.set(cmd, nextTimer);
    }, []);

    React.useEffect(() => {
        const timers = pressTimersRef.current;
        if (layout === 'map') return () => {
            timers.forEach(timer => window.clearTimeout(timer));
            timers.clear();
        };
        const onCommandPress = (event: Event) => { const cmd = (event as CustomEvent<{ cmd?: string }>).detail?.cmd; if (cmd) flashPressed(cmd); };
        window.addEventListener('mume:numpad-command-press', onCommandPress);
        window.addEventListener('mume:movement-command-press', onCommandPress);
        return () => {
            window.removeEventListener('mume:numpad-command-press', onCommandPress);
            window.removeEventListener('mume:movement-command-press', onCommandPress);
            timers.forEach(timer => window.clearTimeout(timer));
            timers.clear();
        };
    }, [flashPressed, layout]);

    const movementFeedback = useMovementFeedback(padRef, triggerHaptic);
    const fire = (cmd: string, event?: React.MouseEvent<HTMLButtonElement>) => {
        flashPressed(cmd);
        movementFeedback.onActivate(event);
        if (onCommand && event) onCommand(cmd, event);
        else executeCommand(applyTacticalCommandPrefix(cmd));
    };

    const visibleCells = layout === 'menu'
        ? [...CELLS.filter(cell => MOVEMENT_DIRS.has(cell.cmd)), ...(hideFlee ? [] : [FLEE_CELL])]
        : layout === 'map' ? CELLS.filter(cell => MOVEMENT_DIRS.has(cell.cmd)) : CELLS;
    const wimpyText = wimpyValue !== null && wimpyValue !== undefined && wimpyValue > 0 ? String(wimpyValue) : 'off';

    return (
        <div
            ref={padRef}
            className={`movement-pad${layout === 'map' ? ' movement-pad-map' : layout === 'menu' ? ' movement-pad-menu' : ''}${doorSelectionOnly ? ' movement-pad-door-selector' : ''}`}
            style={layout === 'map' ? { '--movement-pad-dock-inset': '16px' } as React.CSSProperties : undefined}
            role="group"
            aria-label={ariaLabel}
            {...swipeHandlers}
            onClick={e => e.stopPropagation()}
            onPointerLeave={event => { if (event.pointerType === 'mouse') onPreviewDirection?.(null); }}
        >
            {retro && layout === 'menu' && <AsciiFrame title="MOVE" />}
            {visibleCells.map(cell => {
                const Icon = cell.icon;
                const isMovement = MOVEMENT_DIRS.has(cell.cmd);
                const hasExit = isMovement ? normalizedExitSet.has(cell.cmd) : true;
                const isClosed = isMovement && hasExit && isExitClosed(cell.cmd);
                const doorState = isMovement && hasExit ? getDoorState(cell.cmd) : null;
                const doorName = doorNamesByDirection?.[cell.cmd];
                const hasDoor = Boolean(doorState?.hasDoor || doorName);
                const label = layout === 'map' ? MAP_LABELS[cell.cmd]
                    : doorSelectionOnly && hasDoor && doorName ? doorName : cell.label;
                const isOpenDoor = Boolean(doorState?.hasDoor && !doorState.isClosed);
                const isValid = isMovement ? (hasExit && !isClosed) : true;

                let stateClass = '';
                let statusLabel = '';
                if (isMovement) {
                    if (!hasExit) {
                        stateClass = ' is-dimmed is-no-exit';
                        statusLabel = ' (No exit)';
                    } else if (isClosed) {
                        stateClass = ' is-closed-door';
                        statusLabel = ' (Closed door)';
                    } else {
                        stateClass = ' is-valid-exit';
                    }
                    if (layout === 'menu' && hasDoor) stateClass += ' has-door';
                    if (doorSelectionOnly && hasDoor) stateClass += ' is-door-target';
                    if (isOpenDoor) stateClass += ' is-open-door';
                }

                const hotkeyLabel = cell.hotkey ? ` [${cell.hotkey}]` : '';
                const titleLabel = doorSelectionOnly && hasDoor ? `${doorName || 'Door'} (${cell.label})` : cell.label;
                const title = `${titleLabel}${statusLabel}${hotkeyLabel}`;

                const directionButton = <button
                    ref={heldTargetPreviewRef(() => { if (!doorSelectionOnly || hasDoor) onPreviewDirection?.(cell.cmd); })}
                    type="button"
                    data-tutorial-highlight={!disabled && !doorSelectionOnly && ((!isClosed && matchesTutorialCommand(cell.cmd, tutorialCommand)) || (tutorialDoorDirection === cell.cmd && heldDirection !== cell.cmd)) || undefined}
                    className={`movement-pad-cell ${cell.className}${stateClass}${heldDirection === cell.cmd ? ' is-gesture-held' : ''}${layout === 'menu' && onDirectionHold ? ' is-holdable-direction' : ''}${activeSwipe?.cell === cell.cmd ? ' is-grid-swiping' : ''}`}
                    onPointerDown={event => { event.stopPropagation(); if (event.currentTarget.dataset.mapGesture !== 'true') { if (isMovement) directionHold.onPointerDown(cell.cmd,event); else if (cell.cmd === 'flee') fleeHold.onPointerDown(cell.cmd,event); } }}
                    onPointerMove={cell.cmd === 'flee' ? fleeHold.onPointerMove : directionHold.onPointerMove}
                    onPointerUp={cell.cmd === 'flee' ? fleeHold.onPointerUp : directionHold.onPointerUp}
                    onPointerCancel={cell.cmd === 'flee' ? fleeHold.onPointerCancel : directionHold.onPointerCancel}
                    onPointerEnter={event => { if (event.pointerType === 'mouse' && (!doorSelectionOnly || hasDoor)) { onPreviewDirection?.(cell.cmd); if (isMovement) onDirectionHover?.(cell.cmd, event.currentTarget); } }}
                    onFocus={event => { if (event.currentTarget.matches(':focus-visible') && (!doorSelectionOnly || hasDoor)) { onPreviewDirection?.(cell.cmd); if (isMovement) onDirectionHover?.(cell.cmd, event.currentTarget); } }}
                    onClick={event => {
                        if (event.currentTarget.dataset.mapGesture === 'true' && event.detail !== 0) { delete event.currentTarget.dataset.mapGesture; event.preventDefault(); event.stopPropagation(); return; }
                        if (directionHold.shouldSuppressClick(cell.cmd)) { event.preventDefault(); event.stopPropagation(); return; }
                        if (fleeHold.shouldSuppressClick(cell.cmd)) { event.preventDefault(); event.stopPropagation(); return; }
                        if (tutorialDoorDirection === cell.cmd && onDirectionHold) { onDirectionHold(cell.cmd); return; }
                        fire(cell.cmd, event);
                    }}
                    title={title}
                    aria-label={title}
                    aria-pressed={cell.cmd === 'flee' ? fleeTargetsOpen : heldDirection === cell.cmd}
                    disabled={layout === 'menu' && (disabled || (doorSelectionOnly && !hasDoor))}
                >
                    {layout === 'panel' && cell.hotkey && <span className="movement-pad-key">{cell.hotkey}</span>}
                    <Icon size={layout === 'map' ? 28 : 16} strokeWidth={2.2} />
                    <span className="movement-pad-label">{activeSwipe?.cell === cell.cmd ? renderSwipeCommand(activeSwipe.command) : label}</span>
                </button>;

                if (layout !== 'map') return <React.Fragment key={cell.cmd}>{directionButton}
                    {layout === 'menu' && isMovement && onDirectionBrowse && <button type="button" className={`desktop-terminal-direction-browse ${cell.className}`}
                        aria-label={`Browse ${cell.label} actions`} title={`Browse ${cell.label} actions`} disabled={disabled}
                        onClick={event => onDirectionBrowse(cell.cmd, event.currentTarget)}>›</button>}
                </React.Fragment>;
                const doorActions = getDoorActions(cell.cmd);
                return <div key={cell.cmd} className={`movement-pad-map-item ${cell.className}`}>
                    {directionButton}
                    {doorActions.length > 0 && <div className="movement-pad-door-actions" role="group" aria-label={`${cell.label} door actions`}>
                        {doorActions.map(({ command, isApplicable }) => <button key={command} type="button"
                            className={`movement-pad-door-action movement-pad-door-action-${command}`}
                            disabled={!isApplicable}
                            aria-label={`${command} ${cell.label.toLowerCase()} exit`} title={`${command} ${cell.label.toLowerCase()} exit`}
                            onPointerDown={event => event.stopPropagation()}
                            onClick={event => fire(`${command} exit ${cell.cmd}`, event)}>
                            {command}
                        </button>)}
                    </div>}
                </div>;
            })}
            {layout === 'menu' && onFollowClick && <button
                type="button"
                data-tutorial-highlight={!disabled && !followTargetsOpen && tutorialCommand?.startsWith('follow ') || undefined}
                className={`movement-pad-cell pad-follow${followTargetsOpen ? ' is-follow-targets-open is-gesture-held' : ''}${onFollowHold ? ' is-holdable-direction' : ''}${activeSwipe?.cell === 'follow' ? ' is-grid-swiping' : ''}`}
                onPointerDown={event => { event.stopPropagation(); if (event.currentTarget.dataset.mapGesture !== 'true') followHold.onPointerDown('follow', event); }}
                onPointerMove={followHold.onPointerMove}
                onPointerUp={followHold.onPointerUp}
                onPointerCancel={followHold.onPointerCancel}
                onPointerEnter={event => { if (event.pointerType === 'mouse') onFollowHover?.(event.currentTarget); }}
                onFocus={event => { if (event.currentTarget.matches(':focus-visible')) onFollowHover?.(event.currentTarget); }}
                onClick={event => {
                    if (event.currentTarget.dataset.mapGesture === 'true' && event.detail !== 0) { delete event.currentTarget.dataset.mapGesture; event.preventDefault(); event.stopPropagation(); return; }
                    if (followHold.shouldSuppressClick('follow')) { event.preventDefault(); event.stopPropagation(); return; }
                    movementFeedback.onActivate(event); flashPressed('follow');
                    onFollowClick(event);
                }}
                title="Follow a room entity. Hold to choose."
                aria-label="Follow a room entity. Hold to choose."
                aria-haspopup="true"
                aria-expanded={followTargetsOpen}
                aria-pressed={followTargetsOpen}
                disabled={disabled}
            >
                <UserRound size={16} strokeWidth={2.2} />
                <span className="movement-pad-label">{activeSwipe?.cell === 'follow' ? renderSwipeCommand(activeSwipe.command) : 'Follow'}</span>
            </button>}
            {layout === 'menu' && onFollowClick && onDirectionBrowse && <button type="button" className="desktop-terminal-direction-browse pad-follow"
                aria-label="Browse Follow targets" title="Browse Follow targets" disabled={disabled} onClick={event => onDirectionBrowse('follow', event.currentTarget)}>›</button>}
            {layout === 'menu' && onLookClick && <button type="button"
                className={`movement-pad-cell pad-look${lookTargetsOpen ? ' is-gesture-held' : ''}${onLookHold ? ' is-holdable-direction' : ''}${activeSwipe?.cell === 'look' ? ' is-grid-swiping' : ''}`}
                onPointerDown={e => { e.stopPropagation(); if (e.currentTarget.dataset.mapGesture !== 'true') lookHold.onPointerDown('look', e); }}
                onPointerMove={lookHold.onPointerMove} onPointerUp={lookHold.onPointerUp} onPointerCancel={lookHold.onPointerCancel}
                onClick={e => {
                    if (e.currentTarget.dataset.mapGesture === 'true' && e.detail !== 0) { delete e.currentTarget.dataset.mapGesture; e.preventDefault(); e.stopPropagation(); return; }
                    if (lookHold.shouldSuppressClick('look')) { e.preventDefault(); e.stopPropagation(); return; }
                    movementFeedback.onActivate(e); flashPressed('look'); onLookClick(e);
                }}
                title={lookCommand} aria-label={`${lookCommand}. Hold to choose a target.`} aria-pressed={lookTargetsOpen} disabled={disabled}>
                <Eye size={16} strokeWidth={2.2} /><span className="movement-pad-label" data-look-command={lookCommand}>{activeSwipe?.cell === 'look' ? (activeSwipe.command ? renderSwipeCommand(activeSwipe.command) : '-') : 'Look'}</span>
            </button>}
            {layout === 'menu' && onLookBrowse && <button type="button" className="desktop-terminal-view-browse" title="Browse View actions" aria-label="Browse View actions" onClick={onLookBrowse}>›</button>}
            {layout === 'map' && <div className="movement-pad-flee-group">
                <button
                    type="button"
                    data-tutorial-highlight={tutorialCommand === 'flee' || undefined}
                    className={`movement-pad-cell movement-pad-flee`}
                    onPointerDown={event => event.stopPropagation()}
                    onClick={event => fire('flee', event)}
                    title="Flee"
                    aria-label="Flee"
                >
                    <CircleAlert size={28} strokeWidth={2.2} />
                    <span className="movement-pad-label">Flee</span>
                </button>
                <button
                    type="button"
                    className="movement-pad-wimpy"
                    onPointerDown={event => event.stopPropagation()}
                    onClick={changeThreshold}
                    disabled={!canChangeWimpy}
                    title={`Automatic flee threshold: ${wimpyText === 'off' ? 'off' : `${wimpyText} HP`}. Click to change.`}
                    aria-label={`Automatic flee threshold: ${wimpyText === 'off' ? 'off' : `${wimpyText} HP`}. Activate to change.`}
                >
                    W:{wimpyText}
                </button>
            </div>}
        </div>
    );
});
MovementPad.displayName = 'MovementPad';

export default MovementPad;
