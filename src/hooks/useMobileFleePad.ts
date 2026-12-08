/** @file useMobileFleePad.ts - Held Flee gesture and alternate retreat commands. */
import { useCallback, useEffect, useRef, useState } from 'react';

// --- Gesture state ---
export type FleePadCommand = 'flee' | 'disengage' | 'escape';
export const useMobileFleePad = (execute: (command: FleePadCommand) => void, haptic: (duration: number) => void) => {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState<FleePadCommand | null>('flee');
    const selected = useRef<FleePadCommand | null>('flee');

    useEffect(() => {
        if (!open) return;
        const move = (event: PointerEvent) => {
            if (!event.isPrimary) return;
            const element = document.elementFromPoint(event.clientX, event.clientY);
            if (!element?.closest('.mobile-terminal-observe-grid')) return;
            const value = element.closest<HTMLElement>('[data-flee-command]')?.dataset.fleeCommand;
            const next = value === 'flee' || value === 'disengage' || value === 'escape' ? value : null;
            if (selected.current !== next) {
                selected.current = next; setActive(next); haptic(10);
            }
        };
        window.addEventListener('pointermove', move, { passive: true });
        return () => window.removeEventListener('pointermove', move);
    }, [open, haptic]);

    const begin = useCallback(() => { selected.current = 'flee'; setActive('flee'); setOpen(true); }, []);
    const end = useCallback((canceled: boolean) => {
        if (!canceled && selected.current) { haptic(16); execute(selected.current); }
        setOpen(false);
    }, [execute, haptic]);
    return { open, active, begin, end };
};
