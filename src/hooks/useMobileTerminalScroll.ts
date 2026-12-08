/** @file useMobileTerminalScroll.ts — Multi-touch pointer drag-scroll, second-finger tap, and edge-hover auto-scroll. */
import { useCallback, useEffect, useRef } from 'react';
import type React from 'react';

const EDGE_ZONE_PX = 36;
const MAX_SPEED_PX_PER_FRAME = 7;
const DRAG_CLICK_THRESHOLD_PX = 7;
const ROW_HOLD_MS = 260;

interface RowHoldCallbacks {
    canHold: (row: HTMLButtonElement) => boolean;
    onStart: (row: HTMLButtonElement) => void;
    onHover: (x: number, y: number) => void;
    onEnd: (event: React.PointerEvent<HTMLElement>, cancelled: boolean) => void;
}

// --- Multi-Touch Independent Drag-Scroll & Tap (works even while finger #1 holds a left tile) ---
export const useMultiTouchDragScroll = (
    onTapRow?: (rowEl: HTMLButtonElement, event: React.PointerEvent<HTMLElement>) => void,
    hold?: RowHoldCallbacks,
    nativePrimaryTap = false,
) => {
    const dragRef = useRef<{
        pointerId: number;
        el: HTMLElement;
        startX: number;
        startY: number;
        startScrollTop: number;
        canScroll: boolean;
        moved: boolean;
        held: boolean;
        downRow: HTMLButtonElement | null;
    } | null>(null);
    const suppressClickUntilRef = useRef(0);
    const onTapRowRef = useRef(onTapRow);
    onTapRowRef.current = onTapRow;
    const holdRef = useRef(hold);
    holdRef.current = hold;
    const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const edge = useEdgeAutoScroll();
    const clearHoldTimer = useCallback(() => {
        if (holdTimer.current !== null) clearTimeout(holdTimer.current);
        holdTimer.current = null;
    }, []);
    useEffect(() => clearHoldTimer, [clearHoldTimer]);

    const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || dragRef.current?.held) return;
        const el = event.currentTarget;
        const target = event.target instanceof Element ? event.target : null;
        const downRow = target?.closest<HTMLButtonElement>('button.mobile-terminal-row:not(:disabled)') || null;
        dragRef.current = {
            pointerId: event.pointerId,
            el,
            startX: event.clientX,
            startY: event.clientY,
            startScrollTop: el.scrollTop,
            canScroll: el.scrollHeight > el.clientHeight,
            moved: false,
            held: false,
            downRow,
        };
        clearHoldTimer();
        if (downRow && holdRef.current?.canHold(downRow)) {
            holdTimer.current = setTimeout(() => {
                const drag = dragRef.current;
                if (!drag || drag.moved || drag.pointerId !== event.pointerId) return;
                drag.held = true;
                try { el.setPointerCapture(drag.pointerId); } catch { /* pointer unavailable */ }
                holdRef.current?.onStart(downRow);
            }, ROW_HOLD_MS);
        }
    }, [clearHoldTimer]);

    const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        if (drag.held) {
            holdRef.current?.onHover(event.clientX, event.clientY);
            edge.update(event.clientX, event.clientY, (x, y) => holdRef.current?.onHover(x, y));
            return;
        }
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && (Math.abs(dy) >= DRAG_CLICK_THRESHOLD_PX || Math.abs(dx) >= 12)) {
            drag.moved = true;
            clearHoldTimer();
            if (drag.canScroll) {
                try {
                    drag.el.setPointerCapture(event.pointerId);
                } catch {
                    // ignore if pointer cannot be captured
                }
            }
        }
        if (drag.moved && drag.canScroll) {
            drag.el.scrollTop = drag.startScrollTop - dy;
        }
    }, [clearHoldTimer, edge]);

    const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        try {
            if (drag.el.hasPointerCapture(event.pointerId)) {
                drag.el.releasePointerCapture(event.pointerId);
            }
        } catch {
            // ignore
        }
        clearHoldTimer(); edge.stop();
        dragRef.current = null;
        // Let primary taps reach the native click handler when opening the keyboard.
        if (nativePrimaryTap && event.isPrimary && !drag.held && !drag.moved && drag.downRow) {
            suppressClickUntilRef.current = 0;
            return;
        }
        suppressClickUntilRef.current = Date.now() + 360;

        if (drag.held) { holdRef.current?.onEnd(event, false); return; }
        if (!drag.moved && drag.downRow && onTapRowRef.current) {
            onTapRowRef.current(drag.downRow, event);
        }
    }, [clearHoldTimer, edge, nativePrimaryTap]);

    const onPointerCancel = useCallback((event: React.PointerEvent<HTMLElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        try {
            if (drag.el.hasPointerCapture(event.pointerId)) {
                drag.el.releasePointerCapture(event.pointerId);
            }
        } catch {
            // ignore
        }
        clearHoldTimer(); edge.stop();
        dragRef.current = null;
        if (drag.held) holdRef.current?.onEnd(event, true);
    }, [clearHoldTimer, edge]);

    const onClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
        if (Date.now() < suppressClickUntilRef.current) {
            event.preventDefault();
            event.stopPropagation();
        }
    }, []);

    return {
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel,
        onClickCapture,
    };
};

// --- Edge-Hover Auto-Scroll (while holding & sliding a finger near top/bottom of a menu) ---
export const useEdgeAutoScroll = () => {
    const rafRef = useRef<number | null>(null);
    const stateRef = useRef<{
        el: HTMLElement;
        speed: number;
        clientX: number;
        clientY: number;
        onTick?: (x: number, y: number) => void;
    } | null>(null);

    const stop = useCallback(() => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        stateRef.current = null;
    }, []);

    useEffect(() => stop, [stop]);

    const update = useCallback((clientX: number, clientY: number, onTick?: (x: number, y: number) => void) => {
        const hit = document.elementFromPoint(clientX, clientY);
        const scrollEl = hit?.closest<HTMLElement>('[data-terminal-scroll="true"]') || null;
        if (!scrollEl || scrollEl.scrollHeight <= scrollEl.clientHeight) {
            stop();
            return;
        }

        const rect = scrollEl.getBoundingClientRect();
        const distTop = clientY - rect.top;
        const distBottom = rect.bottom - clientY;
        let speed = 0;

        if (distTop >= 0 && distTop < EDGE_ZONE_PX && scrollEl.scrollTop > 0) {
            const ratio = 1 - distTop / EDGE_ZONE_PX;
            speed = -Math.max(1.5, ratio * MAX_SPEED_PX_PER_FRAME);
        } else if (distBottom >= 0 && distBottom < EDGE_ZONE_PX && scrollEl.scrollTop + scrollEl.clientHeight < scrollEl.scrollHeight) {
            const ratio = 1 - distBottom / EDGE_ZONE_PX;
            speed = Math.max(1.5, ratio * MAX_SPEED_PX_PER_FRAME);
        }

        if (speed === 0) {
            stop();
            return;
        }

        stateRef.current = { el: scrollEl, speed, clientX, clientY, onTick };
        if (rafRef.current === null) {
            const step = () => {
                const cur = stateRef.current;
                if (!cur) {
                    rafRef.current = null;
                    return;
                }
                const before = cur.el.scrollTop;
                cur.el.scrollTop = before + cur.speed;
                if (cur.el.scrollTop !== before) {
                    cur.onTick?.(cur.clientX, cur.clientY);
                    rafRef.current = requestAnimationFrame(step);
                } else {
                    stop();
                }
            };
            rafRef.current = requestAnimationFrame(step);
        }
    }, [stop]);

    return { update, stop };
};
