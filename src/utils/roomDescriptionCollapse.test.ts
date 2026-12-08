/**
 * @file roomDescriptionCollapse.test.ts
 * @description Unit tests ensuring room description collapsing hides only true description lines and never swallows NPCs or objects.
 */

import { describe, it, expect } from 'vitest';
import { buildCollapsibleRoomDisplay } from './roomDescriptionCollapse';
import type { Message } from '../types';

const makeMsg = (overrides: Partial<Message>): Message => ({
    id: 'm1',
    type: 'game',
    textRaw: '',
    textOnly: '',
    html: '',
    timestamp: 1,
    ...overrides
});

describe('buildCollapsibleRoomDisplay', () => {
    it('omits empty room-block rows before contents only when requested and no description exists', () => {
        const room = makeMsg({ id: 'room', type: 'room-name', isRoomName: true, isRoomBlock: true });
        const blank = makeMsg({ id: 'blank', isEmpty: true, isRoomBlock: true });
        const contents = makeMsg({ id: 'contents', isRoomBlock: true, isRoomContentsLine: true, textOnly: 'A chair is here.' });
        const messages = [room, blank, contents];
        expect(buildCollapsibleRoomDisplay(messages, false, true).visibleMessages.map(m => m.id)).toEqual(['room', 'contents']);
        expect(buildCollapsibleRoomDisplay(messages, false).visibleMessages.map(m => m.id)).toEqual(['room', 'blank', 'contents']);
        const described = { ...room, html: '<div class="room-desc-line">A description.</div>' };
        expect(buildCollapsibleRoomDisplay([described, blank, contents], false, true).visibleMessages.map(m => m.id)).toEqual(['room', 'blank', 'contents']);
    });
    it('never swallows NPC or object game lines inside a room block when descriptions are collapsed', () => {
        const messages: Message[] = [
            makeMsg({
                id: 'room-1',
                type: 'room-name',
                isRoomName: true,
                isRoomBlock: true,
                html: '<span>A Dutch Tavern</span><div class="room-desc-line">The singing, talking and jabbering fill this small cosy tavern.</div>'
            }),
            makeMsg({
                id: 'npc-1',
                type: 'game',
                isRoomBlock: true,
                textOnly: 'A barman watches you calmly, while skilfully mixing a drink.',
                html: 'A barman watches you calmly, while skilfully mixing a drink.'
            }),
            makeMsg({
                id: 'obj-1',
                type: 'game',
                isRoomBlock: true,
                textOnly: 'An iron chair is here.',
                html: 'An iron chair is here.',
                tokens: [
                    { type: 'entity', content: 'An iron chair', entityId: 'chair-1', metadata: { context: 'chair' } },
                    { type: 'text', content: ' is here.' }
                ]
            })
        ];

        const { visibleMessages, roomDescriptionPreviews } = buildCollapsibleRoomDisplay(messages, true);

        expect(roomDescriptionPreviews.get('room-1')).toBe('The singing, talking and jabbering fill this small cosy tavern.');
        expect(visibleMessages.map(m => m.id)).toEqual(['room-1', 'npc-1', 'obj-1']);
    });

    it('collapses unmerged room-description rows while keeping following NPC rows visible', () => {
        const messages: Message[] = [
            makeMsg({
                id: 'room-2',
                type: 'room-name',
                isRoomName: true,
                isRoomBlock: true,
                html: '<span>A Dutch Tavern</span>'
            }),
            makeMsg({
                id: 'desc-1',
                type: 'room-description',
                isRoomBlock: true,
                textOnly: 'The singing fills this tavern.'
            }),
            makeMsg({
                id: 'npc-2',
                type: 'game',
                isRoomBlock: true,
                textOnly: 'A barman watches you calmly.'
            })
        ];

        const collapsed = buildCollapsibleRoomDisplay(messages, true);
        expect(collapsed.roomDescriptionPreviews.get('room-2')).toBe('The singing fills this tavern.');
        expect(collapsed.visibleMessages.map(m => m.id)).toEqual(['room-2', 'npc-2']);

        const expanded = buildCollapsibleRoomDisplay(messages, false);
        expect(expanded.visibleMessages.map(m => m.id)).toEqual(['room-2', 'desc-1', 'npc-2']);
    });

    it('collapses an explicitly marked spectate description from a separate output batch', () => {
        const messages = [
            makeMsg({ id: 'road', isSnoop: true, isRoomName: true, type: 'room-name' }),
            makeMsg({ id: 'desc', isSnoop: true, type: 'room-description', textOnly: 'This very old road was built by dwarves.' }),
            makeMsg({ id: 'exits', isSnoop: true, type: 'room-exits', textOnly: 'Exits: north, east, south, west.' }),
            makeMsg({ id: 'arrival', isSnoop: true, type: 'movement', textOnly: 'Vorlon has arrived from the south.' }),
        ];
        const collapsed = buildCollapsibleRoomDisplay(messages, true);
        expect(collapsed.roomDescriptionPreviews.get('road')).toBe('This very old road was built by dwarves.');
        expect(collapsed.visibleMessages.map(message => message.id)).toEqual(['road', 'exits', 'arrival']);
        expect(buildCollapsibleRoomDisplay(messages, false).visibleMessages).toEqual(messages);
    });
});
