// @vitest-environment jsdom
/**
 * @file MobileAccountExperience.test.tsx
 * @description Covers the mobile account panels' login, character, and creation actions.
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AccountState, CharacterEntry } from '../../types';
import { useInputStore } from '../../stores/useInputStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MobileAccountExperience } from './MobileAccountExperience';
import { accountCaptureQueue } from '../../services/command/accountCaptureQueue';

const { mockUseGame, mockExecuteCommand } = vi.hoisted(() => ({
    mockUseGame: vi.fn(),
    mockExecuteCommand: vi.fn()
}));

vi.mock('../../context/GameContext', () => ({ useGame: () => mockUseGame() }));

const makeAccountState = (overrides: Partial<AccountState> = {}): AccountState => ({
    stage: 'account-menu',
    characters: [],
    selectedCharacter: null,
    ...overrides
});

const renderAccount = (accountState: AccountState, isPasswordMode = false) => {
    mockUseGame.mockReturnValue({
        status: 'connected',
        gameState: 'account',
        accountState,
        setAccountState: vi.fn(),
        isPasswordMode,
        executeCommand: mockExecuteCommand,
        triggerHaptic: vi.fn()
    });
    return render(<MobileAccountExperience />);
};

describe('MobileAccountExperience', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useInputStore.getState().setInput('');
        useSettingsStore.setState({ rememberLogin: true, loginName: '', loginPassword: '' });
    });

    afterEach(() => { cleanup(); accountCaptureQueue.reset(); });

    it('shows character login restrictions above the account controls', () => {
        renderAccount(makeAccountState({ characterLoginNotice: {
            kind: 'wait', message: 'You must wait 22 mins before logging in this character!',
        } }));
        expect(screen.getByRole('alert').textContent).toContain('Character login delayed');
        expect(screen.getByRole('alert').textContent).toContain('wait 22 mins');
        expect(screen.getByRole('button', { name: 'Dismiss character login notice' })).toBeTruthy();
    });

    it('fills the saved username and exposes account creation at the name prompt', () => {
        useSettingsStore.setState({ loginName: 'Ellessar' });
        renderAccount(makeAccountState({ stage: 'login', currentPrompt: 'By what name do you wish to be known?' }));

        expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Ellessar');
        expect(screen.getByRole('button', { name: 'Create new account' })).toBeTruthy();
    });

    it('does not refocus the command input after the username when a saved password is available', () => {
        useSettingsStore.setState({ loginName: 'Ellessar', loginPassword: 'saved-secret' });
        renderAccount(makeAccountState({ stage: 'login', currentPrompt: 'By what name do you wish to be known?' }));

        fireEvent.click(screen.getByRole('button', { name: 'Login' }));

        expect(mockExecuteCommand).toHaveBeenCalledWith(
            'Ellessar', false, false, false, false, { shouldFocus: false }
        );
    });

    it('reserves the create-account button space after switching to the password prompt', () => {
        const firstState = makeAccountState({ stage: 'login', currentPrompt: 'By what name do you wish to be known?' });
        const { container, rerender } = renderAccount(firstState);
        expect(screen.getByRole('button', { name: 'Create new account' })).toBeTruthy();

        mockUseGame.mockReturnValue({
            status: 'connected',
            gameState: 'account',
            accountState: makeAccountState({ stage: 'login', currentPrompt: 'Account Password:' }),
            setAccountState: vi.fn(),
            isPasswordMode: true,
            executeCommand: mockExecuteCommand,
            triggerHaptic: vi.fn()
        });
        rerender(<MobileAccountExperience />);

        const reservedButton = container.querySelector('.mobile-account-action.is-reserved-hidden');
        expect(reservedButton).toBeTruthy();
        expect((reservedButton as HTMLButtonElement).disabled).toBe(true);
    });

    it('renders new-account name, password, and verify prompts without saved credential autofill or login actions', () => {
        useSettingsStore.setState({ loginName: 'Ellessar', loginPassword: 'saved-secret' });
        const { rerender } = renderAccount(makeAccountState({
            stage: 'login',
            isCreatingAccount: true,
            currentPrompt: 'Enter new account name:'
        }));

        expect(screen.getByText('New Account · Step 1 of 3')).toBeTruthy();
        expect((screen.getByPlaceholderText('Choose a new account name') as HTMLInputElement).value).toBe('');
        expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Create new account' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Login' })).toBeNull();
        expect(screen.getByText('Save new login')).toBeTruthy();

        mockUseGame.mockReturnValue({
            status: 'connected',
            gameState: 'account',
            accountState: makeAccountState({
                stage: 'login',
                isCreatingAccount: true,
                currentPrompt: 'Account Password:'
            }),
            setAccountState: vi.fn(),
            isPasswordMode: true,
            executeCommand: mockExecuteCommand,
            triggerHaptic: vi.fn()
        });
        rerender(<MobileAccountExperience />);

        expect(screen.getByText('New Account · Step 2 of 3')).toBeTruthy();
        expect((screen.getByPlaceholderText('Choose a new password') as HTMLInputElement).value).toBe('');
        expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Create new account' })).toBeNull();

        mockUseGame.mockReturnValue({
            status: 'connected',
            gameState: 'account',
            accountState: makeAccountState({
                stage: 'login',
                isCreatingAccount: true,
                currentPrompt: 'Verify:'
            }),
            setAccountState: vi.fn(),
            isPasswordMode: true,
            executeCommand: mockExecuteCommand,
            triggerHaptic: vi.fn()
        });
        rerender(<MobileAccountExperience />);

        expect(screen.getByText('New Account · Step 3 of 3')).toBeTruthy();
        expect((screen.getByPlaceholderText('Re-enter your new password') as HTMLInputElement).value).toBe('');
        expect(screen.getByRole('button', { name: 'Create Account' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Create new account' })).toBeNull();
    });

    it('displays server login error text and prevents double submission until the next prompt arrives', () => {
        useSettingsStore.setState({ loginName: 'Ellessar', loginPassword: 'wrong-password' });
        const { rerender } = renderAccount(makeAccountState({
            stage: 'login',
            promptSeq: 1,
            currentPrompt: 'Account Password:',
            loginError: 'Wrong password.'
        }), true);

        expect(screen.getByRole('alert').textContent).toBe('Wrong password.');
        // Should not re-fill a rejected saved password when an error is shown.
        expect((screen.getByPlaceholderText('Enter password') as HTMLInputElement).value).toBe('');

        fireEvent.change(screen.getByPlaceholderText('Enter password'), { target: { value: 'better-secret' } });
        fireEvent.click(screen.getByRole('button', { name: 'Login' }));
        expect(mockExecuteCommand).toHaveBeenCalledTimes(1);
        expect((screen.getByRole('button', { name: 'Sending…' }) as HTMLButtonElement).disabled).toBe(true);

        mockUseGame.mockReturnValue({
            status: 'connected',
            gameState: 'account',
            accountState: makeAccountState({
                stage: 'login',
                promptSeq: 2,
                currentPrompt: 'Account Password:'
            }),
            setAccountState: vi.fn(),
            isPasswordMode: true,
            executeCommand: mockExecuteCommand,
            triggerHaptic: vi.fn()
        });
        rerender(<MobileAccountExperience />);

        expect(screen.getByRole('button', { name: 'Login' })).toBeTruthy();
    });

    it('submits passwords verbatim without putting them in the shared input or history', () => {
        useInputStore.getState().clearHistory();
        renderAccount(makeAccountState({ stage: 'login', promptSeq: 4, currentPrompt: 'Account Password:' }), true);
        const field = screen.getByPlaceholderText('Enter password');
        expect(field.id).toBe('mume-login-password');
        expect(field.getAttribute('name')).not.toBe('mud-input');
        const password = ' test; &amp; password ';
        fireEvent.change(field, { target: { value: password } });
        expect(useInputStore.getState().input).toBe('');
        useInputStore.getState().setInput(password); // stale shared credential from another surface
        fireEvent.submit(field.closest('form')!);
        expect(useInputStore.getState().input).toBe('');
        fireEvent.submit(field.closest('form')!);
        expect(mockExecuteCommand).toHaveBeenCalledTimes(1);
        expect(mockExecuteCommand.mock.calls[0][0]).toBe(password);
        expect(useInputStore.getState().history).toEqual([]);
    });

    it('renders the server-provided creation choices as large command buttons', () => {
        renderAccount(makeAccountState({
            stage: 'character-creation',
            creationPrompt: {
                title: 'Choose Your Allegiance',
                description: '',
                options: [{ id: '1', label: 'First path' }, { id: '2', label: 'Second path' }]
            }
        }));

        fireEvent.click(screen.getByRole('button', { name: '1. First path' }));
        expect(mockExecuteCommand).toHaveBeenCalledWith('1');
    });

    it('keeps the top-level tabs in creation and shows the previous prompt as context', () => {
        renderAccount(makeAccountState({
            stage: 'character-creation',
            creationPrompt: {
                title: 'Pick a number, "back", "?">',
                description: 'Choose Your Allegiance',
                options: [{ id: '1', label: 'Free Peoples of the West' }]
            }
        }));

        expect(screen.getByText('Choose Your Allegiance')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Account Menu' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Characters' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Create' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Help' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Menu$/ })).toBeNull();
    });

    it('shows parsed stat values when the stat confirmation card has no transcript values', () => {
        renderAccount(makeAccountState({
            stage: 'character-creation',
            creationPrompt: {
                title: 'Will you use these stats?, "back", "?">',
                description: 'Select an option>',
                options: [{ id: '1', label: 'Continue' }]
            },
            stats: { str: 14, int: 12, wis: 10 }
        }));

        expect(screen.getByLabelText('Creation context').textContent).toContain('Strength: 14');
        expect(screen.getByLabelText('Creation context').textContent).toContain('Intelligence: 12');
        expect(screen.getByLabelText('Creation context').textContent).toContain('Wisdom: 10');
    });

    it('starts character creation from the Create tab without a duplicate create button', () => {
        renderAccount(makeAccountState());

        fireEvent.click(screen.getByRole('button', { name: 'Create' }));

        expect(mockExecuteCommand).toHaveBeenCalledWith('create');
        expect(screen.queryByRole('button', { name: /Create character/i })).toBeNull();
        expect(screen.getByText('Waiting for creation prompt…')).toBeTruthy();
    });

    it('keeps each character list line and offers Play, Info and Practice directly', () => {
        const rawLine = 'Ellessar Ainu Rider 104 now Valinor free';
        const character: CharacterEntry = {
            name: 'Ellessar', race: 'Ainu', sublevel: 'Rider', level: 104,
            logon: 'now', area: 'Valinor', rent: 'free',
            rawLine
        };
        renderAccount(makeAccountState({ characters: [character], selectedCharacter: character }));

        expect(screen.getByRole('option', { name: rawLine })).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Play' }));
        fireEvent.click(screen.getByRole('button', { name: 'Play' }));
        expect(mockExecuteCommand).toHaveBeenCalledWith('play Ellessar');
        expect(screen.getByText('More').closest('details')?.open).toBe(false);
        fireEvent.click(screen.getByText('More'));
        expect(screen.getByRole('button', { name: 'Classic terminal' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Close character details' }));
        const setAccountState = mockUseGame.mock.results.at(-1)?.value.setAccountState;
        const closeUpdate = setAccountState.mock.calls.at(-1)?.[0];
        expect(closeUpdate(makeAccountState({ selectedCharacter: character, charSelectTab: 'info' }))).toMatchObject({ selectedCharacter: null, charSelectTab: null });
        expect(screen.getByRole('button', { name: 'Info' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
        expect(mockExecuteCommand).toHaveBeenCalledWith('practice Ellessar', true);
    });
});
