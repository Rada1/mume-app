/** @file useMovementPadSwipe.ts - Short directional gestures on movement pad cells. */
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { SwipeDirection } from '../types';

// --- Pointer gesture ---
const OCTANTS: SwipeDirection[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
export const useMovementPadSwipe = (run: ((cell: string, direction: SwipeDirection) => void) | undefined, cancelHold: () => void, resolve?: (cell: string, direction: SwipeDirection) => string | null, preview?: (command: string | null) => void, hold?: (cell: string, command: string) => boolean, releaseHold?: (canceled: boolean) => void) => {
    const session = useRef<{ id: number; cell: string; element: HTMLElement; x: number; y: number; direction?: SwipeDirection; moved: boolean; held?: boolean } | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const suppress = useRef(false);
    const currentRun = useRef(run); currentRun.current = run;
    const cancel = useRef(cancelHold); cancel.current = cancelHold;
    const resolveRef = useRef(resolve); resolveRef.current = resolve;
    const previewRef = useRef(preview); previewRef.current = preview;
    const holdRef = useRef(hold); holdRef.current = hold;
    const releaseRef = useRef(releaseHold); releaseRef.current = releaseHold;
    const [activeSwipe, setActiveSwipe] = useState<{ cell: string; direction: SwipeDirection; command: string | null } | null>(null);
    useEffect(() => {
        const move = (event: PointerEvent) => {
            const active = session.current;
            if (!active || active.id !== event.pointerId || active.element.dataset.activeMovementHold === 'true') return;
            if (active.held) return;
            const dx = event.clientX - active.x, dy = event.clientY - active.y;
            if (Math.hypot(dx, dy) < 18) return;
            if (!active.moved) { active.moved = true; cancel.current(); }
            const direction = OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
            if (active.direction === direction) return;
            active.direction = direction;
            const command = resolveRef.current?.(active.cell, direction) ?? null;
            if (timer.current) clearTimeout(timer.current);
            if (command && holdRef.current) timer.current = setTimeout(() => {
                if (session.current === active && active.direction === direction) active.held = holdRef.current?.(active.cell, command) || false;
            }, 220);
            setActiveSwipe({ cell: active.cell, direction, command });
            previewRef.current?.(command);
        };
        const end = (event: PointerEvent) => {
            const active = session.current;
            if (!active || active.id !== event.pointerId) return;
            session.current = null;
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            setActiveSwipe(null);
            if (active.moved) previewRef.current?.(null);
            if (!active.moved) return;
            suppress.current = true;
            window.setTimeout(() => { suppress.current = false; }, 500);
            if (active.held) {
                const target = event.type !== 'pointercancel' ? document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-terminal-target], [data-menu-item="true"]') : null;
                target?.click();
                releaseRef.current?.(event.type === 'pointercancel');
            } else if (event.type !== 'pointercancel' && active.direction) currentRun.current?.(active.cell, active.direction);
        };
        window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true);
        return () => { if (timer.current) clearTimeout(timer.current); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true); };
    }, []);
    return {
        activeSwipe,
        onPointerDownCapture: (event: React.PointerEvent<HTMLDivElement>) => {
            if (!currentRun.current || event.button !== 0 || !(event.target instanceof Element)) return;
            const element = event.target.closest<HTMLElement>('button.movement-pad-cell');
            if (!element || element.matches(':disabled') || element.dataset.mapGesture === 'true') return;
            const cell = ['u', 'n', 'w', 'e', 's', 'd', 'look', 'follow', 'flee'].find(name => element.classList.contains(`pad-${name}`));
            if (!cell) return;
            suppress.current = false; session.current = { id: event.pointerId, cell, element, x: event.clientX, y: event.clientY, moved: false };
        },
        onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
            if (suppress.current && event.detail !== 0) { suppress.current = false; event.preventDefault(); event.stopPropagation(); }
        },
    };
};
