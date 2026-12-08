/** @file logRecency.test.ts — Color emphasis follows response boundaries in the live log. */
import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { getLogGrayscale, getLogResponses, getRecentLogColors } from './logRecency';

// --- Response boundaries ---
const line = (id: string, type: Message['type'], batchId: number): Message => ({
    id, type, batchId, html: id, textRaw: id, timestamp: 0,
});

describe('live log response emphasis', () => {
    it('keeps a full look response together across paint batches and hidden prompts', () => {
        const older = line('older output', 'game', 0);
        const olderPrompt = line('older prompt', 'prompt', 0);
        const previous = line('previous output', 'game', 1);
        const prompt = line('previous prompt', 'prompt', 1);
        const command = line('look', 'user', 2);
        const room = line('room title', 'room-name', 3);
        const exits = line('room exits', 'room-exits', 4);
        const latestPrompt = line('latest prompt', 'prompt', 4);
        const visible = [older, previous, command, room, exits, latestPrompt];

        expect(getLogResponses(visible, [older, olderPrompt, previous, prompt, command, room, exits, latestPrompt]))
            .toEqual([[older.id], [previous.id], [room.id, exits.id]]);
    });

    it('counts only nonempty responses within the same paint batch', () => {
        const first = line('first response', 'game', 1);
        const firstPrompt = line('first prompt', 'prompt', 1);
        const second = line('second response', 'game', 1);
        const secondPrompt = line('second prompt', 'prompt', 1);
        const emptyPrompt = line('redrawn prompt', 'prompt', 1);
        const third = line('third response', 'game', 1);

        expect(getLogResponses([first, second, third], [first, firstPrompt, second, secondPrompt, emptyPrompt, third]))
            .toEqual([[first.id], [second.id], [third.id]]);
    });

    it('uses paint batches when there are no response boundaries', () => {
        const messages = [line('title', 'room-name', 1), line('description', 'room-description', 1), line('next', 'game', 2)];
        expect(getLogResponses(messages, messages)).toEqual([['title', 'description'], ['next']]);
    });

    it('keeps the two newest responses in full color and fades earlier responses', () => {
        const oldest = line('oldest', 'game', 1);
        const title = line('title', 'room-name', 2);
        const exits = line('exits', 'room-exits', 3);
        const newest = line('newest', 'game', 4);
        const prompt = line('prompt', 'prompt', 4);
        const visible = [oldest, title, exits, newest, prompt];
        const source = [oldest, line('first prompt', 'prompt', 1), title, exits, line('second prompt', 'prompt', 3), newest, prompt];
        const colors = getRecentLogColors(visible, source);

        expect(visible.map(message => getLogGrayscale(message, colors))).toEqual([0.9, undefined, undefined, undefined, undefined]);
    });
});
