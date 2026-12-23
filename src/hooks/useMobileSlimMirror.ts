/** @file useMobileSlimMirror.ts — Tracks which horizontal half started a mobile hold gesture to mirror slim-mode hold menus. */
import React from 'react';

// --- Anchor-Aware Mirroring Hook ---
export const useMobileSlimMirror = (enabled: boolean): boolean => {
    const [mirrored, setMirrored] = React.useState(false);

    React.useEffect(() => {
        if (!enabled) {
            setMirrored(false);
            return;
        }
        const onPointerDown = (event: PointerEvent) => {
            if (!event.isPrimary) return;
            const target = event.target as Element | null;
            if (!target?.closest('.mobile-terminal-grid, .movement-pad')) return;
            const width = window.innerWidth || document.documentElement.clientWidth || 390;
            setMirrored(event.clientX > width / 2);
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        return () => document.removeEventListener('pointerdown', onPointerDown, true);
    }, [enabled]);

    return mirrored;
};
