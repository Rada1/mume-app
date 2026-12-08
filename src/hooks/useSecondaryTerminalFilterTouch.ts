/** @file useSecondaryTerminalFilterTouch.ts - Activate and scroll picker filters with a second touch. */
import { useCallback, useRef } from 'react';
import type React from 'react';

// --- Secondary touch handling ---
export const useSecondaryTerminalFilterTouch = () => {
    const touch = useRef<{ id: number; x: number; y: number; button: HTMLButtonElement } | null>(null);
    const suppressClickUntil = useRef(0);
    const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
        if (event.pointerType !== 'touch' || event.isPrimary) return;
        const button = (event.target as Element).closest<HTMLButtonElement>('button');
        if (button && !button.disabled) touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, button };
    }, []);
    const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
        const current = touch.current;
        if (!current || current.id !== event.pointerId) return;
        touch.current = null;
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 8) return;
        if (!current.button.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
        suppressClickUntil.current = Date.now() + 500;
        current.button.click();
    }, []);
    const onPointerCancel = useCallback((event: React.PointerEvent<HTMLElement>) => {
        if (touch.current?.id === event.pointerId) touch.current = null;
    }, []);
    const onClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
        if (event.nativeEvent.isTrusted && Date.now() < suppressClickUntil.current) {
            suppressClickUntil.current = 0;
            event.preventDefault();
            event.stopPropagation();
        }
    }, []);
    return { onPointerDown, onPointerUp, onPointerCancel, onClickCapture };
};
