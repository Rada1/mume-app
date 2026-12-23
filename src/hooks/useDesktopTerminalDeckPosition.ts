/** @file useDesktopTerminalDeckPosition.ts - Float the desktop deck over the bottom of the map aligned with the right utility row. */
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
        let deckEl = document.querySelector<HTMLElement>('.desktop-terminal-deck');
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--desktop-terminal-deck-reserve', '0px');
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
            const controlsVisible = Boolean(controlsRect && controlsRect.width > 0 && controlsRect.height > 0);
            const controlsHeight = controlsVisible ? Math.ceil(controlsRect!.height) : 34;
            const contentBottom = controlsHeight + 14;
            // Align the deck's bottom edge with the Group / Who / Equipment / Inventory / Practice row.
            const deckBottom = controlsVisible
                ? Math.max(8, Math.round(window.innerHeight - controlsRect!.bottom))
                : 8;
            if (rootStyle.getPropertyValue('--desktop-right-content-top') !== `${contentTop}px`) rootStyle.setProperty('--desktop-right-content-top', `${contentTop}px`);
            if (rootStyle.getPropertyValue('--desktop-right-content-bottom') !== `${contentBottom}px`) rootStyle.setProperty('--desktop-right-content-bottom', `${contentBottom}px`);
            if (rootStyle.getPropertyValue('--desktop-left-column-left') !== `${leftColLeft}px`) rootStyle.setProperty('--desktop-left-column-left', `${leftColLeft}px`);
            if (rootStyle.getPropertyValue('--desktop-left-column-width') !== `${leftColWidth}px`) rootStyle.setProperty('--desktop-left-column-width', `${leftColWidth}px`);
            const available = window.innerWidth - rect.right - 20;
            const width = Math.max(240, Math.min(660, available));
            const left = Math.min(rect.right + 12, window.innerWidth - width - 8);
            if (rootStyle.getPropertyValue('--desktop-right-column-left') !== `${left}px`) rootStyle.setProperty('--desktop-right-column-left', `${left}px`);
            if (rootStyle.getPropertyValue('--desktop-right-column-width') !== `${width}px`) rootStyle.setProperty('--desktop-right-column-width', `${width}px`);
            const nextDeckEl = deckEl?.isConnected ? deckEl : document.querySelector<HTMLElement>('.desktop-terminal-deck');
            if (nextDeckEl && nextDeckEl !== deckEl) {
                if (deckEl) observer.unobserve(deckEl);
                deckEl = nextDeckEl;
                observer.observe(deckEl);
            }
            const deckRect = deckEl?.getBoundingClientRect();
            const liveTop = deckRect && deckRect.height > 0
                ? Math.round(deckRect.top)
                : Math.max(8, window.innerHeight - deckBottom - (minimized ? 44 : 300));
            const deckTop = `${liveTop}px`;
            if (rootStyle.getPropertyValue('--desktop-terminal-deck-top') !== deckTop) rootStyle.setProperty('--desktop-terminal-deck-top', deckTop);
            if (minimized) {
                setPosition(previous => previous?.left === leftColLeft && previous?.width === leftColWidth && previous?.bottom === deckBottom && previous?.height === 44
                    ? previous : { left: leftColLeft, width: leftColWidth, bottom: deckBottom, height: 44 });
            } else {
                const maxHeight = `calc(100vh - ${deckBottom + 8}px)`;
                setPosition(previous => previous?.left === leftColLeft && previous?.width === leftColWidth && previous?.bottom === deckBottom && previous?.height === undefined && previous?.maxHeight === maxHeight
                    ? previous : { left: leftColLeft, width: leftColWidth, bottom: deckBottom, maxHeight });
            }
        };
        const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
        const observer = new ResizeObserver(schedule);
        update();
        observer.observe(log);
        if (map) observer.observe(map);
        if (mapStack) observer.observe(mapStack);
        if (footer) observer.observe(footer);
        if (toggles) observer.observe(toggles);
        if (deckEl) observer.observe(deckEl);
        if (log.parentElement) observer.observe(log.parentElement);
        const mutation = new MutationObserver(records => {
            // Transcript and picker updates leave anchors in place.
            const anchorsConnected = Boolean(footer?.isConnected && toggles?.isConnected);
            const deckConnected = Boolean(deckEl?.isConnected);
            if (anchorsConnected && deckConnected) return;
            if (anchorsConnected && !deckEl) {
                const mayHaveDeck = records.some(record => Array.from(record.addedNodes).some(node =>
                    node instanceof HTMLElement && (node.classList.contains('desktop-terminal-deck') || node.childElementCount > 0)
                ));
                if (!mayHaveDeck) return;
            }
            const nextFooter = document.querySelector<HTMLElement>('#retro-character-footer');
            const nextToggles = document.querySelector<HTMLElement>('.desktop-top-right-toggles');
            const nextDeck = document.querySelector<HTMLElement>('.desktop-terminal-deck');
            if (nextFooter === footer && nextToggles === toggles && nextDeck === deckEl) return;
            if (footer) observer.unobserve(footer);
            if (toggles) observer.unobserve(toggles);
            if (deckEl) observer.unobserve(deckEl);
            footer = nextFooter;
            toggles = nextToggles;
            deckEl = nextDeck;
            if (footer) observer.observe(footer);
            if (toggles) observer.observe(toggles);
            if (deckEl) observer.observe(deckEl);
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
