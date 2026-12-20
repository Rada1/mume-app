/** @file useMobileTerminalGestures.ts — Continuous 8-way Tap, Swipe Compass, and Hold-Slide-Release Picker gestures. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';
import type { TerminalTileId } from '../utils/mobileTerminalDeck';
import { useEdgeAutoScroll } from './useMobileTerminalScroll';
import { useMobileTerminalGestureHandlers } from './useMobileTerminalGestureHandlers';

export type GestureTile = MobileTerminalTile | SuggestedTerminalTile;

export interface TerminalSwipeState {
    tile: GestureTile;
    direction: SwipeDirection | 'center';
    command: CustomButton | null;
    showTargets: boolean;
    previewGrid?: boolean;
    deckGrid?: boolean;
}

export interface TerminalSwipeFeedback {
    tileKey: string;
    direction: SwipeDirection;
}

export interface GestureSession {
    pointerId: number; startX: number; startY: number; tile: GestureTile;
    direction: SwipeDirection | 'center'; command: CustomButton | null;
    targetsVisible: boolean; inPicker: boolean; hoveredClose: boolean; slidToItem: boolean; firedByRightHand: boolean;
    lastX: number; lastY: number; pickerStartX: number; pickerStartY: number;
    pickerSelection: 'direction' | 'pointer' | null;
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
    const [swipeFeedback, setSwipeFeedback] = useState<TerminalSwipeFeedback | null>(null);
    const [pressingTileId, setPressingTileId] = useState<TerminalTileId | null>(null);
    const [openTileId, setOpenTileId] = useState<TerminalTileId | null>(null);
    const [pickerTile, setPickerTile] = useState<MobileTerminalTile | null>(null);
    const [pickerDirection, setPickerDirection] = useState<SwipeDirection | 'center' | null>(null);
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
    const swipeFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
        setOpenTileId(null); setPickerTile(null); setPickerDirection(null); setHoveringClose(false); setHoveringCancel(false); setIsHoldingPicker(false); setHoveredCommand(null);
        selectedCommandRef.current = null; setSelectedCommand(null);
        updateSelectedTarget(null);
    }, [updateSelectedTarget]);

    const openPicker = useCallback((tileId: TerminalTileId, initialGroupId?: string) => {
        if (openTileId === tileId && (!initialGroupId || activeGroupId === initialGroupId)) { closePicker(); return; }
        setPickerTile(null);
        setPickerDirection(null);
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

    const showSwipeFeedback = useCallback((tileKey: string, direction: SwipeDirection) => {
        setSwipeFeedback({ tileKey, direction });
        if (swipeFeedbackTimerRef.current !== null) clearTimeout(swipeFeedbackTimerRef.current);
        swipeFeedbackTimerRef.current = setTimeout(() => {
            swipeFeedbackTimerRef.current = null;
            setSwipeFeedback(null);
        }, 1000);
    }, []);

    useEffect(() => () => {
        clearTimers(); detachWindowListeners();
        if (swipeFeedbackTimerRef.current !== null) clearTimeout(swipeFeedbackTimerRef.current);
    }, [clearTimers, detachWindowListeners]);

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
                    if (selectedCommandRef.current?.command !== cmdStr) {
                        const target = selectedTargetRef.current;
                        if (liveTile.id === 'food' && target && !getValidTargetsForCommand(liveTile.id, match)
                            .some(entry => entry.id === target.id || entry.context.toLowerCase() === target.context.toLowerCase())) {
                            updateSelectedTarget(null);
                        }
                        updateSelectedCommand(match); haptic(10);
                    }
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

    const handlers = useMobileTerminalGestureHandlers({
        getSwipeCommand, getValidTargetsForCommand, onExecuteQuick, onExecutePair, onSwipeFeedback: showSwipeFeedback,
        onRememberAction, onSyncAbilities, onOpenShop, onOpenPractice, onOpenReplyHistory, haptic,
        sessionRef, targetsTimerRef, holdTimerRef, detachWindowListenersRef, tilesRef,
        selectedCommandRef, selectedTargetRef, savedPickerRef, openTileIdRef, activeGroupIdRef,
        setPressingTileId, setActiveSwipe, setPickerTile, setPickerDirection, setActiveGroupId: updateActiveGroupId,
        setOpenTileId, setIsHoldingPicker, setHoveringClose, setHoveringCancel, setHoveredCommand,
        clearTimers, clearHoldTimer, detachWindowListeners, closePicker, openPicker,
        updateSelectedCommand, updateSelectedTarget, handlePickerHover, edgeScroll,
    });
    return {
        activeSwipe, swipeFeedback, pressingTileId, openTileId, pickerTile, pickerDirection, activeGroupId, setActiveGroupId: updateActiveGroupId,
        selectedCommand, setSelectedCommand: updateSelectedCommand, selectedTarget, setSelectedTarget: updateSelectedTarget,
        hoveringClose, hoveringCancel, hoveredCommand, isHoldingPicker, openPicker, closePicker, markRightHandFired, handlers,
    };
};
