/**
 * @file AccountCreationPanel.tsx
 * @description Character creation and stat editing controls for the account drawer.
 */

import React from 'react';
import type { AccountState, CreationOption } from '../../types';

// --- Logic Section ---

const STAT_IDS = new Set(['str', 'int', 'wis', 'dex', 'con', 'wil', 'per']);

const STAT_LABELS: Record<string, string> = {
    str: 'Strength (str)',
    int: 'Intelligence (int)',
    wis: 'Wisdom (wis)',
    dex: 'Dexterity (dex)',
    con: 'Constitution (con)',
    wil: 'Willpower (wil)',
    per: 'Perception (per)',
};

interface AccountCreationPanelProps {
    accountState: AccountState;
    executeCommand: (command: string) => void;
    triggerHaptic: (duration?: number) => void;
    compactMobileNavigation?: boolean;
}

const AccountHeader: React.FC<{ title: string }> = ({ title }) => (
    <div className="cmd-action-header">
        <span className="cmd-action-title">{title}</span>
    </div>
);

const CreationOptionButton: React.FC<{
    option: CreationOption;
    onSelect: (id: string) => void;
}> = ({ option, onSelect }) => (
    <button
        className="account-menu-btn creation-option-btn"
        aria-label={`${option.id}. ${option.label}`}
        onClick={() => onSelect(option.id)}
    >
        {/^\d+$/.test(option.id) && <span style={{ color: '#ffd700', marginRight: 8, fontWeight: 800 }}>({option.id})</span>}
        {option.label}
    </button>
);

export const AccountCreationPanel: React.FC<AccountCreationPanelProps> = ({ accountState, executeCommand, triggerHaptic, compactMobileNavigation = false }) => {
    const liveOptions = React.useMemo(
        () => (accountState.creationPrompt?.options ?? [])
            .filter(opt => opt.id.toLowerCase() !== 'quit' && opt.label.toLowerCase() !== 'quit'),
        [accountState.creationPrompt?.options]
    );
    const stickyOptionsRef = React.useRef<CreationOption[]>([]);
    const [displayedOptions, setDisplayedOptions] = React.useState<CreationOption[]>(liveOptions);
    React.useEffect(() => {
        if (liveOptions.length > 0) {
            stickyOptionsRef.current = liveOptions;
            setDisplayedOptions(liveOptions);
            return;
        }
        if (stickyOptionsRef.current.length === 0) {
            setDisplayedOptions([]);
            return;
        }
        setDisplayedOptions(stickyOptionsRef.current);
        const timeout = window.setTimeout(() => {
            if (liveOptions.length === 0) setDisplayedOptions([]);
        }, 450);
        return () => window.clearTimeout(timeout);
    }, [liveOptions]);

    const options = displayedOptions;
    const statOptions = options.filter(opt => STAT_IDS.has(opt.id));
    const actionOptions = options.filter(opt => !STAT_IDS.has(opt.id));
    const isStatStage = accountState.stage === 'stat-editing';
    const title = accountState.stage === 'account-confirmation'
        ? 'New Account'
        : isStatStage ? 'Stat Editing' : 'Create Character';

    const selectOption = (id: string) => {
        triggerHaptic(15);
        executeCommand(id);
    };

    // Free-text prompts in creation (name, password, etc.) need their own input —
    // the generic command bar is hidden in account mode. Placeholder adapts to the
    // current MUME prompt.
    const [creationInput, setCreationInput] = React.useState('');
    const promptText = (accountState.currentPrompt || '').toLowerCase();
    const isPasswordPrompt = promptText.includes('password');
    const inputPlaceholder = promptText.includes('name') ? 'Enter a name…'
        : isPasswordPrompt ? 'Enter a password…'
        : /option|which|choose|select/.test(promptText) ? 'Type a choice, or use the buttons…'
        : 'Type your response…';
    const submitCreationInput = () => {
        const value = creationInput.trim();
        if (!value) return;
        triggerHaptic(15);
        executeCommand(value);
        setCreationInput('');
    };

    const stageRef = React.useRef(accountState.stage);
    stageRef.current = accountState.stage;

    // Stop sending returns once the account prompt has replaced creation.
    const goMainMenu = () => {
        triggerHaptic(15);
        executeCommand('');
        setTimeout(() => {
            if (['character-creation', 'stat-editing'].includes(stageRef.current)) executeCommand('');
        }, 150);
    };

    const adjustStat = (id: string, delta: number, currentValue?: number) => {
        if (currentValue === undefined) return;
        triggerHaptic(10);
        executeCommand(`${id} ${currentValue + delta}`);
    };

    return (
        <div className="cmd-action-panel">
            {isStatStage ? (
                <div
                    className="stat-editor-top-bar"
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: 16,
                        paddingBottom: 12,
                        marginBottom: 4,
                        borderBottom: '1px solid #1e2229',
                        width: '100%'
                    }}
                >
                    <span
                        className="stat-editor-heading"
                        style={{ color: 'var(--ansi-bright-yellow, #ffff00)', fontSize: 14, fontWeight: 600 }}
                    >
                        {title}
                    </span>
                    {accountState.pointsLeft !== undefined && (
                        <span
                            className="stat-editor-points"
                            style={{
                                fontSize: 12,
                                color: accountState.pointsLeft > 0 ? '#4ade80' : '#71717a',
                                fontWeight: accountState.pointsLeft > 0 ? 600 : 400
                            }}
                        >
                            {accountState.pointsLeft} {accountState.pointsLeft === 1 ? 'point' : 'points'} left
                        </span>
                    )}
                </div>
            ) : (
                <AccountHeader title={title} />
            )}
            <div className="creation-options-list">
                {isStatStage ? (
                    <div className="account-stat-editor">
                        <div className="account-stat-list">
                            {statOptions.map(opt => {
                                const currentValue = accountState.stats?.[opt.id];
                                return (
                                    <div key={opt.id} className="stat-editor-row">
                                        <span className="account-stat-label">{STAT_LABELS[opt.id] ?? opt.label}</span>
                                        <div className="account-stat-controls">
                                            <button className="account-stat-step" disabled={currentValue === undefined} onClick={() => adjustStat(opt.id, -1, currentValue)}>-</button>
                                            <span className="account-stat-value">{currentValue ?? '-'}</span>
                                            <button className="account-stat-step" disabled={currentValue === undefined} onClick={() => adjustStat(opt.id, 1, currentValue)}>+</button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {(() => {
                            const doneOpt = actionOptions.find(opt => opt.id.toLowerCase() === 'done' || opt.label.toLowerCase().startsWith('done'));
                            const otherOpts = actionOptions.filter(opt => opt !== doneOpt);
                            const btnBaseStyle: React.CSSProperties = {
                                background: 'transparent',
                                border: 0,
                                padding: '2px 4px',
                                font: 'inherit',
                                fontSize: 12,
                                cursor: 'pointer',
                                color: '#a1a1aa'
                            };
                            return (
                                <div
                                    className="stat-editor-footer"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 16,
                                        paddingTop: 14,
                                        marginTop: 10,
                                        borderTop: '1px solid #1e2229'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                                        <button
                                            type="button"
                                            className="stat-editor-footer-btn"
                                            style={btnBaseStyle}
                                            onClick={() => selectOption('back')}
                                        >
                                            <span style={{ color: '#52525b' }}>[</span>Back<span style={{ color: '#52525b' }}>]</span>
                                        </button>
                                        {otherOpts.map(opt => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                className="stat-editor-footer-btn"
                                                style={btnBaseStyle}
                                                onClick={() => selectOption(opt.id)}
                                            >
                                                <span style={{ color: '#52525b' }}>[</span>{opt.label.split(' ')[0]}<span style={{ color: '#52525b' }}>]</span>
                                            </button>
                                        ))}
                                    </div>
                                    {doneOpt && (
                                        <button
                                            type="button"
                                            className="stat-editor-footer-btn is-primary"
                                            style={{
                                                ...btnBaseStyle,
                                                color: 'var(--ansi-bright-yellow, #ffff00)',
                                                fontWeight: 600
                                            }}
                                            onClick={() => selectOption(doneOpt.id)}
                                        >
                                            <span style={{ color: '#52525b' }}>[</span>{doneOpt.label.split(' ')[0]}<span style={{ color: '#52525b' }}>]</span>
                                        </button>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                ) : (
                    options.map(opt => <CreationOptionButton key={opt.id} option={opt} onSelect={selectOption} />)
                )}
            </div>
            {!isStatStage && (
                <div className="account-form-row account-creation-input-row">
                    <input
                        className="account-input"
                        type={isPasswordPrompt ? 'password' : 'text'}
                        value={creationInput}
                        onChange={e => setCreationInput(e.target.value)}
                        placeholder={inputPlaceholder}
                        onKeyDown={e => { if (e.key === 'Enter') submitCreationInput(); }}
                    />
                    <button className="account-btn account-btn-primary" disabled={!creationInput.trim()} onClick={submitCreationInput}>Enter</button>
                </div>
            )}
            {!isStatStage && accountState.stage !== 'account-confirmation' && (
                <div className="creation-nav-buttons" style={{ display: 'flex', gap: 8, padding: 12 }}>
                    <button className="account-menu-btn no-arrow" onClick={() => selectOption('back')}>Back</button>
                    {!compactMobileNavigation && <>
                        <button className="account-menu-btn no-arrow" onClick={goMainMenu}>Menu</button>
                        <button className="account-menu-btn no-arrow" onClick={() => selectOption('?')}>Help</button>
                    </>}
                </div>
            )}
        </div>
    );
};
