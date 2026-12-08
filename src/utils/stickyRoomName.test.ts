/** @file stickyRoomName.test.ts — Latest local room ownership and virtualized title/description detection. */
import { expect, it } from 'vitest';
import type { Message } from '../types';
import { getLatestRoomHeadingIndex, getRoomDescriptionEndIndex, retainLatestRoomHeading, isRoomHeadingAboveViewport } from './stickyRoomName';

const message = (id: string, type: Message['type'], extra: Partial<Message> = {}): Message =>
    ({ id, type, textRaw: id, html: id, timestamp: 1, ...extra });

it('ignores snooped headings, retains the last room through eviction, and replaces it on Look', () => {
    const arrival = message('arrival', 'room-name', { isRoomName: true });
    const combat = message('combat', 'game');
    const snoop = message('snoop', 'room-name', { isRoomName: true, isSnoop: true });
    const look = message('look', 'room-name', { isRoomName: true });
    expect(getLatestRoomHeadingIndex([arrival, combat, snoop])).toBe(0);
    expect(retainLatestRoomHeading([], [arrival, combat], null)).toBe(arrival);
    expect(retainLatestRoomHeading([arrival, combat], [combat, snoop], arrival)).toBe(arrival);
    expect(retainLatestRoomHeading([combat, snoop], [snoop, look], arrival)).toBe(look);
    expect(retainLatestRoomHeading([snoop, look], [], look)).toBeNull();
});

it('identifies separate room description rows and keeps a partially visible title unpinned', () => {
    const names = [message('room', 'room-name'), message('desc', 'room-description'),
        message('blank', 'game', { isEmpty: true }), message('desc2', 'room-description'),
        message('orc', 'game', { isRoomContentsLine: true }), message('other', 'room-description')];
    expect(getRoomDescriptionEndIndex(names, 0)).toBe(3);
    expect(getRoomDescriptionEndIndex([names[0]], 0)).toBe(0);
    expect(isRoomHeadingAboveViewport(0, 0, 101, 100)).toBe(false);
    expect(isRoomHeadingAboveViewport(0, 0, 100, 100)).toBe(true);
    expect(isRoomHeadingAboveViewport(0, 3, undefined, 100)).toBe(true);
    expect(isRoomHeadingAboveViewport(9, 3, undefined, 100)).toBe(false);
});
