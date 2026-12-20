/** @file useMumeTwoLiveLog.test.ts - MUME 2.0 encounter routing. */
import { expect, it, vi } from 'vitest';
import type { Message } from '../types';
import { useMumeTwoLiveLog, roomFighters } from './useMumeTwoLiveLog';

// --- Logic Section: Controlled message stream ---
const messages: Message[] = [];
vi.mock('react', async original => ({ ...await original<typeof import('react')>(), useMemo: (read: () => unknown) => read() }));
vi.mock('../stores/useMessageStore', () => ({ useMessageStore: () => messages }));

it('keeps local conversation and encounter events ordered between exchanges', () => {
    const line = (textRaw: string, extra: Partial<Message>) => messages.push({
        id: textRaw, timestamp: messages.length, type: 'game', textRaw, html: '', ...extra,
    });
    line('Old room', {});
    line('Clearing', { isRoomArrival: true, isRoomName: true });
    line('A wolf attacks you!', { isCombat: true });
    line('Run!', { isComm: true, replyCommand: 'say' });
    line('A wolf bites you.', { isDamageImpact: true });
    line('Hello', { isComm: true, replyCommand: 'tell' });
    line('Sam nods.', { isSocial: true });
    line('You dodge a wolf’s attack.', { isAvoidDamageImpact: true });
    line('A wolf is dead!', { isCombat: true });
    const result = useMumeTwoLiveLog();
    expect(result.events).toEqual([messages[0], ...messages.slice(2)]);
});

it('matches opponents by room identity and shows their health', () => {
    const fighters = roomFighters(['Wolf', 'Sam'].map((label, i) => ({
        id: 'roomchars:' + (i + 1), label, context: '', category: '', scope: 'room', group: 'npcs', keyword: label,
    })), [{ id: 1, fighting: 2, hp: 8, maxhp: 10 }], 'Me');
    expect(fighters.get('roomchars:1')).toBe('Fighting Sam · 80%');
});

// --- Logic Section: Room observations stay in the room view ---
it('hides look descriptions while keeping arrivals and other events', () => {
    messages.length = 0;
    const line = (textRaw: string, extra: Partial<Message> = {}) => messages.push({
        id: textRaw, timestamp: messages.length, type: 'game', textRaw, html: '', ...extra,
    });
    line('Clearing', { isRoomName: true, isRoomArrival: true });
    line('A corpse is lying here.', { isRoomBlock: true, isRoomContentsLine: true });
    line('A wolf is here, watching you.', { isRoomBlock: true, isRoomContentsLine: true });
    line('A wolf has arrived.', { type: 'movement' });
    line('A wolf attacks you!', { isCombat: true });
    expect(useMumeTwoLiveLog().events.map(message => message.textRaw)).toEqual([
        'A wolf has arrived.', 'A wolf attacks you!',
    ]);
});

// --- Logic Section: The event log remains available across room changes ---
it('retains events across arrivals while excluding room descriptions', () => {
    messages.length = 0;
    const line = (textRaw: string, extra: Partial<Message> = {}) => messages.push({
        id: textRaw, timestamp: messages.length, type: 'game', textRaw, html: '', ...extra,
    });
    line('north', { type: 'user' });
    line('A wolf arrives.', { type: 'movement' });
    line('Hall', { isRoomName: true, isRoomArrival: true });
    line('A chair is here.', { isRoomBlock: true, isRoomContentsLine: true });
    line('An orc says hello.', { isComm: true, replyCommand: 'say' });
    expect(useMumeTwoLiveLog().events.map(message => message.id)).toEqual([
        'north', 'A wolf arrives.', 'An orc says hello.',
    ]);
});

// --- Logic Section: All communication channels remain in the log ---
it('keeps narrates, tells, and communication continuations even with room metadata', () => {
    messages.length = 0;
    const line = (id: string, extra: Partial<Message>) => messages.push({
        id, timestamp: messages.length, type: 'game', textRaw: id, html: '', ...extra,
    });
    line('narrate', { isComm: true, isNarrate: true, isRoomBlock: true });
    line('tell', { type: 'comm', replyCommand: 'tell' });
    line('continuation', { type: 'comm-continue', isRoomContentsLine: true });
    line('social', { isSocial: true });
    expect(useMumeTwoLiveLog().events.map(message => message.id)).toEqual(
        ['narrate', 'tell', 'continuation', 'social']);
});
