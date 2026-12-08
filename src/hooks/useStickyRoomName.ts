/** @file useStickyRoomName.ts — A room title handoff based on the actual virtualized title's visibility. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Message } from '../types';
import { isRoomHeadingAboveViewport } from '../utils/stickyRoomName';

export interface StickyRoomCandidate { message: Message; index: number; descriptionEndIndex: number }
export interface StickyRoomDisplay { message: Message; showDescription: boolean }

export function useStickyRoomName(
    enabled: boolean,
    candidate: StickyRoomCandidate | null,
    scrollRef: RefObject<HTMLDivElement | null>,
    layoutRef: RefObject<HTMLDivElement | null>,
    firstRenderedIndex: number | undefined,
    lastRenderedIndex: number | undefined,
    totalSize: number
): StickyRoomDisplay | null {
    const [pinned, setPinned] = useState<{ id: string; showDescription: boolean } | null>(null);
    const latest = useRef({ enabled, candidate, firstRenderedIndex, pinned });
    latest.current = { enabled, candidate, firstRenderedIndex, pinned };
    const frame = useRef<number | null>(null);

    const measure = useCallback(() => {
        frame.current = null;
        const current = latest.current;
        const container = scrollRef.current;
        const layout = layoutRef.current;
        if (!current.enabled || !current.candidate || !container || !layout) {
            setPinned(null);
            return;
        }
        const { message, index, descriptionEndIndex } = current.candidate;
        const row = index >= 0 ? container.querySelector<HTMLElement>(`[data-index="${index}"]`) : null;
        const title = row?.querySelector<HTMLElement>('.room-title-badge') || row;
        // A pinned header reserves space. If live-follow is about to adjust to
        // the resized viewport, measure against its eventual bottom position.
        const alreadyPinned = current.pinned?.id === message.id;
        const pendingFollow = alreadyPinned ? Math.max(0, container.scrollHeight - container.clientHeight - container.scrollTop) : 0;
        const titleBottom = title ? title.getBoundingClientRect().bottom - pendingFollow : undefined;
        const viewportTop = layout.getBoundingClientRect().top;
        const above = isRoomHeadingAboveViewport(index, current.firstRenderedIndex, titleBottom, viewportTop);
        if (!above) {
            setPinned(null);
            return;
        }

        // A description can remain in view after its title leaves. Move only
        // the available, offscreen description into the sticky header.
        const descriptionRow = descriptionEndIndex === index ? row
            : descriptionEndIndex >= 0 ? container.querySelector<HTMLElement>(`[data-index="${descriptionEndIndex}"]`) : null;
        const description = descriptionEndIndex === index
            ? descriptionRow?.querySelector<HTMLElement>('.room-description-merged, .room-description-preview') || descriptionRow
            : descriptionRow;
        const descriptionBottom = description ? description.getBoundingClientRect().bottom - pendingFollow : undefined;
        const pinnedTitle = layout.querySelector<HTMLElement>('.retro-sticky-room-name .room-title-badge');
        const descriptionTop = pinnedTitle?.getBoundingClientRect().bottom ?? viewportTop;
        const showDescription = isRoomHeadingAboveViewport(descriptionEndIndex, current.firstRenderedIndex, descriptionBottom, descriptionTop);
        setPinned(previous => previous?.id === message.id && previous.showDescription === showDescription
            ? previous : { id: message.id, showDescription });
    }, [layoutRef, scrollRef]);

    const schedule = useCallback(() => {
        if (frame.current === null) frame.current = requestAnimationFrame(measure);
    }, [measure]);

    useLayoutEffect(() => {
        if (enabled) schedule();
    }, [enabled, candidate?.message.id, candidate?.index, candidate?.descriptionEndIndex, firstRenderedIndex, lastRenderedIndex, totalSize, schedule]);

    useLayoutEffect(() => { if (!enabled) setPinned(null); }, [enabled]);

    useEffect(() => {
        if (!enabled) return;
        const container = scrollRef.current;
        if (!container) return;
        container.addEventListener('scroll', schedule, { passive: true });
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        observer?.observe(container);
        schedule();
        return () => {
            container.removeEventListener('scroll', schedule);
            observer?.disconnect();
            if (frame.current !== null) cancelAnimationFrame(frame.current);
            frame.current = null;
        };
    }, [enabled, schedule, scrollRef]);

    // A new Look/room ID suppresses the old heading synchronously, before measurement.
    return enabled && candidate && pinned?.id === candidate.message.id
        ? { message: candidate.message, showDescription: pinned.showDescription } : null;
}
