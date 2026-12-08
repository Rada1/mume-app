/** @file stickyRoomName.ts — Tracks the latest actual room heading independently of log eviction. */
import type { Message } from '../types';

const isLocalRoomHeading = (message: Message) =>
    !message.isSnoop && (message.isRoomName || message.type === 'room-name');

export function getLatestRoomHeadingIndex(messages: readonly Message[]): number {
    for (let index = messages.length - 1; index >= 0; index--) {
        if (isLocalRoomHeading(messages[index])) return index;
    }
    return -1;
}

/** Last visible description row, or the title row for merged/collapsed descriptions. */
export function getRoomDescriptionEndIndex(messages: readonly Message[], titleIndex: number): number {
    if (titleIndex < 0) return -1;
    let last = titleIndex;
    for (let index = titleIndex + 1; index < messages.length; index++) {
        const message = messages[index];
        if (message.isRoomName || message.isRoomContentsLine) break;
        if (message.type === 'room-description') last = index;
        else if (!message.isEmpty && !message.isSpacer) break;
    }
    return last;
}

export function retainLatestRoomHeading(
    previous: readonly Message[], next: readonly Message[], latest: Message | null
): Message | null {
    if (!next.length) return null;
    if (previous === next) return latest;
    const previousTail = previous[previous.length - 1]?.id;
    for (let index = next.length - 1; index >= 0; index--) {
        const message = next[index];
        if (isLocalRoomHeading(message)) return message;
        // Ordinary appends only need to inspect the new tail, even when old rows are evicted.
        if (message.id === previousTail) return latest;
    }
    return latest;
}

export function isRoomHeadingAboveViewport(
    index: number, firstRenderedIndex: number | undefined, titleBottom: number | undefined, viewportTop: number
): boolean {
    if (index < 0) return true; // A retained heading has already been evicted from the scrollback.
    if (titleBottom !== undefined) return titleBottom <= viewportTop;
    return firstRenderedIndex !== undefined && index < firstRenderedIndex;
}
