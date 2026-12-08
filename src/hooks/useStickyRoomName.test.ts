// @vitest-environment jsdom
/** @file useStickyRoomName.test.ts — Visibility handoff between the real log and the sticky room header. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { useStickyRoomName, type StickyRoomCandidate } from './useStickyRoomName';
import type { Message } from '../types';

const makeRoom = (id: string): Message => ({ id, type: 'room-name', isRoomName: true,
    textRaw: 'A Forest Trail', html: 'A Forest Trail', timestamp: 1 });
const bounds = (top: number, bottom: number) => new DOMRect(0, top, 400, bottom - top);

describe('sticky room visibility', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(0), 16));
        vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('pins the title and description only as each original leaves, then hands off immediately to a new Look', () => {
        const layout = document.createElement('div');
        const scroll = document.createElement('div');
        layout.append(scroll);
        scroll.innerHTML = '<div data-index="3"><span class="room-title-badge">A Forest Trail</span><div class="room-description-merged">Trees line the path.</div></div>';
        let titleBottom = 130;
        let descBottom = 160;
        vi.spyOn(layout, 'getBoundingClientRect').mockReturnValue(bounds(100, 500));
        vi.spyOn(scroll.querySelector('.room-title-badge')!, 'getBoundingClientRect').mockImplementation(() => bounds(titleBottom - 18, titleBottom));
        vi.spyOn(scroll.querySelector('.room-description-merged')!, 'getBoundingClientRect').mockImplementation(() => bounds(descBottom - 30, descBottom));
        const scrollRef = { current: scroll };
        const layoutRef = { current: layout };
        const room = makeRoom('arrival');
        const candidate: StickyRoomCandidate = { message: room, index: 3, descriptionEndIndex: 3 };
        const { result, rerender, unmount } = renderHook(({ enabled, candidate, first }) =>
            useStickyRoomName(enabled, candidate, scrollRef, layoutRef, first, 12, 800),
        { initialProps: { enabled: true, candidate, first: 2 } });
        const flush = () => act(() => vi.runOnlyPendingTimers());
        flush();
        expect(result.current).toBeNull();

        titleBottom = 100;
        fireEvent.scroll(scroll);
        flush();
        expect(result.current).toEqual({ message: room, showDescription: false });

        const pinnedTitle = document.createElement('div');
        pinnedTitle.className = 'retro-sticky-room-name';
        pinnedTitle.innerHTML = '<span class="room-title-badge">A Forest Trail</span>';
        layout.prepend(pinnedTitle);
        vi.spyOn(pinnedTitle.firstElementChild!, 'getBoundingClientRect').mockReturnValue(bounds(100, 118));
        descBottom = 117;
        fireEvent.scroll(scroll);
        flush();
        expect(result.current).toEqual({ message: room, showDescription: true });

        const look = makeRoom('look-again');
        rerender({ enabled: true, candidate: { message: look, index: 10, descriptionEndIndex: 11 }, first: 2 });
        expect(result.current).toBeNull();
        flush();
        expect(result.current).toBeNull();

        rerender({ enabled: true, candidate: { message: look, index: 10, descriptionEndIndex: 11 }, first: 12 });
        flush();
        expect(result.current).toEqual({ message: look, showDescription: true });
        rerender({ enabled: false, candidate: { message: look, index: 10, descriptionEndIndex: 11 }, first: 12 });
        expect(result.current).toBeNull();
        unmount();
    });
});
