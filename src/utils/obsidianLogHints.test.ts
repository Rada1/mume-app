/** @file obsidianLogHints.test.ts — Covers tutorial grouping and audible notice detection. */
import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { groupObsidianLogHints, isAudibleLogNotice, splitLogHintCommand } from './obsidianLogHints';

// --- Test Fixtures ---

const message = (id: string, textRaw: string, fields: Partial<Message> = {}): Message => ({
    id, textRaw, html: '', type: 'game', timestamp: 0, ...fields
});

describe('Obsidian log hints', () => {
    it('groups consecutive tutorial lines and keeps neighboring output intact', () => {
        const messages = [
            message('knock', 'You hear a knock from the other side of the door to the north.'),
            message('hint', '\x1b[33m# Hint:\x1b[0m'),
            message('instruction', '#   Type open exit to open the door for your visitor.'),
            message('continuation', '#   The door is to the north.'),
            message('prompt', '>', { type: 'prompt' }),
            message('comment', '# Ordinary game text'),
            message('another-hint', '# Hint: Type look to see where you are.')
        ];

        const result = groupObsidianLogHints(messages);
        expect(result.visibleMessages).toEqual([messages[0], messages[1], messages[4], messages[5], messages[6]]);
        expect([...result.hintsById]).toEqual([
            ['hint', ['Type open exit to open the door for your visitor.', 'The door is to the north.']],
            ['another-hint', ['Type look to see where you are.']]
        ]);
        expect(splitLogHintCommand(result.hintsById.get('hint')![0])?.[2]).toBe('open exit');
    });

    it('keeps adjacent hints distinct and does not join a different message source', () => {
        const header = message('first', '# Hint:');
        const snooped = message('snooped', '# Snooped output', { isSnoop: true });
        const next = message('second', '# Hint: Type look to see where you are.');
        const inlineChat = message('chat', '# Hint: a player message', { isComm: true });
        const result = groupObsidianLogHints([header, snooped, next, inlineChat]);

        expect(result.visibleMessages).toEqual([header, snooped, next, inlineChat]);
        expect([...result.hintsById.keys()]).toEqual(['first', 'second']);
    });

    it('groups an abbreviation after a blank line and preserves spacing after the hint', () => {
        const hint = message('hint', '# Hint:');
        const instruction = message('instruction', '#   Type say yes to agree to help Gandalf.');
        const blank = message('blank', '', { isEmpty: true });
        const abbreviation = message('abbreviation', "#   This command can also be abbreviated as: 'yes'");
        const trailingBlank = message('trailing-blank', '', { isEmpty: true });
        const next = message('next', 'Gandalf taps you on the shoulder.');

        const partial = groupObsidianLogHints([hint, instruction, blank]);
        expect(partial.visibleMessages).toEqual([hint, blank]);

        const result = groupObsidianLogHints([hint, instruction, blank, abbreviation, trailingBlank, next]);
        expect(result.visibleMessages).toEqual([hint, trailingBlank, next]);
        expect(result.hintsById.get(hint.id)).toEqual([
            'Type say yes to agree to help Gandalf.',
            "This command can also be abbreviated as: 'yes'"
        ]);
        expect(splitLogHintCommand("This command can also be abbreviated as: 'yes'")?.[2]).toBe('yes');
    });

    it('identifies audible server notices without treating player messages as notices', () => {
        const notice = 'You hear a knock from the other side of the door to the north.';
        expect(isAudibleLogNotice(message('game', notice))).toBe(true);
        expect(isAudibleLogNotice(message('user', notice, { type: 'user' }))).toBe(false);
        expect(isAudibleLogNotice(message('comm', notice, { isComm: true }))).toBe(false);
        expect(isAudibleLogNotice(message('ambient', 'You shiver in a cold sweat.'))).toBe(false);
    });
});
