/** @file useHeldPanelSecondTouch.ts - Enables a second touch to activate held-panel controls. */
import { useEffect } from 'react';

// --- Secondary touch tracking ---
export function useHeldPanelSecondTouch(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;
        const touches = new Map<number, { target: HTMLElement; x: number; y: number; moved: boolean }>();
        const down = (event: PointerEvent) => {
            if (event.pointerType !== 'touch' || event.isPrimary || !document.querySelector('[data-active-movement-hold]')) return;
            const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button, a, .inline-btn, .pinned-gear-item-row, .mobile-people-group-table tbody tr, .mobile-people-who-row, .mobile-terminal-shop-row') : null;
            if (!target?.closest('.pinned-gear-report, .mobile-people-popover, .mobile-terminal-shop-picker')) return;
            touches.set(event.pointerId, { target, x: event.clientX, y: event.clientY, moved: false });
            event.preventDefault();
        };
        const move = (event: PointerEvent) => {
            const touch = touches.get(event.pointerId);
            if (touch && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.moved = true;
        };
        const end = (event: PointerEvent) => {
            const touch = touches.get(event.pointerId);
            if (!touch) return;
            touches.delete(event.pointerId);
            if (event.type === 'pointerup' && !touch.moved && touch.target.isConnected) touch.target.click();
        };
        document.addEventListener('pointerdown', down, true);
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerup', end, true);
        document.addEventListener('pointercancel', end, true);
        return () => {
            document.removeEventListener('pointerdown', down, true);
            document.removeEventListener('pointermove', move, true);
            document.removeEventListener('pointerup', end, true);
            document.removeEventListener('pointercancel', end, true);
        };
    }, [enabled]);
}
