/** @file useMobileTargetPopoverPosition.ts — Initially place mobile target actions beside the selected log text. */
import { useLayoutEffect, type RefObject } from 'react';
import type { PopoverState } from '../types';

// --- Positioning ---
type Rect = { left: number; top: number; width: number; height: number };

export const positionMobileTargetPopover = (source: Rect, bounds: Rect, width: number, height: number) => {
    const gap = 6;
    const right = bounds.left + bounds.width;
    const bottom = bounds.top + bounds.height;
    const left = Math.max(bounds.left, Math.min(source.left, right - width));
    const below = source.top + source.height + gap;
    const above = source.top - gap - height;
    const top = below + height <= bottom
        ? Math.max(bounds.top, below)
        : Math.max(bounds.top, Math.min(above, bottom - height));
    return { left, top };
};

const findSourceElement = (source: Rect): HTMLElement | null => {
    const candidates = document.querySelectorAll<HTMLElement>(
        '.message-log .menu-active, .message-log .inline-btn, .message-log .target-highlighter, .message-log [data-id], .command-tree-object'
    );
    for (const candidate of candidates) {
        const rect = candidate.getBoundingClientRect();
        if (Math.abs(rect.left - source.left) < 4 && Math.abs(rect.top - source.top) < 4
            && Math.abs(rect.width - source.width) < 4 && Math.abs(rect.height - source.height) < 4) return candidate;
    }
    return null;
};

// --- Initial placement and viewport bounds ---
export const useMobileTargetPopoverPosition = (
    ref: RefObject<HTMLElement | null>, enabled: boolean, request: PopoverState, desktop = false
) => {
    useLayoutEffect(() => {
        const panel = ref.current;
        if (!enabled || !panel) return;
        const initial = request.sourceRect || { left: request.x, top: request.y, width: 0, height: 0 };
        const source = request.sourceRect ? findSourceElement(request.sourceRect) : null;
        const log = source?.closest<HTMLElement>('.message-log');
        let frame = 0;
        let panelWidth = 0;
        const update = () => {
            frame = 0;
            const liveRect = source?.isConnected ? source.getBoundingClientRect() : null;
            const sourceRect = liveRect && (liveRect.width > 0 || liveRect.height > 0)
                ? { left: liveRect.left, top: liveRect.top, width: liveRect.width, height: liveRect.height }
                : initial;
            const logRect = log?.getBoundingClientRect();
            const bounds = logRect && logRect.width > 0 && logRect.height > 0
                ? { left: Math.max(8, logRect.left + 4), top: Math.max(8, logRect.top + 4),
                    width: Math.min(window.innerWidth - 8, logRect.right - 4) - Math.max(8, logRect.left + 4),
                    height: Math.min(window.innerHeight - 8, logRect.bottom - 4) - Math.max(8, logRect.top + 4) }
                : { left: 8, top: 8, width: window.innerWidth - 16, height: window.innerHeight - 16 };
            const belowSpace = bounds.top + bounds.height - (sourceRect.top + sourceRect.height + 6);
            const aboveSpace = sourceRect.top - bounds.top - 6;
            const maxHeight = desktop ? window.innerHeight - 16 : Math.min(360, bounds.height, Math.max(belowSpace, aboveSpace));
            panel.style.setProperty('--target-popover-max-height', `${Math.max(80, maxHeight)}px`);
            panel.style.setProperty('--target-popover-max-width', `${Math.max(80, bounds.width)}px`);
            panelWidth = panel.offsetWidth;
            const { left, top } = positionMobileTargetPopover(sourceRect, bounds, panelWidth, panel.offsetHeight);
            panel.style.setProperty('--target-popover-left', `${left}px`);
            panel.style.setProperty('--target-popover-top', `${top}px`);
            panel.style.visibility = 'visible';
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
            if (entries.some(entry => entry.target !== panel) || panel.offsetWidth !== panelWidth) schedule();
        });
        observer?.observe(panel);
        if (log) observer?.observe(log);
        const mutationObserver = log && typeof MutationObserver !== 'undefined'
            ? new MutationObserver(() => schedule())
            : null;
        if (log) mutationObserver?.observe(log, { childList: true, subtree: true });
        log?.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        window.addEventListener('scroll', schedule, { capture: true, passive: true });
        return () => {
            if (frame) cancelAnimationFrame(frame);
            observer?.disconnect();
            mutationObserver?.disconnect();
            log?.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            window.removeEventListener('scroll', schedule, true);
        };
    }, [ref, enabled, request.entityId, request.x, request.y, request.sourceRect?.left,
        request.sourceRect?.top, request.sourceRect?.width, request.sourceRect?.height, desktop]);
};
