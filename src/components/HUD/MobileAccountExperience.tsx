/**
 * @file MobileAccountExperience.tsx
 * @description Focused mobile account screens that replace the scrolling account log.
 */

// --- Logic Section ---
import React, { FC, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import type { GameContextType } from '../../context/GameContext/types';
import type { AccountState, CharacterEntry } from '../../types';
import { useInputStore } from '../../stores/useInputStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AccountAnsiLine } from '../Drawers/AccountAnsiLine';
import { MobileAccountCharacterActionButton } from './MobileAccountCharacterActionButton';
import { MobileAccountCharacterList } from './MobileAccountCharacterList';
import { MobileAccountCreationView } from './MobileAccountCreationView';
import { MobileAccountLoginPanel } from './MobileAccountLoginPanel';
import { AccountCharacterNotice } from './AccountCharacterNotice';
import { accountCaptureQueue } from '../../services/command/accountCaptureQueue';
import { useAnimatedCharacterDetail } from '../../hooks/useAnimatedCharacterDetail';
import './MobileAccountExperience.css';
import './MobileAccountExperienceCreation.css';
import './MobileAccountExperienceLandscape.css';
import './MobileAccountCreationLandscape.css';
import './MobileAccountLoginLandscape.css';
import './MobileAccountDesktopLayout.css';
import './MobileAccountDetails.css';

type AccountTab = 'account' | 'characters' | 'create';
type AccountAction = 'time' | 'link' | 'lag' | 'password' | null;

const menuActions: { command: Exclude<AccountAction, null>; label: string }[] = [
    { command: 'time', label: 'Time' },
    { command: 'link', label: 'Link' },
    { command: 'lag', label: 'Lag' },
    { command: 'password', label: 'Password' },
];

const lineForAction = (state: AccountState, action: AccountAction): string[] => {
    if (action === 'time') return state.timeLines ?? [];
    if (action === 'link') return state.linkLines ?? [];
    if (action === 'lag') return state.lagLines ?? [];
    return [];
};

export const MobileAccountExperience: FC = () => {
    const {
        gameState, accountState, setAccountState, executeCommand, triggerHaptic, viewport
    } = useGame() as GameContextType;
    const setUseMobileAccountPanels = useSettingsStore(state => state.setUseMobileAccountPanels);
    const isCreationStage = accountState.stage === 'character-creation' || accountState.stage === 'stat-editing';
    const isAccountConfirmation = accountState.stage === 'account-confirmation';
    const [activeTab, setActiveTab] = useState<AccountTab>(isCreationStage || isAccountConfirmation ? 'create' : 'characters');
    const [accountAction, setAccountAction] = useState<AccountAction>(null);
    const [quickCommand, setQuickCommand] = useState('');
    const listRequestedRef = useRef(false);
    const previousStageRef = useRef(accountState.stage);
    const requestedTabRef = useRef<AccountTab | null>(null);
    const { renderedCharacter, isOpen: isDetailOpen } = useAnimatedCharacterDetail(accountState.selectedCharacter);

    const requestCharacters = useCallback((force = false) => {
        if (!force && accountState.characters.length > 0) return;
        listRequestedRef.current = true;
        setAccountState((prev: AccountState) => ({
            ...prev, characters: [], selectedCharacter: null, charSelectTab: null, isGathering: true
        }));
        executeCommand('list', true);
    }, [accountState.characters.length, executeCommand, setAccountState]);

    useEffect(() => {
        const wasCreation = ['character-creation', 'stat-editing', 'account-confirmation'].includes(previousStageRef.current);
        if (isCreationStage || isAccountConfirmation) {
            setActiveTab('create');
            setAccountAction(null);
        } else if (wasCreation && accountState.stage === 'account-menu') {
            setActiveTab(requestedTabRef.current ?? 'characters');
            requestedTabRef.current = null;
        }
        if (accountState.stage === 'login') listRequestedRef.current = false;
        previousStageRef.current = accountState.stage;
    }, [accountState.stage, isCreationStage, isAccountConfirmation]);

    useEffect(() => {
        if (activeTab !== 'characters' || accountState.stage !== 'account-menu' || accountState.characters.length > 0 || accountState.isGathering || listRequestedRef.current) return;
        requestCharacters();
    }, [activeTab, accountState.stage, accountState.characters.length, accountState.isGathering, requestCharacters]);

    useEffect(() => {
        const createdName = accountState.lastCreatedCharacterName;
        if (accountState.stage !== 'account-menu' || !createdName) return;
        const match = accountState.characters.find(c => c.name.toLowerCase() === createdName.toLowerCase());
        if (!match) return;
        setActiveTab('characters');
        setAccountState((prev: AccountState) => ({
            ...prev, selectedCharacter: match, charSelectTab: null, charInfoLines: [], charPracticeLines: [], lastCreatedCharacterName: undefined
        }));
    }, [accountState.stage, accountState.characters, accountState.lastCreatedCharacterName, setAccountState]);

    const selectTab = (tab: AccountTab) => {
        if (isAccountConfirmation) return;
        if (isCreationStage) {
            if (tab === 'create') return;
            triggerHaptic?.(12);
            requestedTabRef.current = tab;
            setAccountAction(null);
            executeCommand('');
            setTimeout(() => {
                if (['character-creation', 'stat-editing'].includes(previousStageRef.current)) executeCommand('');
            }, 150);
            return;
        }
        if (tab === 'create' && activeTab === 'create') return;
        triggerHaptic?.(12);
        setActiveTab(tab);
        setAccountAction(null);
        if (tab === 'characters') requestCharacters();
        if (tab === 'create') {
            setAccountState((prev: AccountState) => ({ ...prev, creationPrompt: undefined }));
            executeCommand('create');
        }
    };

    const runAccountAction = (command: Exclude<AccountAction, null> | 'logout') => {
        triggerHaptic?.(15);
        setAccountAction(command === 'logout' ? null : command);
        if (command === 'password') {
            setInput('');
            return;
        }
        if (command === 'logout') {
            executeCommand('quit');
            return;
        }
        setAccountState((prev: AccountState) => ({ ...prev, charCapture: null, [`${command}Lines`]: [] }));
        accountCaptureQueue.request(command, undefined, setAccountState, executeCommand);
    };

    const input = useInputStore(state => state.input);
    const setInput = useInputStore(state => state.setInput);

    const submitPassword = (event: FormEvent) => {
        event.preventDefault();
        const value = input.trim();
        if (!value) return;
        triggerHaptic?.(15);
        executeCommand(`password ${value}`);
        setInput('');
    };

    const submitQuickCommand = (event: FormEvent) => {
        event.preventDefault();
        const trimmed = quickCommand.trim();
        if (!trimmed) return;
        if (/^(?:play\s+|\d+$)/i.test(trimmed)) {
            setAccountState(prev => ({ ...prev, characterLoginNotice: undefined }));
        }
        if (/^\d+$/.test(trimmed)) {
            const match = accountState.characters[Number(trimmed) - 1];
            if (match) {
                executeCommand(`play ${match.name}`);
                setQuickCommand('');
                return;
            }
        }
        executeCommand(trimmed);
        setQuickCommand('');
    };

    const selectCharacter = (entry: CharacterEntry) => {
        triggerHaptic?.(12);
        setAccountState((prev: AccountState) => ({
            ...prev, selectedCharacter: entry, charSelectTab: 'info', charCapture: null, charInfoLines: [], charPracticeLines: [], characterLoginNotice: undefined
        }));
        accountCaptureQueue.request('info', entry.name, setAccountState, executeCommand);
    };

    const requestCharacterData = (mode: 'info' | 'practice') => {
        const selected = accountState.selectedCharacter;
        if (!selected) return;
        triggerHaptic?.(15);
        setAccountState((prev: AccountState) => ({
            ...prev,
            charSelectTab: mode,
            charCapture: null,
            ...(mode === 'info' ? { charInfoLines: [] } : { charPracticeLines: [] })
        }));
        accountCaptureQueue.request(mode, selected.name, setAccountState, executeCommand);
    };

    if (gameState !== 'account') return null;

    if (accountState.stage === 'login') return <MobileAccountLoginPanel />;

    const showCreation = isCreationStage || isAccountConfirmation || activeTab === 'create';
    const activeLines = lineForAction(accountState, accountAction);
    const characterInfoLines = accountState.charSelectTab === 'practice'
        ? accountState.charPracticeLines ?? []
        : accountState.charInfoLines ?? [];
    return (
        <main className={`mobile-account-experience${isCreationStage || isAccountConfirmation ? ' is-creation' : ''}`}>
            <header className="mobile-account-header">
                <div className="mobile-account-brand">MUME IX</div>
                {!isAccountConfirmation && (
                    <nav className="mobile-account-tabs" aria-label="Account">
                        {([
                            ['account', 'Account Menu'], ['characters', 'Characters'], ['create', 'Create']
                        ] as const).map(([tab, label]) => (
                            <button key={tab} type="button" className={activeTab === tab ? 'is-active' : ''} onClick={() => selectTab(tab)}>
                                {label}
                            </button>
                        ))}
                    </nav>
                )}
                <details className="mobile-account-more">
                    <summary>More</summary>
                    <button type="button" className="mobile-account-terminal-toggle" onClick={() => setUseMobileAccountPanels(false)}>
                        Classic terminal
                    </button>
                </details>
            </header>

            {!showCreation && <AccountCharacterNotice />}

            <section className="mobile-account-body">
                {showCreation ? (
                    <MobileAccountCreationView
                        accountState={accountState}
                        executeCommand={executeCommand}
                        triggerHaptic={triggerHaptic}
                        isCreationStage={isCreationStage}
                        isAccountConfirmation={isAccountConfirmation}
                        waitingForPrompt={accountState.stage === 'account-menu' && activeTab === 'create'}
                    />
                ) : activeTab === 'characters' ? (
                    <>
                        <div className="mobile-account-characters">
                        <MobileAccountCharacterList
                            accountState={accountState}
                            onSelect={selectCharacter}
                            onPlay={(entry) => {
                                setAccountState(prev => ({ ...prev, characterLoginNotice: undefined }));
                                executeCommand(`play ${entry.name}`);
                            }}
                            onRefresh={() => requestCharacters(true)}
                        />
                        {renderedCharacter ? (
                            <div className={`mobile-account-character-detail-wrap${isDetailOpen ? ' is-open' : ''}`}>
                                <div className="mobile-account-character-detail-inner">
                                    <div key={renderedCharacter.name} className="mobile-account-character-detail">
                                        <div className="mobile-account-detail-heading">
                                            <div className="mobile-account-inspector-title">
                                                <strong>{renderedCharacter.name}</strong>
                                                <span className="mobile-account-inspector-meta">
                                                    {[renderedCharacter.race, renderedCharacter.level ? `Lvl ${renderedCharacter.level}` : '', renderedCharacter.area, renderedCharacter.rent, renderedCharacter.logon].filter(Boolean).join(' · ')}
                                                </span>
                                            </div>
                                            <button type="button" aria-label="Close character details" onClick={() => setAccountState(prev => ({ ...prev, selectedCharacter: null, charSelectTab: null }))}>×</button>
                                        </div>
                                        <div className="mobile-account-character-actions">
                                            <MobileAccountCharacterActionButton
                                                command="info"
                                                label="Info"
                                                active={accountState.charSelectTab === 'info'}
                                                className="mobile-account-desktop-action"
                                                onClick={() => requestCharacterData('info')}
                                            />
                                            <MobileAccountCharacterActionButton
                                                command="practice"
                                                label="Practice"
                                                active={accountState.charSelectTab === 'practice'}
                                                className="mobile-account-desktop-action"
                                                onClick={() => requestCharacterData('practice')}
                                            />
                                        </div>
                                        <div className="mobile-account-character-summary" aria-label={`${renderedCharacter.name} character details`}>
                                            <strong>{renderedCharacter.name}</strong>
                                            <div className="mobile-account-character-summary-grid">
                                                <span><small>Race</small>{renderedCharacter.race}</span>
                                                <span><small>Level</small>{renderedCharacter.level}{renderedCharacter.sublevel ? ` · ${renderedCharacter.sublevel}` : ''}</span>
                                                <span><small>Logon</small>{renderedCharacter.logon}</span>
                                                <span><small>Area</small>{renderedCharacter.area}</span>
                                                <span><small>Rent</small>{renderedCharacter.rent}</span>
                                            </div>
                                        </div>
                                        {accountState.charSelectTab && (
                                            <div className="mobile-account-character-data" aria-live="polite">
                                                {characterInfoLines.length
                                                    ? (
                                                        <div key={`${renderedCharacter.name}-${accountState.charSelectTab}-loaded`} className="mobile-account-data-content">
                                                            {characterInfoLines.map((line, index) => (
                                                                <AccountAnsiLine
                                                                    key={`${index}-${line}`}
                                                                    line={line}
                                                                    className="mobile-account-data-line"
                                                                    style={{ '--line-index': index } as React.CSSProperties}
                                                                />
                                                            ))}
                                                        </div>
                                                    )
                                                    : <div className="mobile-account-empty">Loading…</div>}
                                            </div>
                                        )}
                                        <div className="mobile-account-play-footer">
                                            <MobileAccountCharacterActionButton command="play" label={renderedCharacter.logon.trim().toLowerCase() === 'no link' ? 'Reconnect' : 'Play'} primary autoFocus={!viewport?.isMobile} className="mobile-account-character-play" onClick={() => {
                                                setAccountState(prev => ({ ...prev, characterLoginNotice: undefined }));
                                                executeCommand(`play ${renderedCharacter.name}`);
                                            }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : accountState.characters.length > 0 ? (
                            <div className="mobile-account-character-detail is-empty">
                                <div className="mobile-account-empty">Select a character to view info &amp; practice</div>
                            </div>
                        ) : null}
                        </div>
                    </>
                ) : (
                    <div className={`mobile-account-menu${accountAction ? ' has-action' : ''}`}>
                        <div className="mobile-account-menu-nav">
                            <div className="mobile-account-menu-heading">Account</div>
                            <div className="mobile-account-menu-grid">
                                {menuActions.map(action => (
                                    <button
                                        key={action.command}
                                        type="button"
                                        className={`mobile-account-action${accountAction === action.command ? ' is-active' : ''}`}
                                        onClick={() => runAccountAction(action.command)}
                                    >
                                        {action.label}
                                    </button>
                                ))}
                            </div>
                            <div className="mobile-account-menu-logout">
                                <button type="button" className="mobile-account-action" onClick={() => runAccountAction('logout')}>
                                    Log out
                                </button>
                            </div>
                        </div>
                        <div className="mobile-account-menu-content">
                            {accountAction === 'password' ? (
                                <form className="mobile-account-password-form" onSubmit={submitPassword}>
                                    <input className="mobile-account-input" type="password" value={input} onChange={event => setInput(event.target.value)} placeholder="New password" autoComplete="new-password" />
                                    <button className="mobile-account-action is-primary" type="submit">Change password</button>
                                </form>
                            ) : accountAction ? (
                                <div className="mobile-account-data" aria-live="polite">
                                    {activeLines.length
                                        ? activeLines.map((line, index) => <AccountAnsiLine key={`${index}-${line}`} line={line} className="mobile-account-data-line" />)
                                        : <div className="mobile-account-empty">Loading…</div>}
                                </div>
                            ) : (
                                <div className="mobile-account-menu-placeholder">Select an option to view account details.</div>
                            )}
                        </div>
                    </div>
                )}
            </section>
            {accountState.stage === 'account-menu' && !showCreation && accountAction !== 'password' && (
                <form className="mobile-account-command-bar" onSubmit={submitQuickCommand}>
                    <input
                        type="text"
                        aria-label="Account command"
                        value={quickCommand}
                        onChange={event => setQuickCommand(event.target.value)}
                        placeholder="Type command (1-N to play, create, list, quit)..."
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                </form>
            )}
        </main>
    );
};

export default MobileAccountExperience;
