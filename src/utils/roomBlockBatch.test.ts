/**
 * @file roomBlockBatch.test.ts
 * @description Unit tests verifying room block metadata stays consistent when room output spans multiple flush batches.
 */

import { describe, it, expect } from 'vitest';
import type { Message } from '../types';
import { annotateRoomBlockBatch, type RoomBlockSection } from './roomBlockBatch';
import { buildCollapsibleRoomDisplay } from './roomDescriptionCollapse';

const makeMsg = (overrides: Partial<Message>): Message => ({
    id: 'm1',
    type: 'game',
    textRaw: '',
    textOnly: '',
    html: '',
    timestamp: 1,
    ...overrides,
});

const classify = (m: Message): RoomBlockSection | null => {
    const text = (m.textOnly || m.textRaw || '').trim();
    if (/^obvious exits\b/i.test(text) || /^\(west\)/i.test(text)) return 'exits';
    if (/dealer/i.test(text)) return 'mobs';
    return null;
};

describe('annotateRoomBlockBatch', () => {
    it('hides expanded-chip arrival contents across batches while keeping later looks', () => {
        const room = makeMsg({ id: 'arrival', isRoomName: true, type: 'room-name', roomArrivalDirection: 'n', suppressArrivalRoomText: true });
        const first = [room];
        const state = annotateRoomBlockBatch(first, null, 'A quiet hall.', classify);
        const following = [makeMsg({ id: 'desc', type: 'room-description', textOnly: 'A quiet hall.' }),
            makeMsg({ id: 'entity', textOnly: 'A guard is here.' }),
            makeMsg({ id: 'exits', type: 'room-exits', textOnly: 'Obvious exits: north.' })];
        annotateRoomBlockBatch(following, state.nextActiveRoomBlock, 'A quiet hall.', classify);
        const look = makeMsg({ id: 'look', isRoomName: true, type: 'room-name' });
        const event = makeMsg({ id: 'combat', isCombat: true, textOnly: 'A guard attacks you!' });
        const result = buildCollapsibleRoomDisplay([...first, ...following, event, look], false);
        expect(result.visibleMessages.map(message => message.id)).toEqual(['combat', 'look']);
    });
    it('preserves room block, contents, and collapse metadata when room output splits across flush batches', () => {
        const batch1: Message[] = [
            makeMsg({ id: 'flee-1', textOnly: 'You flee head over heels.' }),
            makeMsg({
                id: 'room-1',
                type: 'room-name',
                isRoomName: true,
                isRoomBlock: true,
                isRoomBlockStart: true,
                terrain: 'indoors',
                html: '<span>The Tavern\'s Gambling Room</span><div class="room-desc-line">You look around the back room of the tavern.</div>',
            }),
        ];

        const firstPass = annotateRoomBlockBatch(batch1, null, 'You look around the back room of the tavern.', classify);
        expect(firstPass.nextActiveRoomBlock).not.toBeNull();
        expect(firstPass.closedByTerminator).toBe(false);

        const batch2: Message[] = [
            makeMsg({ id: 'blank-1', isEmpty: true }),
            makeMsg({ id: 'npc-1', textOnly: 'A huge and awesome dealer in black leather is here.' }),
            makeMsg({ id: 'exits-1', textOnly: 'Obvious exits (150:92):' }),
            makeMsg({ id: 'prompt-1', type: 'prompt', textOnly: '>' }),
        ];

        const secondPass = annotateRoomBlockBatch(batch2, firstPass.nextActiveRoomBlock, '', classify);
        expect(secondPass.nextActiveRoomBlock).toBeNull();
        expect(secondPass.closedByTerminator).toBe(true);

        expect(batch2[0].isRoomBlock).toBe(true);
        expect(batch2[0].isRoomContentsLine).toBe(false);
        expect(batch2[1].isRoomBlock).toBe(true);
        expect(batch2[1].isRoomContentsStart).toBe(true);
        expect(batch2[1].isRoomContentsLine).toBe(true);
        expect(batch2[1].roomSection).toBe('mobs');
        expect(batch2[2].isRoomBlock).toBe(true);
        expect(batch2[2].isRoomContentsLine).toBe(true);
        expect(batch2[2].roomSection).toBe('exits');
        expect(batch2[3].isRoomBlock).toBeUndefined();

        const combined = [...batch1, ...batch2];
        const collapsed = buildCollapsibleRoomDisplay(combined, true, true);
        expect(collapsed.visibleMessages.map(m => m.id)).toEqual(['flee-1', 'room-1', 'npc-1', 'exits-1', 'prompt-1']);
    });

    it('closes an active room block when a user command or combat line arrives in the next batch', () => {
        const batch1: Message[] = [
            makeMsg({ id: 'room-1', type: 'room-name', isRoomName: true, isRoomBlock: true, isRoomBlockStart: true }),
        ];
        const firstPass = annotateRoomBlockBatch(batch1, null, '', classify);
        expect(firstPass.nextActiveRoomBlock).not.toBeNull();

        const batch2: Message[] = [
            makeMsg({ id: 'cmd-1', type: 'user', textOnly: 'look' }),
            makeMsg({ id: 'other-1', textOnly: 'Something unrelated.' }),
        ];
        const secondPass = annotateRoomBlockBatch(batch2, firstPass.nextActiveRoomBlock, '', classify);
        expect(secondPass.nextActiveRoomBlock).toBeNull();
        expect(secondPass.closedByTerminator).toBe(true);
        expect(batch2[0].isRoomBlock).toBeUndefined();
        expect(batch2[1].isRoomBlock).toBeUndefined();
    });
});
