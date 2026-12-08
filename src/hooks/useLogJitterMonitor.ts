/**
 * @file useLogJitterMonitor.ts
 * @description Passively feeds scroll and layout-resize samples from MessageLog into logJitterDetector.
 */

// --- Logic Section ---
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { logJitterDetector } from '../utils/logJitterDetector';
import { useSettingsStore } from '../stores/useSettingsStore';

interface UseLogJitterMonitorOptions {
    scrollContainerRef: RefObject<HTMLDivElement | null>;
    latestPromptRef: RefObject<HTMLDivElement | null>;
    isLockedToBottomRef: RefObject<boolean>;
    isAutoScrollingRef: RefObject<boolean>;
    isReadingHistory: boolean;
    totalSize: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function useLogJitterMonitor({
    scrollContainerRef,
    latestPromptRef,
    isLockedToBottomRef,
    isAutoScrollingRef,
    isReadingHistory,
    totalSize,
}: UseLogJitterMonitorOptions): void {
    const isEnabled = useSyncExternalStore(
        listener => logJitterDetector.subscribe(listener),
        () => logJitterDetector.isEnabled(),
        () => false,
    );
    const stateRef = useRef({ isReadingHistory, totalSize });
    stateRef.current = { isReadingHistory, totalSize };

    const sampleNow = useRef<(event: string) => void>(() => {});
    sampleNow.current = (event: string) => {
        const container = scrollContainerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const promptEl = latestPromptRef.current;
        const footerEl = document.getElementById('retro-character-footer');
        const rows = container.querySelectorAll<HTMLElement>('[data-index]:not(.latest-log-prompt)');
        const anchor = rows.length > 0 ? rows[rows.length - 1] : null;
        const anchorRect = anchor ? anchor.getBoundingClientRect() : null;
        const anchorIndex = anchor ? Number.parseInt(anchor.getAttribute('data-index') ?? '-1', 10) : undefined;

        logJitterDetector.recordSample({
            t: Math.round(performance.now()),
            event,
            scrollTop: round2(container.scrollTop),
            scrollHeight: container.scrollHeight,
            clientHeight: container.clientHeight,
            rectTop: round2(rect.top),
            rectWidth: round2(rect.width),
            promptH: promptEl ? round2(promptEl.getBoundingClientRect().height) : 0,
            footerH: footerEl ? round2(footerEl.getBoundingClientRect().height) : 0,
            fontSize: document.documentElement.style.getPropertyValue('--dynamic-log-size') || '',
            locked: Boolean(isLockedToBottomRef.current),
            auto: Boolean(isAutoScrollingRef.current),
            readingHistory: stateRef.current.isReadingHistory,
            totalSize: round2(stateRef.current.totalSize),
            anchorIndex: anchorIndex !== undefined && anchorIndex >= 0 ? anchorIndex : undefined,
            anchorTop: anchorRect ? round2(anchorRect.top) : undefined,
            anchorHeight: anchorRect ? round2(anchorRect.height) : undefined,
        });
    };

    useEffect(() => {
        logJitterDetector.setEnvironmentProvider(() => {
            const s = useSettingsStore.getState();
            return {
                dpr: window.devicePixelRatio || 1,
                innerWidth: window.innerWidth,
                innerHeight: window.innerHeight,
                retro: s.isRetroMode,
                obsidian: s.isObsidianMode,
                immersion: s.isImmersionMode,
                classic: s.isClassicMode,
                keepOneLine: s.keepLogTextOnOneLine,
            };
        });
    }, []);

    const scheduleSample = useRef<(event: string) => void>(() => {});
    useEffect(() => {
        if (!isEnabled) return;
        const container = scrollContainerRef.current;
        if (!container) return;

        let frame: number | null = null;
        const events = new Set<string>();
        const schedule = (event: string) => {
            events.add(event);
            if (frame !== null) return;
            frame = requestAnimationFrame(() => {
                frame = null;
                const label = [...events].join('+');
                events.clear();
                sampleNow.current(label);
            });
        };
        scheduleSample.current = schedule;
        const onScroll = () => schedule('scroll');
        container.addEventListener('scroll', onScroll, { passive: true });

        const observer = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(entries => {
                for (const entry of entries) {
                    const target = entry.target;
                    if (target === container) schedule('resize:log');
                    else if (target === latestPromptRef.current) schedule('resize:prompt');
                    else if (target.id === 'retro-character-footer') schedule('resize:footer');
                    else schedule('resize:inner');
                }
            })
            : null;

        if (observer) {
            observer.observe(container);
            const inner = container.firstElementChild;
            if (inner instanceof HTMLElement) observer.observe(inner);
            if (latestPromptRef.current) observer.observe(latestPromptRef.current);
            const footerEl = document.getElementById('retro-character-footer');
            if (footerEl) observer.observe(footerEl);
        }

        return () => {
            container.removeEventListener('scroll', onScroll);
            observer?.disconnect();
            if (frame !== null) cancelAnimationFrame(frame);
            scheduleSample.current = () => {};
        };
    }, [isEnabled, scrollContainerRef, latestPromptRef]);

    const lastTotalSizeRef = useRef(totalSize);
    useEffect(() => {
        if (!isEnabled) {
            lastTotalSizeRef.current = totalSize;
            return;
        }
        if (lastTotalSizeRef.current !== totalSize) {
            lastTotalSizeRef.current = totalSize;
            scheduleSample.current('totalSize');
        }
    }, [isEnabled, totalSize]);
}
