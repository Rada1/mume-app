/** @file useRecentRoomDeathPrediction.test.ts — Verifies room death detection for conditional Loot suggestions. */
import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { hasRecentDeathInCurrentRoom } from './useRecentRoomDeathPrediction';

const line = (text: string, overrides: Partial<Message> = {}): Message => ({
    id: Math.random().toString(36).slice(2),
    type: 'game',
    textRaw: text,
    textOnly: text,
    html: text,
    timestamp: Date.now(),
    ...overrides,
});

describe('hasRecentDeathInCurrentRoom', () => {
    it('detects creature death text and isRipMessage flags', () => {
        expect(hasRecentDeathInCurrentRoom([line('A Morgul orc is dead! R.I.P.')])).toBe(true);
        expect(hasRecentDeathInCurrentRoom([line('Something falls.', { isRipMessage: true })])).toBe(true);
    });

    it('ignores self deaths and clears after room arrival', () => {
        expect(hasRecentDeathInCurrentRoom([line('You are dead! R.I.P.')])).toBe(false);
        expect(hasRecentDeathInCurrentRoom([
            line('A Morgul orc is dead! R.I.P.'),
            line('East Road', { isRoomName: true, isRoomArrival: true }),
        ])).toBe(false);
        expect(hasRecentDeathInCurrentRoom([
            line('A Morgul orc is dead! R.I.P.'),
            line('You move east.'),
        ])).toBe(false);
    });
});
