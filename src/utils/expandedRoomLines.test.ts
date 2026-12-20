/** @file expandedRoomLines.test.ts — Preserve full room scan lines in the expanded map panel. */
import { expect, it } from 'vitest';
import type { Message } from '../types';
import { expandedRoomLines } from './expandedRoomLines';

// --- Current room observations ---
const line = (id: string, props: Partial<Message>): Message => ({ id, html: id, textRaw: id, timestamp: 1, type: 'game', ...props });
it('keeps every complete presence line, excludes exits and ignores an old room', () => {
    const messages = [line('Forest', { isRoomName: true }),
        line('A tall, slender hornbeam Ent walks around here, keeping watch over his trees.', { isRoomContentsLine: true }),
        line('A tall, slender hornbeam Ent walks around here, keeping watch over his trees.', { isRoomContentsLine: true }),
        line('North - a path', { isRoomContentsLine: true, roomSection: 'exits' }),
        line('>', { type: 'prompt' })];
    expect(expandedRoomLines(messages, 'Forest')).toHaveLength(2);
    expect(expandedRoomLines(messages, 'Another room')).toEqual([]);
});
