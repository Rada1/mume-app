/** @file roomExitDisplayOrder.test.ts — Room exits remain within their originating room block. */
import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { orderRoomExitsBeforeContents } from './roomExitDisplayOrder';
import { buildCollapsibleRoomDisplay } from './roomDescriptionCollapse';

// --- Logic Section ---
const row = (id: string, extra: Partial<Message> = {}): Message => ({ id, type: 'game', html: '', textRaw: id, timestamp: 1, ...extra });
const room = () => [
    row('heading', { isRoomName: true, isRoomBlock: true }),
    row('description', { type: 'room-description', isRoomBlock: true }),
    row('object', { isRoomBlock: true, isRoomContentsLine: true, isRoomContentsStart: true, roomSection: 'objects' }),
    row('mob', { isRoomBlock: true, isRoomContentsLine: true, roomSection: 'mobs' }),
    row('exit', { type: 'room-exits', isRoomBlock: true, isRoomContentsLine: true, roomSection: 'exits', isRoomBlockEnd: true }),
    row('prompt', { type: 'prompt' })
];

describe('room exit display order', () => {
    it('places exits after the description and preserves contents and block boundaries', () => {
        const source = room();
        const result = orderRoomExitsBeforeContents(source);
        expect(result.map(message => message.id)).toEqual(['heading', 'description', 'exit', 'object', 'mob', 'prompt']);
        expect(result[2].isRoomContentsStart).toBe(true);
        expect(result[3].isRoomContentsStart).toBe(false);
        expect(result[3].isRoomContentsAfterExits).toBe(true);
        expect(result[4].isRoomContentsAfterExits).toBe(false);
        expect(result[4].isRoomBlockEnd).toBe(true);
        expect(source[4].isRoomBlockEnd).toBe(true);
    });
    it('works when room descriptions are collapsed', () => {
        const display = buildCollapsibleRoomDisplay(room(), true);
        expect(orderRoomExitsBeforeContents(display.visibleMessages).map(message => message.id)).toEqual(['heading', 'exit', 'object', 'mob', 'prompt']);
        expect(display.roomsWithContents.has('heading')).toBe(true);
    });
    it('keeps the original order and separates exits from contents when the setting is off', () => {
        const source = room();
        const result = orderRoomExitsBeforeContents(source, false);
        expect(result.map(message => message.id)).toEqual(source.map(message => message.id));
        expect(result[4].isRoomExitAfterContents).toBe(true);
        expect(source[4].isRoomExitAfterContents).toBeUndefined();
    });
    it('does not add a gap when a room contains only exits', () => {
        const source = [room()[0], room()[1], room()[4], room()[5]];
        expect(orderRoomExitsBeforeContents(source, false)).toBe(source);
    });
    it('leaves unrelated exit reports and already ordered or incomplete blocks alone', () => {
        const original = [row('heading', { isRoomName: true }), row('exit', { type: 'room-exits' }), row('object')];
        expect(orderRoomExitsBeforeContents(original)).toBe(original);
        const partial = room().slice(0, 4);
        expect(orderRoomExitsBeforeContents(partial)).toBe(partial);
    });
    it('keeps separate rooms and multi-line exit sections together', () => {
        const first = room();
        first.splice(5, 0, row('exit-2', { isRoomBlock: true, isRoomContentsLine: true, roomSection: 'exits' }));
        const result = orderRoomExitsBeforeContents([...first, ...room().map(message => ({ ...message, id: `second-${message.id}` }))]);
        expect(result.map(message => message.id)).toEqual(['heading', 'description', 'exit', 'exit-2', 'object', 'mob', 'prompt', 'second-heading', 'second-description', 'second-exit', 'second-object', 'second-mob', 'second-prompt']);
    });
});
