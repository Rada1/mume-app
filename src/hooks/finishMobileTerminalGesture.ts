/** @file finishMobileTerminalGesture.ts — Release and dispatch rules for terminal deck gestures. */
import type React from 'react';
import type { CustomButton, SwipeDirection } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { GestureSession } from './useMobileTerminalGestures';
import type { MobileTerminalTile } from './useMobileTerminalDeck';
import type { TerminalTileId } from '../utils/mobileTerminalDeck';
import { MOBILE_TERMINAL_TAKE_ALL } from '../utils/mobileTerminalDeck';
import { isMobileCommandTargetless } from '../utils/mobileCommandTiles';
import { getMobileTerminalPointedTarget } from '../utils/mobileTerminalPointedTarget';
import { focusVisibleCommandInput } from '../utils/focusVisibleCommandInput';
import { useUIStore } from '../stores/useUIStore';

const OCTANTS: SwipeDirection[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const DRAG_THRESHOLD_PX = 14;

export interface MobileTerminalGestureReleaseOptions {
    event: PointerEvent;
    current: GestureSession;
    deckGrid: boolean;
    scrollable?: boolean;
    slimMode?: boolean;
    sessionRef: React.MutableRefObject<GestureSession | null>;
    clearTimers: () => void;
    detachWindowListeners: () => void;
    stopEdgeScroll: () => void;
    handlePickerHover: (clientX: number, clientY: number) => void;
    clearTransientUi: () => void;
    closePicker: () => void;
    getSwipeCommand: (tile: import('./useMobileTerminalDeck').MobileTerminalTile, direction: SwipeDirection) => CustomButton | null;
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    selectedCommandRef: React.MutableRefObject<CustomButton | null>;
    selectedTargetRef: React.MutableRefObject<CommandActionTargetEntry | null>;
    onExecuteQuick: (button: CustomButton, event: React.MouseEvent, tileId: TerminalTileId) => void;
    onExecutePair: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onRememberAction?: (tileKey: string, button: CustomButton) => void;
    onSyncAbilities?: () => boolean;
    onOpenShop?: () => void;
    onOpenReplyHistory?: () => void;
    openPicker: (tileId: TerminalTileId, initialGroupId?: string) => void;
    setOpenTileId: React.Dispatch<React.SetStateAction<TerminalTileId | null>>;
    setPickerDirection: React.Dispatch<React.SetStateAction<SwipeDirection | 'center' | null>>;
    haptic: (duration: number) => void;
}

export function finishMobileTerminalGesture(options: MobileTerminalGestureReleaseOptions) {
    const {
        event, current, deckGrid, scrollable, slimMode, sessionRef, clearTimers, detachWindowListeners,
        stopEdgeScroll, handlePickerHover, clearTransientUi, closePicker, getSwipeCommand,
        getValidTargetsForCommand, selectedCommandRef, selectedTargetRef, onExecuteQuick,
        onExecutePair, onRememberAction, onSyncAbilities, onOpenShop, onOpenReplyHistory,
        openPicker, setOpenTileId, setPickerDirection, haptic,
    } = options;
    if (current.pointerId !== event.pointerId) return;
    if (current.inPicker && current.pickerSelection === 'direction'
        && Math.hypot(event.clientX - current.pickerStartX, event.clientY - current.pickerStartY) >= DRAG_THRESHOLD_PX) {
        current.pickerSelection = 'pointer';
        setPickerDirection(null);
        handlePickerHover(event.clientX, event.clientY);
    }
    clearTimers();
    detachWindowListeners(); stopEdgeScroll(); sessionRef.current = null;
    clearTransientUi();

    if (event.type === 'pointercancel' || current.hoveredClose || current.firedByRightHand) {
        if (current.inPicker) closePicker();
        return;
    }

    const syntheticMouse = event as unknown as React.MouseEvent;
    if (current.inPicker) {
        if (slimMode && !current.slidToItem) { closePicker(); return; }
        const directionalRelease = current.pickerSelection === 'direction';
        if (deckGrid && !directionalRelease && !current.slidToItem
            && Math.hypot(event.clientX - current.pickerStartX, event.clientY - current.pickerStartY) < DRAG_THRESHOLD_PX) return;
        const isPredictedLoot = current.tile.id === 'take' && 'suggestedKey' in current.tile && current.tile.suggestedKey === 'sug-take';
        if (current.tile.id === 'take' && !isPredictedLoot) return;
        const releasedEl = document.elementFromPoint(event.clientX, event.clientY);
        const cargo = current.tile.id === 'mount' ? releasedEl?.closest<HTMLElement>('[data-terminal-cargo]') : null;
        if (cargo) { cargo.click(); return; }
        if (current.tile.id === 'mount' && !current.slidToItem) return;
        if (!directionalRelease && releasedEl?.closest('.mobile-terminal-swipe-empty, .mobile-terminal-swipe-grid button:disabled')) { closePicker(); return; }
        if (!directionalRelease && releasedEl && !releasedEl.closest('.mobile-terminal-picker, .mobile-terminal-swipe-targets, .mobile-terminal-grid-branch')) { closePicker(); return; }
        const command = selectedCommandRef.current;
        if (directionalRelease && !command) return;
        const targets = command ? getValidTargetsForCommand(current.tile.id, command) : [];
        const selected = selectedTargetRef.current;
        const target = (selected && targets.find(entry => entry.id === selected.id))
            || (command ? getMobileTerminalPointedTarget(current.tile, command, targets, useUIStore.getState().selectedTarget) : undefined);
        if (command?.id.startsWith('mobile-empty-')) { closePicker(); return; }
        if (current.tile.id === 'rent' && !current.slidToItem) return;
        if (isPredictedLoot && !target && (!command || !isMobileCommandTargetless(command, current.tile.id))) { closePicker(); return; }
        try {
            const tileKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : current.tile.id;
            if (command && target && !isMobileCommandTargetless(command, current.tile.id)) {
                haptic(16); onRememberAction?.(tileKey, command); onExecutePair(command, target, syntheticMouse);
            } else if (command) {
                haptic(16); onRememberAction?.(tileKey, command); onExecuteQuick(command, syntheticMouse, current.tile.id);
            }
        } finally { closePicker(); }
        return;
    }

    if (((current.tile.id === 'skills' || current.tile.id === 'spells')
        || ('suggestedKey' in current.tile && ['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(current.tile.suggestedKey)))
        && onSyncAbilities?.()) { haptic(14); return; }
    let chosen = current.command;
    if (scrollable && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) >= DRAG_THRESHOLD_PX) return;
    if (current.direction === 'center') {
        const dx = event.clientX - current.startX;
        const dy = event.clientY - current.startY;
        if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
            current.direction = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
            chosen = getSwipeCommand(current.tile as MobileTerminalTile, current.direction);
        }
    }
    if (current.tile.id === 'take' && current.direction === 'center') { haptic(14); onExecuteQuick(MOBILE_TERMINAL_TAKE_ALL, syntheticMouse, 'take'); return; }
    if (!chosen) {
        if (current.direction === 'center') {
            if ((current.tile.id === 'skills' || current.tile.id === 'spells') && onSyncAbilities?.()) { haptic(14); return; }
            setOpenTileId(current.tile.id);
        }
        return;
    }
    haptic(14);
    if ('suggestedKey' in current.tile && current.tile.suggestedKey === 'sug-shop' && current.direction === 'center' && onOpenShop) { onOpenShop(); return; }
    if (chosen.id.startsWith('mobile-empty-')) {
        if ((current.tile.id === 'skills' || current.tile.id === 'spells') && onSyncAbilities?.()) return;
        openPicker(current.tile.id, 'suggestedKey' in current.tile && current.tile.suggestedKey.startsWith('fixed-') ? current.tile.suggestedKey.slice(6) : undefined);
        return;
    }
    if ('suggestedKey' in current.tile && ['fixed-loot', 'fixed-take', 'fixed-doors'].includes(current.tile.suggestedKey)
        && !current.tile.suggestedTarget && !isMobileCommandTargetless(chosen, current.tile.id)) { openPicker(current.tile.id); return; }
    const pointedTarget = getMobileTerminalPointedTarget(current.tile, chosen, getValidTargetsForCommand(current.tile.id, chosen), useUIStore.getState().selectedTarget);
    const tileKey = 'suggestedKey' in current.tile ? current.tile.suggestedKey : current.tile.id;
    if (current.direction !== 'center') onRememberAction?.(tileKey, chosen);
    if (pointedTarget && !isMobileCommandTargetless(chosen, current.tile.id)) onExecutePair(chosen, pointedTarget, syntheticMouse);
    else onExecuteQuick(chosen, syntheticMouse, current.tile.id);
    if (tileKey === 'sug-reply') { onOpenReplyHistory?.(); focusVisibleCommandInput(); }
}
