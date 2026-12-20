/** @file accountCaptureQueue.test.ts — Serialize account reports and keep results with their request. */
import { afterEach, expect, it, vi } from 'vitest';
import { accountCaptureQueue } from './accountCaptureQueue';
import type { AccountState, CharacterEntry } from '../../types';

// --- Account request sequencing ---
const character = (name: string): CharacterEntry => ({ name, race: '', level: '', logon: '', area: '', rent: '' });
afterEach(() => { accountCaptureQueue.reset(); vi.useRealTimers(); });

it('waits for the account prompt and ignores stale results after switching characters', () => {
    let state: AccountState = { stage: 'account-menu', characters: [], selectedCharacter: character('First'), charSelectTab: 'info' };
    const setState: React.Dispatch<React.SetStateAction<AccountState>> = update => { state = typeof update === 'function' ? update(state) : update; };
    const send = vi.fn();
    accountCaptureQueue.request('info', 'First', setState, send);
    state = { ...state, selectedCharacter: character('Second'), charSelectTab: 'practice' };
    accountCaptureQueue.request('practice', 'Second', setState, send);
    expect(send.mock.calls).toEqual([['info First', true]]);
    expect(accountCaptureQueue.consume('First character information', vi.fn())).toBe(true);
    expect(accountCaptureQueue.consume('Account>', vi.fn())).toBe(false);
    expect(state.charInfoLines).toBeUndefined();
    expect(send.mock.calls).toEqual([['info First', true], ['practice Second', true]]);
    accountCaptureQueue.consume('Second character skills', vi.fn());
    accountCaptureQueue.consume('Account>', vi.fn());
    expect(state.charPracticeLines).toEqual(['Second character skills']);
});

it('advances pagers and reports a delayed response for the latest request', async () => {
    vi.useFakeTimers();
    let state: AccountState = { stage: 'account-menu', characters: [], selectedCharacter: character('First'), charSelectTab: 'info' };
    const setState: React.Dispatch<React.SetStateAction<AccountState>> = update => { state = typeof update === 'function' ? update(state) : update; };
    const send = vi.fn();
    const sendRaw = vi.fn();
    accountCaptureQueue.request('info', 'First', setState, send);
    accountCaptureQueue.consume('Return: continue', sendRaw);
    await Promise.resolve();
    expect(sendRaw).toHaveBeenCalledWith('');
    state = { ...state, selectedCharacter: character('Second'), charSelectTab: 'info' };
    accountCaptureQueue.request('info', 'Second', setState, send);
    vi.advanceTimersByTime(20000);
    expect(state.charInfoLines?.[0]).toContain('Still waiting');
});
