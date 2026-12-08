/**
 * @file accountLoginPrompt.ts
 * @description Shared classification and UI labels for account login vs. new-account creation prompts.
 */

// --- Logic Section: Types ---

export interface AccountLoginPromptInfo {
    isNewAccountFlow: boolean;
    isExistingLoginNamePrompt: boolean;
    isNewAccountNamePrompt: boolean;
    isNamePrompt: boolean;
    isPasswordPrompt: boolean;
    isVerifyPasswordPrompt: boolean;
    shouldAutoFillSavedCredentials: boolean;
    canStartNewAccount: boolean;
    placeholder: string;
    primaryButtonLabel: string;
    dockedPrimaryButtonLabel: string;
    rememberLabel: string;
    stepBadge: string | null;
    helperText: string | null;
}

// --- Logic Section: Classification ---

export function classifyAccountLoginPrompt(
    currentPrompt: string | undefined,
    isPasswordMode: boolean,
    isCreatingAccount: boolean = false
): AccountLoginPromptInfo {
    const lowerPrompt = (currentPrompt ?? '').toLowerCase();
    const isExistingLoginNamePrompt = lowerPrompt.includes('by what name');
    const isNewAccountNamePrompt = lowerPrompt.includes('enter new account name');
    const isVerifyPasswordPrompt = lowerPrompt.includes('verify');
    const isPasswordPrompt = !isExistingLoginNamePrompt && !isNewAccountNamePrompt
        && (isPasswordMode || lowerPrompt.includes('password') || lowerPrompt.includes('passphrase') || isVerifyPasswordPrompt);
    const isNamePrompt = isExistingLoginNamePrompt || isNewAccountNamePrompt;
    const isNewAccountFlow = !isExistingLoginNamePrompt
        && (isCreatingAccount || isNewAccountNamePrompt || isVerifyPasswordPrompt);

    const placeholder = isNewAccountFlow
        ? isVerifyPasswordPrompt
            ? 'Re-enter your new password'
            : isPasswordPrompt
                ? 'Choose a new password'
                : 'Choose a new account name'
        : isPasswordPrompt
            ? 'Enter password'
            : 'Enter username';

    const primaryButtonLabel = isNewAccountFlow
        ? (isVerifyPasswordPrompt ? 'Create Account' : 'Continue')
        : 'Login';

    const dockedPrimaryButtonLabel = isNewAccountFlow
        ? (isVerifyPasswordPrompt ? 'CREATE' : 'CONTINUE')
        : 'LOGIN';

    const stepBadge = isNewAccountFlow
        ? isVerifyPasswordPrompt
            ? 'New Account · Step 3 of 3'
            : isPasswordPrompt
                ? 'New Account · Step 2 of 3'
                : 'New Account · Step 1 of 3'
        : null;

    const helperText = isNewAccountFlow
        ? isVerifyPasswordPrompt
            ? 'Re-enter the same password to finish creating your account.'
            : isPasswordPrompt
                ? 'Choose a password for your new MUME account.'
                : 'Choose a unique name for your new MUME account.'
        : null;

    return {
        isNewAccountFlow,
        isExistingLoginNamePrompt,
        isNewAccountNamePrompt,
        isNamePrompt,
        isPasswordPrompt,
        isVerifyPasswordPrompt,
        shouldAutoFillSavedCredentials: !isNewAccountFlow && (isExistingLoginNamePrompt || isPasswordPrompt),
        canStartNewAccount: isExistingLoginNamePrompt,
        placeholder,
        primaryButtonLabel,
        dockedPrimaryButtonLabel,
        rememberLabel: isNewAccountFlow ? 'Save new login' : 'Remember login',
        stepBadge,
        helperText
    };
}

const LOGIN_ERROR_REGEX = /\b(?:wrong|incorrect|invalid|illegal|not found|no such|no character|by that name|does not exist|doesn't exist|already exists|already in use|already taken|do not match|don't match|too short|too long|too many|try again|failed|denied|banned|locked|disabled|sorry|cannot|can't|must be|must contain|must have|not allowed|please try|disconnected|closing link|bad password)\b/i;

const LOGIN_BANNER_IGNORE_REGEX = /^(?:in progress at|free internet roleplay|hosted at|adapted from|maintained by|original code|s\. hammer|if you have never played mume|character,|or \? for help\.?|\*+$)/i;

export function isAccountLoginErrorLine(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 220) return false;
    if (/by what name|enter new account name|password:|passphrase:|verify:|do you have another account/i.test(trimmed)) {
        return false;
    }
    return LOGIN_ERROR_REGEX.test(trimmed);
}

export function isAccountLoginFeedbackLine(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 240) return false;
    if (/by what name|enter new account name|password:|passphrase:|verify:|do you have another account/i.test(trimmed)) {
        return false;
    }
    if (LOGIN_BANNER_IGNORE_REGEX.test(trimmed)) return false;
    return true;
}
