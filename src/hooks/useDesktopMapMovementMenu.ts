/** @file useDesktopMapMovementMenu.ts — Hover lifetime and placement beside desktop direction buttons. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { menuVerticalPlacement } from '../utils/menuVerticalPlacement';

// --- Hover navigation and cleanup ---
export const useDesktopMapMovementMenu = (clearPreview: () => void) => {
    const [menu, setMenu] = useState<{direction: string; style: CSSProperties; inTerminalDeck?: boolean} | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const clearPreviewRef = useRef(clearPreview); clearPreviewRef.current = clearPreview;
    const cancelClose = () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; };
    const close = () => { cancelClose(); setMenu(null); clearPreviewRef.current(); };
    const scheduleClose = () => { cancelClose(); timer.current = setTimeout(close, 200); };
    const show = (direction: string, element: HTMLElement) => {
        cancelClose();
        const rect = element.getBoundingClientRect();
        const padRect = element.closest('.desktop-map-movement-pad')?.getBoundingClientRect() || rect;
        const deckGrid = element.closest('.desktop-terminal-deck')?.querySelector<HTMLElement>('.desktop-terminal-grid');
        if (deckGrid) {
            const bounds = deckGrid.getBoundingClientRect();
            setMenu({ direction, inTerminalDeck: true, style: {
                top: bounds.top, left: bounds.left, width: bounds.width, height: bounds.height, maxHeight: bounds.height,
                '--terminal-movement-menu-width': `${bounds.width}px`,
            } as CSSProperties });
            return;
        }
        const spaceLeft = padRect.left - 16;
        const openLeft = spaceLeft >= 160;
        const width = openLeft
            ? Math.min(240, Math.max(160, spaceLeft))
            : Math.min(240, Math.max(0, window.innerWidth - (padRect.right + 8) - 8));
        const left = openLeft ? Math.max(8, padRect.left - width - 8) : padRect.right + 8;
        setMenu({direction, style: {width, left,
            ...menuVerticalPlacement(padRect.top, padRect.bottom, window.innerHeight, true)}});
    };
    useEffect(() => () => { cancelClose(); clearPreviewRef.current(); }, []);
    useEffect(() => {
        if (!menu) return;
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        const outside = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest('.desktop-map-movement-pad,.desktop-map-movement-menu')) close();
        };
        window.addEventListener('keydown', escape);
        window.addEventListener('pointerdown', outside);
        window.addEventListener('resize', close);
        return () => { window.removeEventListener('keydown', escape); window.removeEventListener('pointerdown', outside); window.removeEventListener('resize', close); };
    }, [Boolean(menu)]);
    return {menu, show, close, scheduleClose, cancelClose};
};
