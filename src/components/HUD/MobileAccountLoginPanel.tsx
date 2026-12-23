/**
 * @file MobileAccountLoginPanel.tsx
 * @description Large, focused mobile login form with saved credential support.
 */

// --- Logic Section ---
import React, { FC, FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import type { GameContextType } from '../../context/GameContext/types';
import { useInputStore } from '../../stores/useInputStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { classifyAccountLoginPrompt } from '../../utils/accountLoginPrompt';
import './MobileAccountLoginPanel.css';

export const MobileAccountLoginPanel: FC = () => {
    const { accountState, setAccountState, isPasswordMode, status, executeCommand, triggerHaptic, telnet, viewport } = useGame() as GameContextType;
    const [input, setInput] = useState('');
    const rememberLogin = useSettingsStore(state => state.rememberLogin);
    const setRememberLogin = useSettingsStore(state => state.setRememberLogin);
    const setUseMobileAccountPanels = useSettingsStore(state => state.setUseMobileAccountPanels);
    const loginName = useSettingsStore(state => state.loginName);
    const loginPassword = useSettingsStore(state => state.loginPassword);
    const setLoginName = useSettingsStore(state => state.setLoginName);
    const setLoginPassword = useSettingsStore(state => state.setLoginPassword);
    const lastFilledPromptRef = useRef('');
    const pendingRef = useRef<string | null>(null);
    const [timedOut, setTimedOut] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const [pendingPromptSeq, setPendingPromptSeq] = useState<number | null>(null);

    const promptInfo = classifyAccountLoginPrompt(
        accountState.currentPrompt,
        isPasswordMode,
        Boolean(accountState.isCreatingAccount)
    );
    const currentPromptSeq = accountState.promptSeq ?? 0;
    const promptKey = `${currentPromptSeq}:${accountState.currentPrompt ?? ''}`;
    const isSubmitting = pendingPromptSeq !== null && pendingRef.current === promptKey;
    const isLoginReady = status === 'connected' && Boolean(accountState.currentPrompt?.trim()) && !isSubmitting;
    const waitingLabel = isSubmitting
        ? 'Waiting for server response…'
        : status === 'connected'
            ? 'Waiting for server response…'
            : status === 'connecting'
                ? 'Connecting to MUME…'
                : 'Connect to MUME to begin.';

    // Only a new server prompt permits another response. A timeout is not a prompt.
    useLayoutEffect(() => {
        if (pendingRef.current !== promptKey || status !== 'connected') {
            pendingRef.current = null;
            setPendingPromptSeq(null);
            setTimedOut(false);
        }
        if (status !== 'connected') {
            lastFilledPromptRef.current = '';
            setInput('');
            return;
        }
        if (!accountState.currentPrompt || lastFilledPromptRef.current === promptKey) return;
        lastFilledPromptRef.current = promptKey;
        setInput(rememberLogin && promptInfo.shouldAutoFillSavedCredentials && !accountState.loginError
            ? (promptInfo.isPasswordPrompt ? loginPassword : loginName) : '');
        console.info('[Login] Server prompt:', promptInfo.isPasswordPrompt ? 'password' : 'name', currentPromptSeq);
    }, [promptKey, status, accountState.currentPrompt, accountState.loginError, rememberLogin,
        promptInfo.shouldAutoFillSavedCredentials, promptInfo.isPasswordPrompt, loginPassword, loginName, currentPromptSeq]);

    useEffect(() => {
        if (!isSubmitting) return;
        const timer = window.setTimeout(() => {
            setTimedOut(true);
            console.warn('[Login] No next prompt received within 6 seconds');
        }, 6000);
        return () => window.clearTimeout(timer);
    }, [isSubmitting]);

    useEffect(() => {
        if (!viewport?.isMobile && isLoginReady) {
            inputRef.current?.focus();
        }
    }, [viewport?.isMobile, isLoginReady, promptKey]);

    const submitLogin = (event: FormEvent) => {
        event.preventDefault();
        if (!isLoginReady || pendingRef.current === promptKey) return;
        const value = promptInfo.isPasswordPrompt ? (inputRef.current?.value ?? input) : (inputRef.current?.value ?? input).trim();
        if (!value || /[\r\n]/.test(value)) return;
        pendingRef.current = promptKey;
        if (rememberLogin) {
            if (promptInfo.isPasswordPrompt) setLoginPassword(value);
            else if (promptInfo.isNamePrompt) setLoginName(value);
        }
        setPendingPromptSeq(currentPromptSeq);
        if (accountState.loginError) {
            setAccountState?.(prev => ({ ...prev, loginError: undefined }));
        }
        setInput('');
        useInputStore.getState().setInput('');
        const savedPasswordWillBeAvailable = !promptInfo.isNewAccountFlow
            && promptInfo.isExistingLoginNamePrompt
            && Boolean(loginPassword.trim());
        executeCommand(value, false, false, false, false, {
            shouldFocus: !promptInfo.isPasswordPrompt && !savedPasswordWillBeAvailable
        });
        if (promptInfo.isPasswordPrompt && !promptInfo.isNewAccountFlow) inputRef.current?.blur();
    };

    return (
        <main className={`mobile-account-experience is-login${promptInfo.isNewAccountFlow ? ' is-new-account' : ''}`}>
            <div className={`mobile-account-login-card${promptInfo.isNewAccountFlow ? ' is-new-account' : ''}`}>
                <h1>MUME IX</h1>
                {promptInfo.isNewAccountFlow ? (
                    <>
                        <div className="mobile-account-mode-badge">{promptInfo.stepBadge}</div>
                        <p className="mobile-account-tagline is-helper">{promptInfo.helperText}</p>
                    </>
                ) : (
                    <p className="mobile-account-tagline">Even the smallest hobbit can change the course of the world.</p>
                )}
                {accountState.loginError && (
                    <div className="mobile-account-login-error" role="alert">
                        {accountState.loginError}
                    </div>
                )}
                <div className="mobile-account-login-prompt">
                    <span key={isLoginReady ? promptKey : waitingLabel} className="mobile-account-login-prompt-text">
                        {isLoginReady ? accountState.currentPrompt : waitingLabel}
                    </span>
                </div>
                {timedOut && <div role="alert" className="mobile-account-login-error">
                    No new login prompt received. Restart the connection without reloading the page.
                    <button type="button" className="mobile-account-action" onClick={() => {
                        setInput('');
                        useInputStore.getState().setInput('');
                        setAccountState(prev => ({ ...prev, currentPrompt: undefined, loginError: undefined }));
                        telnet?.connect();
                    }}>Reconnect</button>
                </div>}
                <form onSubmit={submitLogin} autoComplete="off">
                    <input
                        ref={inputRef}
                        key={promptInfo.isPasswordPrompt ? 'password' : 'name'}
                        id={promptInfo.isPasswordPrompt ? 'mume-login-password' : 'mume-login-name'}
                        name={promptInfo.isPasswordPrompt ? 'mume-login-password' : 'mume-login-name'}
                        className="mobile-account-input"
                        type={promptInfo.isPasswordPrompt ? 'password' : 'text'}
                        value={input}
                        disabled={!isLoginReady}
                        onChange={event => setInput(event.target.value)}
                        placeholder={promptInfo.placeholder}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                    <label className="mobile-account-remember">
                        <input type="checkbox" checked={rememberLogin} onChange={event => setRememberLogin(event.target.checked)} />
                        <span>{promptInfo.rememberLabel}</span>
                    </label>
                    <button
                        className="mobile-account-action is-primary"
                        type="submit"
                        disabled={!isLoginReady || !input}
                        onClick={() => triggerHaptic?.(40)}
                    >{isLoginReady ? promptInfo.primaryButtonLabel : isSubmitting ? 'Sending…' : status === 'connected' ? 'Waiting…' : status === 'connecting' ? 'Connecting…' : 'Offline'}</button>
                    {!promptInfo.isNewAccountFlow && (
                        <button
                            className={`mobile-account-action${promptInfo.canStartNewAccount ? '' : ' is-reserved-hidden'}`}
                            type="button"
                            disabled={!isLoginReady || !promptInfo.canStartNewAccount}
                            aria-hidden={!promptInfo.canStartNewAccount}
                            tabIndex={promptInfo.canStartNewAccount ? 0 : -1}
                            onClick={() => {
                                if (pendingRef.current === promptKey) return;
                                pendingRef.current = promptKey;
                                triggerHaptic?.(25);
                                setPendingPromptSeq(currentPromptSeq);
                                if (accountState.loginError) {
                                    setAccountState?.(prev => ({ ...prev, loginError: undefined }));
                                }
                                setInput('');
                                executeCommand('new');
                            }}
                        >
                            Create new account
                        </button>
                    )}
                </form>
                <button
                    type="button"
                    className="mobile-account-mode-switch"
                    onClick={() => setUseMobileAccountPanels(false)}
                >
                    Switch to classic terminal
                </button>
            </div>
        </main>
    );
};
