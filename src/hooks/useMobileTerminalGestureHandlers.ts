/** @file useMobileTerminalGestureHandlers.ts — Pointer sessions for mobile terminal command tiles. */
import { useCallback } from 'react';
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';
import type { TerminalTileId } from '../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../utils/mobileTerminalVerbGroups';
import { useEdgeAutoScroll } from './useMobileTerminalScroll';
import type { GestureSession, GestureTile, TerminalSwipeState } from './useMobileTerminalGestures';
import { finishMobileTerminalGesture } from './finishMobileTerminalGesture';

const OCTANTS: SwipeDirection[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const DRAG_THRESHOLD_PX = 14;
const TARGETS_DELAY_MS = 140;
const HOLD_DELAY_MS = 260;

export interface MobileTerminalGestureHandlerOptions {
    getSwipeCommand: (tile: MobileTerminalTile, direction: SwipeDirection) => CustomButton | null;
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    onExecuteQuick: (button: CustomButton, event: React.MouseEvent, tileId: TerminalTileId) => void;
    onExecutePair: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onRememberAction?: (tileKey: string, button: CustomButton) => void;
    onSwipeFeedback?: (tileKey: string, direction: SwipeDirection) => void;
    onSyncAbilities?: () => boolean;
    onOpenShop?: () => void;
    onOpenPractice?: () => void;
    onOpenReplyHistory?: () => void;
    haptic: (duration: number) => void;
    sessionRef: React.MutableRefObject<GestureSession | null>;
    targetsTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
    holdTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
    detachWindowListenersRef: React.MutableRefObject<(() => void) | null>;
    tilesRef: React.MutableRefObject<MobileTerminalTile[]>;
    selectedCommandRef: React.MutableRefObject<CustomButton | null>;
    selectedTargetRef: React.MutableRefObject<CommandActionTargetEntry | null>;
    savedPickerRef: React.MutableRefObject<Record<string, { groupId: string; command: string | null }>>;
    openTileIdRef: React.MutableRefObject<TerminalTileId | null>;
    activeGroupIdRef: React.MutableRefObject<string>;
    setPressingTileId: React.Dispatch<React.SetStateAction<TerminalTileId | null>>;
    setActiveSwipe: React.Dispatch<React.SetStateAction<TerminalSwipeState | null>>;
    setPickerTile: React.Dispatch<React.SetStateAction<MobileTerminalTile | null>>;
    setPickerDirection: React.Dispatch<React.SetStateAction<SwipeDirection | 'center' | null>>;
    setActiveGroupId: (groupId: string) => void;
    setOpenTileId: React.Dispatch<React.SetStateAction<TerminalTileId | null>>;
    setIsHoldingPicker: React.Dispatch<React.SetStateAction<boolean>>;
    setHoveringClose: React.Dispatch<React.SetStateAction<boolean>>;
    setHoveringCancel: React.Dispatch<React.SetStateAction<boolean>>;
    setHoveredCommand: React.Dispatch<React.SetStateAction<string | null>>;
    clearTimers: () => void;
    clearHoldTimer: () => void;
    detachWindowListeners: () => void;
    closePicker: () => void;
    openPicker: (tileId: TerminalTileId, initialGroupId?: string) => void;
    updateSelectedCommand: (command: CustomButton | null) => void;
    updateSelectedTarget: (target: CommandActionTargetEntry | null) => void;
    handlePickerHover: (clientX: number, clientY: number) => void;
    edgeScroll: ReturnType<typeof useEdgeAutoScroll>;
}

// --- Pointer handler factory ---
export function useMobileTerminalGestureHandlers(options: MobileTerminalGestureHandlerOptions) {
    const {
        getSwipeCommand, getValidTargetsForCommand, onExecuteQuick, onExecutePair,
        onRememberAction, onSwipeFeedback, onSyncAbilities, onOpenShop, onOpenPractice, onOpenReplyHistory, haptic,
        sessionRef, targetsTimerRef, holdTimerRef, detachWindowListenersRef, tilesRef, selectedCommandRef,
        selectedTargetRef, savedPickerRef, openTileIdRef, activeGroupIdRef, setPressingTileId,
        setActiveSwipe, setPickerTile, setPickerDirection, setActiveGroupId, setOpenTileId, setIsHoldingPicker,
        setHoveringClose, setHoveringCancel, setHoveredCommand, clearTimers, clearHoldTimer,
        detachWindowListeners, closePicker, openPicker, updateSelectedCommand, updateSelectedTarget,
        handlePickerHover, edgeScroll,
    } = options;

    return useCallback((tile: GestureTile, handlerOptions?: { scrollable?: boolean; deckGrid?: boolean; slimMode?: boolean }) => ({
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0) return;
            const deckGrid = handlerOptions?.deckGrid === true;
            // --- Acknowledge touch before rendering or resolving commands ---
            const touchPress = event.pointerType === 'touch' && !handlerOptions?.scrollable;
            if (touchPress) haptic(14);
            const pickerFromPrediction = event.currentTarget.classList.contains('mobile-terminal-suggestion');
            const foodScroll = 'suggestedKey' in tile && tile.suggestedKey === 'sug-food'
                ? event.currentTarget.closest<HTMLElement>('.mobile-terminal-prediction-scroll') : null;
            const foodScrollStart = foodScroll?.scrollLeft || 0;
            let manuallyScrollingFood = false;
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
                lastX: event.clientX,
                lastY: event.clientY,
                pickerStartX: event.clientX,
                pickerStartY: event.clientY,
                pickerSelection: null,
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
            // CSS :active covers quick taps. Only mount React previews for swipes and holds.
            if (touchPress && deckGrid) {
                setPressingTileId(null); setActiveSwipe(null);
            } else {
                setPressingTileId(tile.id);
                setActiveSwipe(defaultCmd ? { tile, direction: 'center', command: defaultCmd, showTargets: false, deckGrid } : null);
            }

            const openHeldPicker = (current: GestureSession, directional: boolean) => {
                current.inPicker = true;
                current.pickerSelection = directional ? 'direction' : 'pointer';
                setPickerDirection(directional ? current.direction : null);
                current.pickerStartX = current.lastX;
                current.pickerStartY = current.lastY;
                setPressingTileId(null);
                setActiveSwipe(null);
                setIsHoldingPicker(true);
                const sugKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : null;
                const saved = savedPickerRef.current[current.tile.id];
                const suggestedAbility = Boolean(sugKey && (current.tile.id === 'skills' || current.tile.id === 'spells') && defaultCmd);
                const groupId = sugKey?.startsWith('fixed-') && suggestedAbility
                    ? sugKey.slice(6)
                    : suggestedAbility ? getTerminalAbilityGroup(defaultCmd!).id : saved?.groupId ?? 'all';
                if (sugKey === 'sug-control' || (sugKey?.startsWith('fixed-') && suggestedAbility)) {
                    const base = tilesRef.current.find(entry => entry.id === current.tile.id) || current.tile;
                    const all = sugKey === 'sug-control'
                        ? [...base.commands, ...current.tile.commands]
                        : [...tilesRef.current.filter(entry => entry.id === 'skills' || entry.id === 'spells').flatMap(entry => entry.commands), ...current.tile.commands];
                    const commands = all.filter((entry, index) => all.findIndex(cmd => cmd.command === entry.command) === index);
                    setPickerTile({ ...current.tile, pickerFromPrediction, commands, button: { ...current.tile.button, command: defaultCmd?.command || current.tile.button.command } });
                } else setPickerTile({ ...current.tile, pickerFromPrediction, button: { ...current.tile.button, command: defaultCmd?.command || current.tile.button.command } });
                const command = directional
                    ? current.command
                    : deckGrid || suggestedAbility || sugKey?.startsWith('sug-')
                        ? defaultCmd
                        : saved?.command ? current.tile.commands.find(entry => entry.command === saved.command) || null : defaultCmd;
                openTileIdRef.current = current.tile.id;
                activeGroupIdRef.current = groupId;
                setActiveGroupId(groupId);
                updateSelectedCommand(command);
                updateSelectedTarget(null);
                setOpenTileId(current.tile.id);
                haptic(18);
            };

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
                    openHeldPicker(current, false);
                }, HOLD_DELAY_MS);
            };

            const startDirectionalHold = (current: GestureSession) => {
                clearHoldTimer();
                if (!deckGrid || current.direction === 'center') return;
                holdTimerRef.current = setTimeout(() => {
                    const live = sessionRef.current;
                    if (!live || live.pointerId !== nextSession.pointerId || live.direction === 'center' || live.firedByRightHand || live.inPicker) return;
                    openHeldPicker(live, true);
                }, HOLD_DELAY_MS);
            };
            let outsideCenter = false;

            const onWindowMove = (moveEvent: PointerEvent) => {
                const current = sessionRef.current;
                if (!current || current.pointerId !== moveEvent.pointerId) return;
                if (current.hoveredClose) return;

                if (manuallyScrollingFood && foodScroll) {
                    foodScroll.scrollLeft = foodScrollStart - (moveEvent.clientX - current.startX);
                    return;
                }

                if (current.inPicker) {
                    if (current.tile.id === 'take') return;
                    const movedFromPicker = Math.hypot(moveEvent.clientX - current.pickerStartX, moveEvent.clientY - current.pickerStartY);
                    if (current.pickerSelection === 'direction' && movedFromPicker < DRAG_THRESHOLD_PX) {
                        current.lastX = moveEvent.clientX; current.lastY = moveEvent.clientY;
                        return;
                    }
                    current.pickerSelection = 'pointer';
                    setPickerDirection(null);
                    if (deckGrid && !current.slidToItem && movedFromPicker < DRAG_THRESHOLD_PX) return;
                    current.lastX = moveEvent.clientX; current.lastY = moveEvent.clientY;
                    handlePickerHover(moveEvent.clientX, moveEvent.clientY);
                    edgeScroll.update(moveEvent.clientX, moveEvent.clientY, handlePickerHover);
                    return;
                }

                edgeScroll.update(moveEvent.clientX, moveEvent.clientY);
                const dx = moveEvent.clientX - current.startX;
                const dy = moveEvent.clientY - current.startY;
                const dist = Math.hypot(dx, dy);
                current.lastX = moveEvent.clientX; current.lastY = moveEvent.clientY;
                if (handlerOptions?.scrollable && dist >= DRAG_THRESHOLD_PX) {
                    if (foodScroll) {
                        clearTimers(); edgeScroll.stop();
                        setPressingTileId(null); setActiveSwipe(null);
                        manuallyScrollingFood = true;
                        foodScroll.scrollLeft = foodScrollStart - dx;
                        return;
                    }
                    clearTimers(); detachWindowListeners(); edgeScroll.stop(); sessionRef.current = null;
                    setPressingTileId(null); setActiveSwipe(null);
                    return;
                }
                if (dist < DRAG_THRESHOLD_PX && outsideCenter) { outsideCenter = false; startCenterHold(); }
                else if (dist >= DRAG_THRESHOLD_PX) outsideCenter = true;

                let nextDir: SwipeDirection | 'center' = 'center';
                if (dist >= DRAG_THRESHOLD_PX) {
                    nextDir = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
                }
                if (nextDir !== current.direction) {
                    clearHoldTimer();
                    const returningToCenter = nextDir === 'center' && current.direction !== 'center';
                    current.direction = nextDir;
                    const nextCmd = nextDir !== 'center'
                        ? getSwipeCommand(current.tile, nextDir)
                        : returningToCenter ? null
                            : ('suggestedCommand' in current.tile && current.tile.suggestedCommand) || current.tile.commands.find(entry => entry.command === current.tile.button.command) || (current.tile.id === 'skills' && !current.tile.button.command ? null : current.tile.commands[0]) || null;
                    current.command = nextCmd;
                    setActiveSwipe({ tile: current.tile, direction: nextDir, command: nextCmd, showTargets: current.targetsVisible && Boolean(nextCmd), previewGrid: deckGrid && (current.targetsVisible || nextDir !== 'center'), deckGrid });
                    if (nextDir !== 'center') { haptic(12); startDirectionalHold(current); }
                }
            };

            const onWindowEnd = (endEvent: PointerEvent) => {
                const current = sessionRef.current;
                if (!current) return;
                if (manuallyScrollingFood) {
                    clearTimers(); detachWindowListeners(); edgeScroll.stop(); sessionRef.current = null;
                    return;
                }
                const showSwipeFeedback = endEvent.type === 'pointerup' && !current.inPicker && !current.firedByRightHand;
                finishMobileTerminalGesture({
                    event: endEvent, current, deckGrid, scrollable: handlerOptions?.scrollable, slimMode: handlerOptions?.slimMode,
                    sessionRef, clearTimers, detachWindowListeners, stopEdgeScroll: edgeScroll.stop,
                    handlePickerHover,
                    clearTransientUi: () => {
                        setPressingTileId(null); setActiveSwipe(null); setHoveringClose(false);
                        setHoveringCancel(false); setIsHoldingPicker(false); setHoveredCommand(null);
                    },
                    closePicker, getSwipeCommand, getValidTargetsForCommand, selectedCommandRef,
                    selectedTargetRef, onExecuteQuick, onExecutePair, onRememberAction,
                    onSyncAbilities, onOpenShop, onOpenReplyHistory, openPicker, setOpenTileId, setPickerDirection,
                    haptic: touchPress && !current.inPicker && current.direction === 'center' ? () => {} : haptic,
                });
                if (showSwipeFeedback && current.direction !== 'center') {
                    const tileKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : current.tile.id;
                    onSwipeFeedback?.(tileKey, current.direction);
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
                if (!current || current.pointerId !== nextSession.pointerId || current.inPicker || !current.command || current.firedByRightHand) return;
                if (deckGrid) {
                    if (current.direction === 'center') setActiveSwipe({ tile, direction: 'center', command: current.command, showTargets: false, previewGrid: true, deckGrid });
                    return;
                }
                if ('suggestedKey' in current.tile && (current.tile.suggestedKey === 'sug-shop' || current.tile.suggestedKey === 'sug-practice')) return;
                current.targetsVisible = true;
                setActiveSwipe({ tile: current.tile, direction: current.direction, command: current.command, showTargets: Boolean(current.command), previewGrid: deckGrid, deckGrid });
            }, TARGETS_DELAY_MS);

            startCenterHold();
        },
    }), [
        clearHoldTimer, clearTimers, closePicker, detachWindowListeners, edgeScroll, getSwipeCommand, setActiveGroupId,
        getValidTargetsForCommand, handlePickerHover, haptic, onExecutePair, onExecuteQuick, onSwipeFeedback,
        onRememberAction, onSyncAbilities, onOpenPractice, onOpenShop, onOpenReplyHistory,
        openPicker, updateSelectedCommand, updateSelectedTarget,
    ]);
}
