/** @file useHeldPanelSecondTouch.ts - Enables a second touch to activate held-panel controls. */
import { useEffect } from 'react';

// --- Secondary touch tracking ---
export function useHeldPanelSecondTouch(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;
        const touches = new Map<number, { target: HTMLElement | null; scroll: HTMLElement | null; x: number; y: number; lastY: number; moved: boolean }>();
        const down = (event: PointerEvent) => {
            if (event.pointerType !== 'touch' || event.isPrimary || !document.querySelector('[data-active-movement-hold]')) return;
            const element = event.target instanceof Element ? event.target : null;
            const panel = element?.closest<HTMLElement>('.pinned-gear-report, .mobile-people-popover, .mobile-terminal-shop-picker, .mobile-practice-report');
            if (!element || !panel || element.closest('input, textarea, select')) return;
            const target = element.closest<HTMLElement>('button, a, .inline-btn, .pinned-gear-item-row, .mobile-people-group-table tbody tr, .mobile-people-who-row, .mobile-terminal-shop-row');
            let scroll: HTMLElement | null = null;
            if (panel.classList.contains('mobile-terminal-shop-picker') || panel.classList.contains('mobile-practice-report')) {
                let current: HTMLElement | null = element instanceof HTMLElement ? element : element.parentElement;
                while (current && panel.contains(current)) {
                    if (current.scrollHeight > current.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(current).overflowY)) { scroll = current; break; }
                    current = current.parentElement;
                }
            }
            if (!target && !scroll) return;
            touches.set(event.pointerId, { target, scroll, x: event.clientX, y: event.clientY, lastY: event.clientY, moved: false });
            event.preventDefault();
        };
        const move = (event: PointerEvent) => {
            const touch = touches.get(event.pointerId);
            if (!touch) return;
            if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.moved = true;
            if (touch.scroll && touch.moved) {
                touch.scroll.scrollTop += touch.lastY - event.clientY;
                event.preventDefault();
            }
            touch.lastY = event.clientY;
        };
        const end = (event: PointerEvent) => {
            const touch = touches.get(event.pointerId);
            if (!touch) return;
            touches.delete(event.pointerId);
            if (event.type === 'pointerup' && !touch.moved && touch.target?.isConnected) touch.target.click();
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
