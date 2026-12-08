/**
 * @file useSpectatePanelDrag.ts
 * @description Pointer-drag positioning hook for the floating unified spectate panel.
 */

// --- Logic Section ---
import React, { useCallback, useRef, useState } from 'react';

interface PanelPosition {
    right: number;
    top: number;
}

interface DragOrigin {
    startX: number;
    startY: number;
    startRight: number;
    startTop: number;
    width: number;
    height: number;
}

const EDGE_MARGIN = 8;

export function useSpectatePanelDrag() {
    const [position, setPosition] = useState<PanelPosition | null>(null);
    const dragRef = useRef<DragOrigin | null>(null);

    const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, input, [data-no-drag="true"]')) return;

        const rect = e.currentTarget.getBoundingClientRect();
        dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            startRight: window.innerWidth - rect.right,
            startTop: rect.top,
            width: rect.width,
            height: rect.height,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        const origin = dragRef.current;
        if (!origin) return;

        const maxRight = Math.max(EDGE_MARGIN, window.innerWidth - origin.width - EDGE_MARGIN);
        const maxTop = Math.max(EDGE_MARGIN, window.innerHeight - origin.height - EDGE_MARGIN);

        setPosition({
            right: Math.min(maxRight, Math.max(EDGE_MARGIN, origin.startRight - (e.clientX - origin.startX))),
            top: Math.min(maxTop, Math.max(EDGE_MARGIN, origin.startTop + (e.clientY - origin.startY))),
        });
    }, []);

    const onPointerUp = useCallback(() => {
        dragRef.current = null;
    }, []);

    return {
        position,
        dragHandlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: onPointerUp,
        },
    };
}
