/** @file useMobileTerminalGestures.ts — Continuous 8-way Tap, Swipe Compass, and Hold-Slide-Release Picker gestures. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';
import type { TerminalTileId } from '../utils/mobileTerminalDeck';
import { MOBILE_TERMINAL_TAKE_ALL } from '../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../utils/mobileTerminalVerbGroups';
import { isMobileCommandTargetless } from '../utils/mobileCommandTiles';
import { isCommandTreeOffensiveTargetAction } from '../utils/commandTreeCurrentTarget';
import { focusVisibleCommandInput } from '../utils/focusVisibleCommandInput';
import { useEdgeAutoScroll } from './useMobileTerminalScroll';
import { useUIStore } from '../stores/useUIStore';
import { findSelectedCharacterTarget } from './commandDefaultTarget';

type GestureTile = MobileTerminalTile | SuggestedTerminalTile;

export interface TerminalSwipeState {
    tile: GestureTile;
    direction: SwipeDirection | 'center';
    command: CustomButton | null;
    showTargets: boolean;
}

const OCTANTS: SwipeDirection[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const DRAG_THRESHOLD_PX = 14;
const TARGETS_DELAY_MS = 140;
const HOLD_DELAY_MS = 260;

interface GestureSession {
    pointerId: number; startX: number; startY: number; tile: GestureTile;
    direction: SwipeDirection | 'center'; command: CustomButton | null;
    targetsVisible: boolean; inPicker: boolean; hoveredClose: boolean; slidToItem: boolean; firedByRightHand: boolean;
}

// --- Gesture Hook ---
export const useMobileTerminalGestures = ({
    tiles, getSwipeCommand, getTileTargets, getValidTargetsForCommand, onExecuteQuick, onExecutePair, onRememberAction, onSyncAbilities, onOpenShop, onOpenPractice, onOpenReplyHistory, haptic,
}: {
    tiles: MobileTerminalTile[];
    getSwipeCommand: (tile: MobileTerminalTile, dir: SwipeDirection) => CustomButton | null;
    getTileTargets: (tileId: TerminalTileId) => CommandActionTargetEntry[];
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    onExecuteQuick: (button: CustomButton, event: React.MouseEvent, tileId: TerminalTileId) => void;
    onExecutePair: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onRememberAction?: (tileKey: string, button: CustomButton) => void;
    onSyncAbilities?: () => boolean;
    onOpenShop?: () => void;
    onOpenPractice?: () => void;
    onOpenReplyHistory?: () => void;
    haptic: (duration: number) => void;
}) => {
    const [activeSwipe, setActiveSwipe] = useState<TerminalSwipeState | null>(null);
    const [pressingTileId, setPressingTileId] = useState<TerminalTileId | null>(null);
    const [openTileId, setOpenTileId] = useState<TerminalTileId | null>(null);
    const [pickerTile, setPickerTile] = useState<MobileTerminalTile | null>(null);
    const [activeGroupId, setActiveGroupId] = useState<string>('all');
    const [selectedCommand, setSelectedCommand] = useState<CustomButton | null>(null);
    const [selectedTarget, setSelectedTarget] = useState<CommandActionTargetEntry | null>(null);
    const [hoveringClose, setHoveringClose] = useState(false);
    const [hoveringCancel, setHoveringCancel] = useState(false);
    const [isHoldingPicker, setIsHoldingPicker] = useState(false);
    const [hoveredCommand, setHoveredCommand] = useState<string | null>(null);

    const sessionRef = useRef<GestureSession | null>(null);
    const targetsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const selectedCommandRef = useRef<CustomButton | null>(null);
    const selectedTargetRef = useRef<CommandActionTargetEntry | null>(null);
    const savedPickerRef = useRef<Record<string, { groupId: string; command: string | null }>>({});
    const openTileIdRef = useRef<TerminalTileId | null>(null);
    openTileIdRef.current = openTileId;
    const activeGroupIdRef = useRef<string>('all');
    activeGroupIdRef.current = activeGroupId;
    const tilesRef = useRef(tiles);
    tilesRef.current = tiles;
    const edgeScroll = useEdgeAutoScroll();

    const updateSelectedCommand = useCallback((cmd: CustomButton | null) => {
        selectedCommandRef.current = cmd; setSelectedCommand(cmd);
        if (openTileIdRef.current) {
            savedPickerRef.current[openTileIdRef.current] = { groupId: activeGroupIdRef.current, command: cmd?.command ?? null };
        }
    }, []);
    const updateActiveGroupId = useCallback((groupId: string) => {
        activeGroupIdRef.current = groupId; setActiveGroupId(groupId);
        if (openTileIdRef.current) {
            savedPickerRef.current[openTileIdRef.current] = { groupId, command: selectedCommandRef.current?.command ?? null };
        }
    }, []);
    const updateSelectedTarget = useCallback((target: CommandActionTargetEntry | null) => { selectedTargetRef.current = target; setSelectedTarget(target); }, []);

    const closePicker = useCallback(() => {
        setOpenTileId(null); setPickerTile(null); setHoveringClose(false); setHoveringCancel(false); setIsHoldingPicker(false); setHoveredCommand(null);
        selectedCommandRef.current = null; setSelectedCommand(null);
        updateSelectedTarget(null);
    }, [updateSelectedTarget]);

    const openPicker = useCallback((tileId: TerminalTileId, initialGroupId?: string) => {
        if (openTileId === tileId && (!initialGroupId || activeGroupId === initialGroupId)) { closePicker(); return; }
        setPickerTile(null);
        const tile = tilesRef.current.find(t => t.id === tileId);
        const saved = savedPickerRef.current[tileId];
        const nextGroup = initialGroupId ?? saved?.groupId ?? 'all';
        const restoredCmd = saved
            ? (saved.command ? (tile?.commands.find(c => c.command === saved.command) || null) : null)
            : (tileId === 'chat' ? null : (tile ? (tile.commands.find(c => c.command === tile.button.command) || tile.commands[0] || null) : null));
        openTileIdRef.current = tileId;
        activeGroupIdRef.current = nextGroup;
        setActiveGroupId(nextGroup);
        selectedCommandRef.current = restoredCmd;
        setSelectedCommand(restoredCmd);
        updateSelectedTarget(null);
        setIsHoldingPicker(false); setOpenTileId(tileId); haptic(12);
    }, [activeGroupId, closePicker, haptic, openTileId, updateSelectedTarget]);

    const clearTimers = useCallback(() => {
        if (targetsTimerRef.current !== null) { clearTimeout(targetsTimerRef.current); targetsTimerRef.current = null; }
        if (holdTimerRef.current !== null) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
    }, []);
    const clearHoldTimer = useCallback(() => {
        if (holdTimerRef.current !== null) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
    }, []);

    const detachWindowListenersRef = useRef<(() => void) | null>(null);
    const detachWindowListeners = useCallback(() => {
        detachWindowListenersRef.current?.(); detachWindowListenersRef.current = null;
    }, []);

    useEffect(() => () => { clearTimers(); detachWindowListeners(); }, [clearTimers, detachWindowListeners]);

    const handlePickerHover = useCallback((clientX: number, clientY: number) => {
        const current = sessionRef.current;
        if (!current || !current.inPicker) return;
        const el = document.elementFromPoint(clientX, clientY);
        const isCancelZone = !el
            || Boolean(el.closest('.mobile-terminal-swipe-empty, .mobile-terminal-swipe-grid button:disabled'))
            || !el.closest('.mobile-terminal-picker, .mobile-terminal-swipe-targets, .mobile-terminal-grid-branch');
        setHoveringCancel(isCancelZone);
        if (!el) { setHoveredCommand(null); return; }
        if (!el.closest('[data-terminal-verb]')) setHoveredCommand(null);

        const closeEl = el.closest<HTMLElement>('[data-terminal-close]');
        if (closeEl) {
            current.inPicker = false;
            current.hoveredClose = true;
            closePicker();
            haptic(12);
            return;
        }
        current.hoveredClose = false;
        setHoveringClose(false);

        const choosingAbility = current.tile.id === 'skills' || current.tile.id === 'spells';
        if (choosingAbility && selectedTargetRef.current && (el.closest('.mobile-terminal-col-actions') || el.closest('.mobile-terminal-focal-tabs'))) {
            updateSelectedTarget(null);
        }

        const groupEl = el.closest<HTMLElement>('[data-terminal-group]');
        if (groupEl?.dataset.terminalGroup) {
            const groupId = groupEl.dataset.terminalGroup;
            if (activeGroupIdRef.current !== groupId) {
                updateActiveGroupId(groupId);
                haptic(10);
            }
            return;
        }

        const liveTile = current.tile;

        if (liveTile.id === 'mount' && el.closest('[data-terminal-cargo]')) {
            current.slidToItem = true;
            setHoveredCommand('__mount_cargo__');
            return;
        }

        const verbEl = el.closest<HTMLElement>('[data-terminal-verb]');
        setHoveredCommand(verbEl && !verbEl.hasAttribute('disabled') ? verbEl.dataset.terminalVerb || null : null);
        if (verbEl && !verbEl.hasAttribute('disabled')) {
            const cmdStr = verbEl.dataset.terminalVerb;
            if (cmdStr) {
                const match = liveTile.commands.find(c => c.command === cmdStr)
                    || tilesRef.current.filter(t => t.id === liveTile.id || (choosingAbility && (t.id === 'skills' || t.id === 'spells')))
                        .flatMap(t => t.commands).find(c => c.command === cmdStr);
                if (match) {
                    current.slidToItem = true;
                    if (selectedCommandRef.current?.command !== cmdStr) { updateSelectedCommand(match); haptic(10); }
                }
            }
            return;
        }

        const targetEl = el.closest<HTMLElement>('[data-terminal-target]');
        if (targetEl) {
            const targetId = targetEl.dataset.terminalTarget;
            if (targetId && selectedTargetRef.current?.id !== targetId) {
                const pool = selectedCommandRef.current
                    ? getValidTargetsForCommand(liveTile.id, selectedCommandRef.current)
                    : getTileTargets(liveTile.id);
                const match = pool.find(entry => entry.id === targetId);
                if (match) {
                    current.slidToItem = true;
                    updateSelectedTarget(match);
                    haptic(10);
                }
            }
        }
    }, [getTileTargets, getValidTargetsForCommand, haptic, updateActiveGroupId, updateSelectedCommand, updateSelectedTarget]);

    const markRightHandFired = useCallback(() => {
        if (sessionRef.current) sessionRef.current.firedByRightHand = true;
    }, []);

    const handlers = useCallback((tile: GestureTile, options?: { scrollable?: boolean }) => ({
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0) return;
            clearTimers();
            detachWindowListeners();
            const defaultCmd = ('suggestedCommand' in tile && tile.suggestedCommand)
                || tile.commands.find(entry => entry.command === tile.button.command)
                || (tile.id === 'skills' && !tile.button.command ? null : tile.commands[0])
                || null;
            const nextSession: GestureSession = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                tile,
                direction: 'center',
                command: defaultCmd,
                targetsVisible: false,
                inPicker: false,
                hoveredClose: false,
                slidToItem: false,
                firedByRightHand: false,
            };
            sessionRef.current = nextSession;
            setPressingTileId(tile.id);
            setActiveSwipe(defaultCmd ? { tile, direction: 'center', command: defaultCmd, showTargets: false } : null);

            const startCenterHold = () => {
                clearHoldTimer();
                holdTimerRef.current = setTimeout(() => {
                    const current = sessionRef.current;
                    if (!current || current.pointerId !== nextSession.pointerId || current.direction !== 'center' || current.firedByRightHand) return;
                    if (current.tile.id === 'take' && openTileIdRef.current === 'take') {
                        clearTimers(); detachWindowListeners(); sessionRef.current = null;
                        setPressingTileId(null); setActiveSwipe(null); closePicker(); haptic(12); return;
                    }
                    const sugKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : null;
                    const specialOpen = sugKey === 'sug-shop' ? onOpenShop : sugKey === 'sug-practice' ? onOpenPractice : sugKey === 'sug-reply' ? onOpenReplyHistory : undefined;
                    if (specialOpen) {
                        clearTimers(); detachWindowListeners(); sessionRef.current = null;
                        setPressingTileId(null); setActiveSwipe(null); haptic(18); specialOpen(); return;
                    }
                    if (((current.tile.id === 'skills' || current.tile.id === 'spells') || ('suggestedKey' in current.tile && ['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(current.tile.suggestedKey))) && onSyncAbilities?.()) {
                        clearTimers(); detachWindowListeners(); sessionRef.current = null;
                        setPressingTileId(null); setActiveSwipe(null); haptic(14); return;
                    }
                    current.inPicker = true;
                    setPressingTileId(null); setActiveSwipe(null); setIsHoldingPicker(true);
                    const saved = savedPickerRef.current[tile.id];
                    const suggestedAbility = Boolean(sugKey && (tile.id === 'skills' || tile.id === 'spells') && defaultCmd);
                    const groupId = sugKey?.startsWith('fixed-') && suggestedAbility ? sugKey.slice(6) : suggestedAbility ? getTerminalAbilityGroup(defaultCmd!).id : saved?.groupId ?? 'all';
                    if (sugKey === 'sug-control' || (sugKey?.startsWith('fixed-') && suggestedAbility)) {
                        const base = tilesRef.current.find(entry => entry.id === tile.id) || tile;
                        const all = sugKey === 'sug-control' ? [...base.commands, ...tile.commands] : [...tilesRef.current.filter(entry => entry.id === 'skills' || entry.id === 'spells').flatMap(entry => entry.commands), ...tile.commands];
                        const commands = all.filter((entry, index) => all.findIndex(cmd => cmd.command === entry.command) === index);
                        setPickerTile({ ...tile, commands, button: { ...tile.button, command: defaultCmd?.command || tile.button.command } });
                    } else setPickerTile({ ...tile, button: { ...tile.button, command: defaultCmd?.command || tile.button.command } });
                    const command = suggestedAbility ? defaultCmd : saved?.command ? tile.commands.find(entry => entry.command === saved.command) || null : defaultCmd;
                    openTileIdRef.current = tile.id;
                    activeGroupIdRef.current = groupId;
                    setActiveGroupId(groupId); updateSelectedCommand(command); updateSelectedTarget(null);
                    setOpenTileId(tile.id); haptic(18);
                }, HOLD_DELAY_MS);
            };
            let outsideCenter = false;

            const onWindowMove = (moveEvent: PointerEvent) => {
                const current = sessionRef.current;
                if (!current || current.pointerId !== moveEvent.pointerId) return;

                if (current.hoveredClose) return;

                if (current.inPicker) {
                    if (current.tile.id === 'take') return;
                    handlePickerHover(moveEvent.clientX, moveEvent.clientY);
                    edgeScroll.update(moveEvent.clientX, moveEvent.clientY, handlePickerHover);
                    return;
                }

                // Also allow edge auto-scroll if the user slides their finger onto the right-pane targets list
                edgeScroll.update(moveEvent.clientX, moveEvent.clientY);

                const dx = moveEvent.clientX - current.startX;
                const dy = moveEvent.clientY - current.startY;
                const dist = Math.hypot(dx, dy);
                if (options?.scrollable && dist >= DRAG_THRESHOLD_PX) {
                    clearTimers(); detachWindowListeners(); edgeScroll.stop(); sessionRef.current = null;
                    setPressingTileId(null); setActiveSwipe(null);
                    return;
                }
                if (dist < DRAG_THRESHOLD_PX && outsideCenter) { outsideCenter = false; startCenterHold(); }
                else if (dist >= DRAG_THRESHOLD_PX) outsideCenter = true;

                let nextDir: SwipeDirection | 'center' = 'center';
                if (dist >= DRAG_THRESHOLD_PX) {
                    clearHoldTimer();
                    const octant = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
                    nextDir = octant;
                }

                if (nextDir !== current.direction) {
                    const returningToCenter = nextDir === 'center' && current.direction !== 'center';
                    current.direction = nextDir;
                    const nextCmd = nextDir !== 'center'
                        ? getSwipeCommand(current.tile, nextDir)
                        : returningToCenter
                            ? null
                            : ('suggestedCommand' in current.tile && current.tile.suggestedCommand) || current.tile.commands.find(entry => entry.command === current.tile.button.command) || (current.tile.id === 'skills' && !current.tile.button.command ? null : current.tile.commands[0]) || null;
                    current.command = nextCmd;
                    setActiveSwipe({ tile: current.tile, direction: nextDir, command: nextCmd, showTargets: current.targetsVisible && Boolean(nextCmd) });
                    if (nextDir !== 'center') haptic(12);
                }
            };

            const onWindowEnd = (endEvent: PointerEvent) => {
                const current = sessionRef.current;
                if (!current || current.pointerId !== endEvent.pointerId) return;
                clearTimers();
                detachWindowListeners(); edgeScroll.stop(); sessionRef.current = null;
                setPressingTileId(null); setActiveSwipe(null); setHoveringClose(false); setHoveringCancel(false); setIsHoldingPicker(false); setHoveredCommand(null);

                const isCancel = endEvent.type === 'pointercancel';
                if (isCancel || current.hoveredClose || current.firedByRightHand) {
                    if (current.inPicker) closePicker();
                    return;
                }

                const syntheticMouse = endEvent as unknown as React.MouseEvent;
                if (current.inPicker) {
                    if (current.tile.id === 'take') return;
                    const releasedEl = document.elementFromPoint(endEvent.clientX, endEvent.clientY);
                    const cargo = current.tile.id === 'mount' ? releasedEl?.closest<HTMLElement>('[data-terminal-cargo]') : null;
                    if (cargo) { cargo.click(); return; }
                    if (current.tile.id === 'mount' && !current.slidToItem) return;
                    if (releasedEl?.closest('.mobile-terminal-swipe-empty, .mobile-terminal-swipe-grid button:disabled')) {
                        closePicker();
                        return;
                    }
                    if (releasedEl && !releasedEl.closest('.mobile-terminal-picker, .mobile-terminal-swipe-targets, .mobile-terminal-grid-branch')) {
                        closePicker();
                        return;
                    }
                    const cmd = selectedCommandRef.current;
                    const target = selectedTargetRef.current;
                    if (cmd?.id.startsWith('mobile-empty-')) { closePicker(); return; }
                    if (current.tile.id === 'rent' && !current.slidToItem) return;
                    if (current.tile.id === 'take' && !target && (!cmd || !isMobileCommandTargetless(cmd))) return;
                    try {
                        const tileKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : current.tile.id;
                        if (cmd && target && !isMobileCommandTargetless(cmd, current.tile.id)) { haptic(16); onRememberAction?.(tileKey, cmd); onExecutePair(cmd, target, syntheticMouse); }
                        else if (cmd) { haptic(16); onRememberAction?.(tileKey, cmd); onExecuteQuick(cmd, syntheticMouse, current.tile.id); }
                    } finally { closePicker(); }
                    return;
                }

                if (((current.tile.id === 'skills' || current.tile.id === 'spells') || ('suggestedKey' in current.tile && ['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(current.tile.suggestedKey))) && onSyncAbilities?.()) { haptic(14); return; }
                let chosen = current.command;
                if (options?.scrollable && Math.hypot(endEvent.clientX - current.startX, endEvent.clientY - current.startY) >= DRAG_THRESHOLD_PX) return;
                if (current.direction === 'center') {
                    const dx = endEvent.clientX - current.startX;
                    const dy = endEvent.clientY - current.startY;
                    if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
                        const octant = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
                        chosen = getSwipeCommand(current.tile, octant);
                        current.direction = octant;
                    }
                }
                if (current.tile.id === 'take' && current.direction === 'center') {
                    haptic(14); onExecuteQuick(MOBILE_TERMINAL_TAKE_ALL, syntheticMouse, 'take'); return;
                }
                if (chosen) {
                    haptic(14);
                    if ('suggestedKey' in current.tile && current.tile.suggestedKey === 'sug-shop' && current.direction === 'center' && onOpenShop) {
                        onOpenShop(); return;
                    }
                    if (chosen.id.startsWith('mobile-empty-')) {
                        if ((current.tile.id === 'skills' || current.tile.id === 'spells') && onSyncAbilities?.()) return;
                        openPicker(current.tile.id, 'suggestedKey' in current.tile && current.tile.suggestedKey.startsWith('fixed-') ? current.tile.suggestedKey.slice(6) : undefined); return;
                    }
                    if ('suggestedKey' in current.tile && ['fixed-loot', 'fixed-take', 'fixed-doors'].includes(current.tile.suggestedKey) && !current.tile.suggestedTarget && !isMobileCommandTargetless(chosen, current.tile.id)) {
                        openPicker(current.tile.id); return;
                    }
                    const suggestedTarget = 'suggestedKey' in current.tile && (current.tile.suggestedKey.startsWith('sug-') || (['fixed-fight', 'fixed-damage'].includes(current.tile.suggestedKey) && isCommandTreeOffensiveTargetAction(chosen)))
                        ? current.tile.suggestedTarget : undefined;
                    const isAbility = current.tile.id === 'skills' || current.tile.id === 'spells';
                    const isSuggestedCommand = 'suggestedCommand' in current.tile ? current.tile.suggestedCommand.command === chosen.command : current.direction === 'center';
                    const selectedInline = !isMobileCommandTargetless(chosen, current.tile.id)
                        && (isAbility || isCommandTreeOffensiveTargetAction(chosen))
                        ? findSelectedCharacterTarget(getValidTargetsForCommand(current.tile.id, chosen), useUIStore.getState().selectedTarget) : null;
                    const pointedTarget = selectedInline || (!isAbility || isSuggestedCommand || (suggestedTarget?.scope !== 'self' && (getTerminalAbilityGroup(chosen).id === 'damage' || ('suggestedKey' in current.tile && current.tile.suggestedKey === 'sug-control' && getTerminalAbilityGroup(chosen).id === 'control')))
                        ? suggestedTarget : undefined);
                    const tileKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : current.tile.id;
                    if (current.direction !== 'center') onRememberAction?.(tileKey, chosen);
                    if (pointedTarget && !isMobileCommandTargetless(chosen, current.tile.id)) onExecutePair(chosen, pointedTarget, syntheticMouse);
                    else onExecuteQuick(chosen, syntheticMouse, current.tile.id);
                    if (tileKey === 'sug-reply') {
                        onOpenReplyHistory?.();
                        focusVisibleCommandInput();
                    }
                } else if (current.direction === 'center') {
                    if ((current.tile.id === 'skills' || current.tile.id === 'spells') && onSyncAbilities?.()) { haptic(14); return; }
                    setOpenTileId(current.tile.id);
                }
            };

            window.addEventListener('pointermove', onWindowMove, { passive: true });
            window.addEventListener('pointerup', onWindowEnd);
            window.addEventListener('pointercancel', onWindowEnd);
            detachWindowListenersRef.current = () => {
                window.removeEventListener('pointermove', onWindowMove);
                window.removeEventListener('pointerup', onWindowEnd);
                window.removeEventListener('pointercancel', onWindowEnd);
            };

            targetsTimerRef.current = setTimeout(() => {
                const current = sessionRef.current;
                if (!current || current.pointerId !== nextSession.pointerId || current.inPicker || !current.command) return;
                if ('suggestedKey' in current.tile && (current.tile.suggestedKey === 'sug-shop' || current.tile.suggestedKey === 'sug-practice')) return;
                current.targetsVisible = true;
                setActiveSwipe({ tile: current.tile, direction: current.direction, command: current.command, showTargets: true });
            }, TARGETS_DELAY_MS);

            startCenterHold();
        },
    }), [clearHoldTimer, clearTimers, closePicker, detachWindowListeners, edgeScroll, getSwipeCommand, getValidTargetsForCommand, handlePickerHover, haptic, onExecutePair, onExecuteQuick, onRememberAction, onSyncAbilities, onOpenPractice, onOpenShop, onOpenReplyHistory, openPicker, updateSelectedCommand, updateSelectedTarget]);

    return {
        activeSwipe, pressingTileId, openTileId, pickerTile, activeGroupId, setActiveGroupId: updateActiveGroupId,
        selectedCommand, setSelectedCommand: updateSelectedCommand, selectedTarget, setSelectedTarget: updateSelectedTarget,
        hoveringClose, hoveringCancel, hoveredCommand, isHoldingPicker, openPicker, closePicker, markRightHandFired, handlers,
    };
};
