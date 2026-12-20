// @vitest-environment jsdom
/** @file useAccountParser.characterNotice.test.tsx — Character entry failures remain visible and out of the roster. */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAccountParser } from './useAccountParser';
import { parseAccountCharacterRow } from './accountCharacterListParser';
import { parseCharacterLoginNotice } from '../../utils/accountCharacterLoginNotice';
import type { AccountState, AccountStage } from '../../types';
import { accountCaptureQueue } from '../../services/command/accountCaptureQueue';

// --- Server feedback ---
it('recognizes character wait and online restrictions without accepting them as roster rows', () => {
    const wait = 'You must wait 22 mins before logging in this character!';
    const online = 'You already have another character logged in.';
    expect(parseCharacterLoginNotice(wait)).toEqual({ kind: 'wait', message: wait });
    expect(parseCharacterLoginNotice(online)).toEqual({ kind: 'online', message: online });
    expect(parseAccountCharacterRow(wait)).toBeNull();
    expect(parseCharacterLoginNotice('Ellessar Ainu Rider 104 now Valinor free')).toBeUndefined();
});

it('captures the restriction and retains its original message in the account transcript', () => {
    const addMessage = vi.fn();
    const { result } = renderHook(() => {
        const [accountState, setAccountState] = React.useState<AccountState>({ stage: 'account-menu', characters: [], selectedCharacter: null });
        const parser = useAccountParser({ accountState, setAccountState, accountStageRef: { current: 'account-menu' as AccountStage },
            gameState: 'account', setGameState: vi.fn(), sendCommand: vi.fn(), executeCommandRef: { current: vi.fn() },
            addMessage, setIsPasswordMode: vi.fn(), captureStage: { current: 'none' } });
        return { accountState, parser };
    });
    const message = 'You must wait 22 mins before logging in this character!';
    act(() => { expect(result.current.parser.parseAccountLine(message)).toBe(true); });
    expect(result.current.accountState.characterLoginNotice).toEqual({ kind: 'wait', message });
    expect(result.current.accountState.characters).toEqual([]);
    expect(addMessage).toHaveBeenCalledWith('error', message, false, undefined, false, expect.any(Object));
});

it('delivers an account report after the prompt without relying on a React capture-state update', () => {
    const send = vi.fn();
    const { result } = renderHook(() => {
        const [accountState, setAccountState] = React.useState<AccountState>({ stage: 'account-menu',
            characters: [], selectedCharacter: { name: 'First', race: '', level: '', logon: '', area: '', rent: '' }, charSelectTab: 'info' });
        const parser = useAccountParser({ accountState, setAccountState, accountStageRef: { current: 'account-menu' as AccountStage },
            gameState: 'account', setGameState: vi.fn(), sendCommand: vi.fn(), executeCommandRef: { current: vi.fn() },
            setIsPasswordMode: vi.fn(), captureStage: { current: 'none' } });
        return { accountState, setAccountState, parser };
    });
    try {
        act(() => {
            accountCaptureQueue.request('info', 'First', result.current.setAccountState, send);
            result.current.parser.parseAccountLine('Character information');
            result.current.parser.parseAccountLine('Account>');
        });
        expect(result.current.accountState.charInfoLines).toEqual(['Character information']);
    } finally { accountCaptureQueue.reset(); }
});

it('does not swallow game entry while an account report is in flight', () => {
    const setGameState = vi.fn();
    const { result } = renderHook(() => {
        const [accountState, setAccountState] = React.useState<AccountState>({ stage: 'account-menu', characters: [],
            selectedCharacter: { name: 'First', race: '', level: '', logon: '', area: '', rent: '' }, charSelectTab: 'info' });
        const parser = useAccountParser({ accountState, setAccountState, accountStageRef: { current: 'account-menu' as AccountStage },
            gameState: 'account', setGameState, sendCommand: vi.fn(), executeCommandRef: { current: vi.fn() },
            setIsPasswordMode: vi.fn(), captureStage: { current: 'none' } });
        return { setAccountState, parser };
    });
    try {
        act(() => {
            accountCaptureQueue.request('info', 'First', result.current.setAccountState, vi.fn());
            result.current.parser.parseAccountLine('Welcome to the land of Middle-earth');
        });
        expect(setGameState).toHaveBeenCalledWith('playing');
    } finally { accountCaptureQueue.reset(); }
});
