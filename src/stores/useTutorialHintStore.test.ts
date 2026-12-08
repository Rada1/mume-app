/** @file useTutorialHintStore.test.ts — Covers live tutorial guidance and target matching. */
import { afterEach, describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { getTutorialHintCommand, isTutorialCommandChoice, isTutorialTarget } from '../utils/tutorialHintCommands';
import { useTutorialHintStore } from './useTutorialHintStore';

// --- Tutorial Stream Fixtures ---

const line = (textRaw: string, fields: Partial<Message> = {}): Message => ({
    id: textRaw, textRaw, html: '', type: 'game', timestamp: 0, ...fields
});
const tutorial = () => useTutorialHintStore.getState();
afterEach(() => tutorial().clear());

describe('live tutorial guidance', () => {
    it.each([
        'look', 'open exit', 'look man', 'say yes', 'inventory', 'wield longsword', 'get lantern', 'hold lantern',
        'get backpack', 'wear backpack', 'equipment', 'follow gandalf', 'consider snake', 'exits', 'help exits',
        'open gate', 'flee', 'camp', 'rest', 'score', 'stand', 'ride horse', 'dismount', 'south'
    ])('recognizes the intro command %s', command => {
        expect(getTutorialHintCommand(`Type ${command} to continue.`)).toBe(command);
    });

    it('tracks fragmented hints across blank rows and keeps the first instruction', () => {
        tutorial().observe([line('# Hint:'), line('#   Type exits to view the obvious exits.')]);
        tutorial().observe([line(''), line('#   Type help exits to learn what the symbols mean.')]);
        expect(tutorial().command).toBe('exits');
        tutorial().commandSent('help exits');
        expect(tutorial().command).toBe('exits');
        tutorial().commandSent('ex');
        expect(tutorial().command).toBeNull();
    });

    it('uses the stated travel direction without guessing from a list', () => {
        const directions = '#   Type north, south, east, west, up, or down to move in a given direction.';
        tutorial().observe([line('# Hint:'), line(directions)]);
        expect(tutorial().command).toBeNull();
        tutorial().observe([line('# Hint:'), line('#   Gandalf wanted you to head east and follow the path.'), line(directions)]);
        expect(tutorial().command).toBe('east');
        tutorial().commandSent('e');
        expect(tutorial().command).toBeNull();
    });

    it('ignores player and snooped output, unsupported instructions, and chained commands', () => {
        tutorial().observe([
            line('# Hint:', { type: 'user' }), line('#   Type flee to escape.'),
            line('# Hint:', { isSnoop: true }), line('#   Type south to leave.', { isSnoop: true }),
            line('# Hint:'), line('#   Type look; flee to continue.'),
            line('# Hint: Type quit to log out.')
        ]);
        expect(tutorial().command).toBeNull();
    });

    it('expires a route on room arrival and matches the first appropriate numbered target', () => {
        tutorial().observe([line('# Hint: Type wield longsword to continue.')]);
        const hint = tutorial().command;
        expect(isTutorialCommandChoice('wield %n', hint)).toBe(true);
        expect(isTutorialCommandChoice('wear %n', hint)).toBe(false);
        expect(isTutorialTarget('wield %n', hint, '1.longsword', 'longsword')).toBe(true);
        expect(isTutorialTarget('wield %n', hint, '2.longsword', 'longsword')).toBe(false);
        expect(isTutorialTarget('wield %n', hint, 'dagger', 'dagger')).toBe(false);
        tutorial().observe([line('A new room', { isRoomArrival: true, isRoomName: true })]);
        expect(tutorial().command).toBeNull();
    });

    it('guides dismount through the existing mount target row', () => {
        tutorial().observe([line('# Hint: Type dismount to get off the horse.')]);
        expect(isTutorialTarget('dismount %n', tutorial().command, 'horse')).toBe(true);
        tutorial().commandSent('dismount horse');
        expect(tutorial().command).toBeNull();
    });
});
