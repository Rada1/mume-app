/** @file useRosterActivity.expiry.test.ts - Room events expire without affecting the transcript. */
import { expect, it } from 'vitest';
import type { Message } from '../types';
import { projectRoomEvents } from './useRosterActivity';

// --- Logic Section: Event lifetime ---
it('keeps recent events in order and removes them after one second', () => {
    const events: Message[] = [
        { id: 'old', type: 'game', timestamp: 1000, textRaw: 'A wolf arrives.', html: '' },
        { id: 'new', type: 'game', timestamp: 1500, textRaw: 'A wolf attacks.', html: '' },
    ];
    expect(projectRoomEvents(events, 1999).map(message => message.id)).toEqual(['old', 'new']);
    expect(projectRoomEvents(events, 2000).map(message => message.id)).toEqual(['new']);
    expect(projectRoomEvents(events, 2500)).toEqual([]);
});
