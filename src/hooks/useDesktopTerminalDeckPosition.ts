/** @file useDesktopTerminalDeckPosition.ts - Place the desktop deck below the map and align the right rail. */
import { useLayoutEffect, useState, type CSSProperties } from 'react';

// --- Desktop deck geometry ---
export const useDesktopTerminalDeckPosition = (minimized = false): CSSProperties | null => {
    const [position, setPosition] = useState<CSSProperties | null>(null);
    useLayoutEffect(() => {
        const log = document.querySelector<HTMLElement>('.desktop-center-column');
        if (!log) return;
        const map = document.querySelector<HTMLElement>('.map-drawer-desktop');
        const mapStack = document.querySelector<HTMLElement>('.left-drawer-stack');
        let footer = document.querySelector<HTMLElement>('#retro-character-footer');
        let toggles = document.querySelector<HTMLElement>('.desktop-top-right-toggles');
        const deckHeight = minimized ? 44 : 300;
        const deckReserve = deckHeight + 16;
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--desktop-terminal-deck-reserve', `${deckReserve}px`);
        let frame: number | null = null;
        const update = () => {
            frame = null;
            const rect = log.getBoundingClientRect();
            const mapRect = map?.getBoundingClientRect();
            const mapVisible = mapRect && mapRect.width > 0 && mapRect.height > 0;
            const leftColLeft = mapVisible ? Math.round(mapRect.left + 12) : 12;
            const leftColWidth = mapVisible ? Math.max(0, Math.round(mapRect.width - 24)) : Math.max(0, Math.round(rect.left - 24));
            const footerRect = footer?.getBoundingClientRect();
            const contentTop = footerRect && footerRect.width > 0 && footerRect.height > 0
                ? Math.ceil(footerRect.bottom + 8) : 8;
            const controlsRect = toggles?.getBoundingClientRect();
            const controlsHeight = controlsRect && controlsRect.width > 0 && controlsRect.height > 0
                ? Math.ceil(controlsRect.height) : 34;
            const contentBottom = controlsHeight + 14;
            if (rootStyle.getPropertyValue('--desktop-right-content-top') !== `${contentTop}px`) rootStyle.setProperty('--desktop-right-content-top', `${contentTop}px`);
            if (rootStyle.getPropertyValue('--desktop-right-content-bottom') !== `${contentBottom}px`) rootStyle.setProperty('--desktop-right-content-bottom', `${contentBottom}px`);
            if (rootStyle.getPropertyValue('--desktop-left-column-left') !== `${leftColLeft}px`) rootStyle.setProperty('--desktop-left-column-left', `${leftColLeft}px`);
            if (rootStyle.getPropertyValue('--desktop-left-column-width') !== `${leftColWidth}px`) rootStyle.setProperty('--desktop-left-column-width', `${leftColWidth}px`);
            const available = window.innerWidth - rect.right - 20;
            const width = Math.max(240, Math.min(660, available));
            const left = Math.min(rect.right + 12, window.innerWidth - width - 8);
            if (rootStyle.getPropertyValue('--desktop-right-column-left') !== `${left}px`) rootStyle.setProperty('--desktop-right-column-left', `${left}px`);
            if (rootStyle.getPropertyValue('--desktop-right-column-width') !== `${width}px`) rootStyle.setProperty('--desktop-right-column-width', `${width}px`);
            const bottomAlignedTop = Math.max(8, window.innerHeight - deckHeight - 8);
            const top = mapVisible ? Math.min(Math.ceil(mapRect.bottom + 8), bottomAlignedTop) : bottomAlignedTop;
            const deckTop = `${top}px`;
            if (rootStyle.getPropertyValue('--desktop-terminal-deck-top') !== deckTop) rootStyle.setProperty('--desktop-terminal-deck-top', deckTop);
            const height = Math.max(0, Math.min(deckHeight, window.innerHeight - top - 8));
            setPosition(previous => previous?.left === leftColLeft && previous?.width === leftColWidth && previous?.top === top && previous?.height === height
                ? previous : { left: leftColLeft, width: leftColWidth, top, height });
        };
        const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
        update();
        const observer = new ResizeObserver(schedule);
        observer.observe(log);
        if (map) observer.observe(map);
        if (mapStack) observer.observe(mapStack);
        if (footer) observer.observe(footer);
        if (toggles) observer.observe(toggles);
        if (log.parentElement) observer.observe(log.parentElement);
        const mutation = new MutationObserver(() => {
            // Transcript and picker updates leave both anchors in place.
            if (footer?.isConnected && toggles?.isConnected) return;
            const nextFooter = document.querySelector<HTMLElement>('#retro-character-footer');
            const nextToggles = document.querySelector<HTMLElement>('.desktop-top-right-toggles');
            if (nextFooter === footer && nextToggles === toggles) return;
            if (footer) observer.unobserve(footer);
            if (toggles) observer.unobserve(toggles);
            footer = nextFooter;
            toggles = nextToggles;
            if (footer) observer.observe(footer);
            if (toggles) observer.observe(toggles);
            schedule();
        });
        mutation.observe(document.body, { childList: true, subtree: true });
        window.addEventListener('resize', schedule);
        return () => {
            observer.disconnect(); mutation.disconnect(); window.removeEventListener('resize', schedule);
            rootStyle.removeProperty('--desktop-terminal-deck-reserve');
            rootStyle.removeProperty('--desktop-terminal-deck-top');
            rootStyle.removeProperty('--desktop-right-content-top');
            rootStyle.removeProperty('--desktop-right-content-bottom');
            rootStyle.removeProperty('--desktop-left-column-left');
            rootStyle.removeProperty('--desktop-left-column-width');
            rootStyle.removeProperty('--desktop-right-column-left');
            rootStyle.removeProperty('--desktop-right-column-width');
            if (frame !== null) cancelAnimationFrame(frame);
        };
    }, [minimized]);
    return position;
};
