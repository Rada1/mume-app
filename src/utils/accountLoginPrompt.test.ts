/**
 * @file accountLoginPrompt.test.ts
 * @description Verifies prompt classification for existing login vs. new-account creation steps.
 */

import { describe, expect, it } from 'vitest';
import { classifyAccountLoginPrompt, isAccountLoginErrorLine } from './accountLoginPrompt';

describe('classifyAccountLoginPrompt', () => {
    it('classifies the initial login name prompt as normal login', () => {
        const info = classifyAccountLoginPrompt('By what name do you wish to be known?', false, false);
        expect(info.isNewAccountFlow).toBe(false);
        expect(info.canStartNewAccount).toBe(true);
        expect(info.shouldAutoFillSavedCredentials).toBe(true);
        expect(info.primaryButtonLabel).toBe('Login');
        expect(info.dockedPrimaryButtonLabel).toBe('LOGIN');
        expect(info.rememberLabel).toBe('Remember login');
        expect(info.stepBadge).toBeNull();
    });

    it('classifies enter new account name as step 1 of new-account creation', () => {
        const info = classifyAccountLoginPrompt('Enter new account name:', false, false);
        expect(info.isNewAccountFlow).toBe(true);
        expect(info.canStartNewAccount).toBe(false);
        expect(info.shouldAutoFillSavedCredentials).toBe(false);
        expect(info.primaryButtonLabel).toBe('Continue');
        expect(info.dockedPrimaryButtonLabel).toBe('CONTINUE');
        expect(info.rememberLabel).toBe('Save new login');
        expect(info.stepBadge).toBe('New Account · Step 1 of 3');
    });

    it('classifies password during new-account creation without saved credential autofill', () => {
        const info = classifyAccountLoginPrompt('Account Password:', true, true);
        expect(info.isNewAccountFlow).toBe(true);
        expect(info.isPasswordPrompt).toBe(true);
        expect(info.shouldAutoFillSavedCredentials).toBe(false);
        expect(info.canStartNewAccount).toBe(false);
        expect(info.primaryButtonLabel).toBe('Continue');
        expect(info.stepBadge).toBe('New Account · Step 2 of 3');
    });

    it('classifies verify prompt as final new-account step', () => {
        const info = classifyAccountLoginPrompt('Verify:', true, true);
        expect(info.isNewAccountFlow).toBe(true);
        expect(info.isVerifyPasswordPrompt).toBe(true);
        expect(info.shouldAutoFillSavedCredentials).toBe(false);
        expect(info.primaryButtonLabel).toBe('Create Account');
        expect(info.dockedPrimaryButtonLabel).toBe('CREATE');
        expect(info.stepBadge).toBe('New Account · Step 3 of 3');
    });

    it('keeps normal login password prompt in login mode with autofill enabled', () => {
        const info = classifyAccountLoginPrompt('Account Password:', true, false);
        expect(info.isNewAccountFlow).toBe(false);
        expect(info.isPasswordPrompt).toBe(true);
        expect(info.shouldAutoFillSavedCredentials).toBe(true);
        expect(info.canStartNewAccount).toBe(false);
        expect(info.primaryButtonLabel).toBe('Login');
        expect(info.stepBadge).toBeNull();
    });

    it('trusts an explicit name prompt over stale telnet echo state', () => {
        const name = classifyAccountLoginPrompt('By what name do you wish to be known?', true);
        expect(name.isPasswordPrompt).toBe(false);
        expect(name.isNamePrompt).toBe(true);
        expect(classifyAccountLoginPrompt('Passphrase:', false).isPasswordPrompt).toBe(true);
    });

    it('detects server login error lines while ignoring splash and prompt lines', () => {
        expect(isAccountLoginErrorLine('Wrong password.')).toBe(true);
        expect(isAccountLoginErrorLine('No character or account by that name.')).toBe(true);
        expect(isAccountLoginErrorLine('No such account. Please try again.')).toBe(true);
        expect(isAccountLoginErrorLine("Passwords don't match.")).toBe(true);
        expect(isAccountLoginErrorLine('By what name do you wish to be known?')).toBe(false);
        expect(isAccountLoginErrorLine('Adapted from J.R.R. Tolkien\'s Middle-earth world')).toBe(false);
    });
});
