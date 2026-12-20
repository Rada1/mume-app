/**
 * @file useDesktopHoverPanels.ts
 * @description Manages hover-to-open and pointer-leave-to-close behavior for desktop
 * Equipment, Inventory, Who, and Practice panels, including a closing animation flag.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePinnedGearReportStore } from '../stores/usePinnedGearReportStore';
import { useCommandPanelStore } from '../stores/useCommandPanelStore';

export type DesktopHoverPanel = 'equipment' | 'inventory' | 'players' | 'practice';

interface UseDesktopHoverPanelsOptions {
    isDesktopPlaying: boolean;
    isSpectateMode: boolean;
    openPanel: (panel: DesktopHoverPanel) => void;
    closeHoverPanels: () => void;
}

const HOVER_REGION_SELECTOR = [
    '.desktop-top-right-toggles',
    '.pinned-gear-report',
    '#mobile-people-log-view-slot',
    '.mobile-people-popover',
    '.mobile-practice-report',
    '.command-practice-targets',
    '.standard-menu-popover',
    '.desktop-target-workspace',
].join(', ');

const CLOSE_GRACE_MS = 140;
const CLOSE_ANIMATION_MS = 160;

// --- Logic Section: Pointer Region & Timer Helpers ---

const isTargetInsideHoverRegion = (target: EventTarget | null): boolean =>
    target instanceof Element && Boolean(target.closest(HOVER_REGION_SELECTOR));

const setClosingAttribute = (closing: boolean): void => {
    if (closing) {
        document.documentElement.dataset.hoverPanelClosing = 'true';
    } else {
        delete document.documentElement.dataset.hoverPanelClosing;
    }
};

// --- Logic Section: Hook ---

export function useDesktopHoverPanels({
    isDesktopPlaying,
    isSpectateMode,
    openPanel,
    closeHoverPanels,
}: UseDesktopHoverPanelsOptions) {
    const activeReport = usePinnedGearReportStore(state => state.report);
    const peopleOpen = usePinnedGearReportStore(state => state.peopleOpen);
    const activePeople = useCommandPanelStore(state => state.utilityToggleRequest?.panel);
    const practiceOpenRequest = useCommandPanelStore(state => state.practiceOpenRequest);
    const practiceCloseRequest = useCommandPanelStore(state => state.practiceCloseRequest);
    const [practiceOpen, setPracticeOpen] = useState(false);

    const graceTimerRef = useRef<number | null>(null);
    const closeTimerRef = useRef<number | null>(null);

    const clearTimers = useCallback(() => {
        if (graceTimerRef.current !== null) {
            window.clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
        }
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
        setClosingAttribute(false);
    }, []);

    useEffect(() => {
        if (practiceOpenRequest > 0) setPracticeOpen(true);
    }, [practiceOpenRequest]);

    useEffect(() => {
        if (practiceCloseRequest > 0) setPracticeOpen(false);
    }, [practiceCloseRequest]);

    useEffect(() => {
        if (activeReport || peopleOpen) setPracticeOpen(false);
    }, [activeReport, peopleOpen]);

    const hasOpenHoverPanel = isDesktopPlaying && !isSpectateMode && (
        activeReport === 'equipment'
        || activeReport === 'inventory'
        || (peopleOpen && activePeople === 'players')
        || practiceOpen
    );

    const scheduleClose = useCallback(() => {
        if (graceTimerRef.current !== null || closeTimerRef.current !== null) return;
        graceTimerRef.current = window.setTimeout(() => {
            graceTimerRef.current = null;
            setClosingAttribute(true);
            closeTimerRef.current = window.setTimeout(() => {
                closeTimerRef.current = null;
                setClosingAttribute(false);
                setPracticeOpen(false);
                closeHoverPanels();
            }, CLOSE_ANIMATION_MS);
        }, CLOSE_GRACE_MS);
    }, [closeHoverPanels]);

    useEffect(() => {
        if (!hasOpenHoverPanel) {
            clearTimers();
            return;
        }
        const handlePointerMove = (event: PointerEvent) => {
            if (isTargetInsideHoverRegion(event.target)) {
                clearTimers();
            } else {
                scheduleClose();
            }
        };
        const handlePointerLeave = () => {
            scheduleClose();
        };
        document.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', handlePointerLeave);
        return () => {
            document.removeEventListener('pointermove', handlePointerMove);
            document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
            clearTimers();
        };
    }, [hasOpenHoverPanel, clearTimers, scheduleClose]);

    const hoverProps = useCallback((panel: DesktopHoverPanel) => {
        if (!isDesktopPlaying || isSpectateMode) return {};
        return {
            onPointerEnter: () => {
                clearTimers();
                setPracticeOpen(panel === 'practice');
                openPanel(panel);
            },
        };
    }, [isDesktopPlaying, isSpectateMode, clearTimers, openPanel]);

    return { hoverProps };
}
