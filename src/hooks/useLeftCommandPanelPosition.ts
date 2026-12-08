/** @file useLeftCommandPanelPosition.ts — Anchors the desktop command panel to the left of the command bar (over the map), matching CommandSuggestionPopup. */
import { useLayoutEffect, useState, type CSSProperties } from 'react';

const VIEWPORT_PADDING = 8;
const DESIRED_WIDTH = 320;
const MAX_HEIGHT = 360;

// --- Geometry Section ---
export const useLeftCommandPanelPosition = (active: boolean): CSSProperties | null => {
    const [style, setStyle] = useState<CSSProperties | null>(null);

    useLayoutEffect(() => {
        if (!active) {
            setStyle(null);
            return;
        }

        const updatePosition = () => {
            // Target the input column itself (never the full-width .message-log-docked-input wrapper).
            const inputHost = document.querySelector<HTMLElement>('.command-dock-input-main')
                || document.querySelector<HTMLElement>('#mud-input')?.closest<HTMLElement>('form, .command-input-wrap')
                || document.querySelector<HTMLElement>('#mud-input');
            const rect = inputHost?.getBoundingClientRect();
            if (!rect || rect.width === 0) return;

            const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
            const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
            const desiredWidth = Math.min(viewportWidth - VIEWPORT_PADDING * 2, DESIRED_WIDTH);

            const mapRect = document.querySelector<HTMLElement>('.map-drawer-desktop.open')?.getBoundingClientRect();
            if (mapRect) {
                const mapLeft = Math.max(VIEWPORT_PADDING, mapRect.left + VIEWPORT_PADDING);
                const mapRight = Math.min(mapRect.right - VIEWPORT_PADDING, rect.left - VIEWPORT_PADDING);
                const availableWidth = mapRight - mapLeft;
                if (availableWidth >= 140) {
                    const width = Math.min(desiredWidth, availableWidth);
                    const popupBottom = Math.max(VIEWPORT_PADDING + 120, rect.top - 4);
                    const spaceAbove = popupBottom - VIEWPORT_PADDING;
                    setStyle({
                        position: 'fixed',
                        left: Math.round(mapRight - width),
                        top: Math.round(popupBottom),
                        width: Math.round(width),
                        maxHeight: Math.max(120, Math.min(MAX_HEIGHT, Math.round(spaceAbove))),
                        transform: 'translateY(-100%)',
                    });
                    return;
                }
            }

            const left = Math.max(VIEWPORT_PADDING, Math.min(rect.left, viewportWidth - desiredWidth - VIEWPORT_PADDING));
            const popupBottom = Math.max(VIEWPORT_PADDING + 120, rect.top - 6);
            const spaceAbove = Math.min(popupBottom - VIEWPORT_PADDING, viewportHeight - VIEWPORT_PADDING * 2);
            setStyle({
                position: 'fixed',
                left: Math.round(left),
                top: Math.round(popupBottom),
                width: Math.round(desiredWidth),
                maxHeight: Math.max(120, Math.min(MAX_HEIGHT, Math.round(spaceAbove))),
                transform: 'translateY(-100%)',
            });
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.visualViewport?.addEventListener('resize', updatePosition);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.visualViewport?.removeEventListener('resize', updatePosition);
        };
    }, [active]);

    return style;
};
