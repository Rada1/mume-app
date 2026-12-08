/** @file useDesktopBrowseGesture.ts — Mouse press-and-hold, right-click and Shift+click to open an expanded panel. */
import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

const DEFAULT_HOLD_MS = 320;

// --- Desktop Browse Gesture ---
// Mirrors the mobile long-press: plain click still runs the primary command, while holding the mouse button,
// right-clicking, or Shift+clicking anywhere on the control opens its actions and targets.
export const useDesktopBrowseGesture = <T,>(
    onBrowse: (value: T, element: HTMLElement) => void,
    enabled = true,
    delayMs = DEFAULT_HOLD_MS,
) => {
    const timerRef = useRef<number>(0);
    const suppressedRef = useRef<{ value: T } | null>(null);
    const onBrowseRef = useRef(onBrowse);
    onBrowseRef.current = onBrowse;

    const clearTimer = useCallback(() => {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = 0;
    }, []);

    useEffect(() => clearTimer, [clearTimer]);

    const bind = useCallback((value: T) => ({
        onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
            suppressedRef.current = null;
            clearTimer();
            if (!enabled || event.pointerType !== 'mouse' || event.button !== 0) return;
            const element = event.currentTarget;
            timerRef.current = window.setTimeout(() => {
                timerRef.current = 0;
                suppressedRef.current = { value };
                onBrowseRef.current(value, element);
            }, delayMs);
        },
        onPointerUp: clearTimer,
        onPointerLeave: clearTimer,
        onPointerCancel: clearTimer,
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
            if (!enabled) return;
            event.preventDefault();
            clearTimer();
            suppressedRef.current = null;
            onBrowseRef.current(value, event.currentTarget);
        },
        onClickCapture: (event: ReactMouseEvent<HTMLElement>) => {
            const suppressed = suppressedRef.current;
            if (suppressed && Object.is(suppressed.value, value)) {
                suppressedRef.current = null;
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            if (enabled && event.shiftKey) {
                event.preventDefault();
                event.stopPropagation();
                onBrowseRef.current(value, event.currentTarget);
            }
        },
    }), [clearTimer, delayMs, enabled]);

    return bind;
};
