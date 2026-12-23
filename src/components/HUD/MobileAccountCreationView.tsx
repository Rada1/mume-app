/**
 * @file MobileAccountCreationView.tsx
 * @description Account confirmation, character creation, and stat editing surface.
 */

// --- Logic Section ---
import React, { FC } from 'react';
import type { GameContextType } from '../../context/GameContext/types';
import type { AccountState } from '../../types';
import { AccountAnsiLine } from '../Drawers/AccountAnsiLine';
import { AccountCreationPanel } from '../Drawers/AccountCreationPanel';

interface MobileAccountCreationViewProps {
    accountState: AccountState;
    executeCommand: GameContextType['executeCommand'];
    triggerHaptic: GameContextType['triggerHaptic'];
    isCreationStage: boolean;
    isAccountConfirmation: boolean;
    waitingForPrompt: boolean;
}

const SLIDE_DURATION_MS = 260;

type SlideDirection = 'forward' | 'back';

interface ExitingSlide {
    key: string;
    direction: SlideDirection;
    props: MobileAccountCreationViewProps;
}

const CreationSlideContent: FC<MobileAccountCreationViewProps> = ({
    accountState,
    executeCommand,
    triggerHaptic,
    isCreationStage,
    isAccountConfirmation,
    waitingForPrompt
}) => {
    const creationContextLines = (accountState.creationPrompt?.description ?? '').split('\n');
    const creationContextAnsiLines = accountState.creationPrompt?.descriptionAnsiLines ?? creationContextLines;
    const creationContext = creationContextLines
        .filter((line, index) => line.trim() !== accountState.creationPrompt?.title.trim()
            && line.trim() !== accountState.creationPrompt?.sectionTitle?.trim()
            && Boolean(line.trim())
            && Boolean(creationContextAnsiLines[index] ?? line))
        .join('\n')
        .trim();
    const trimmedTitle = accountState.creationPrompt?.title.trim();
    const trimmedSection = accountState.creationPrompt?.sectionTitle?.trim();
    const visibleCreationContextLines = (() => {
        const rows = creationContextLines
            .map((line, index) => ({ line, ansiLine: creationContextAnsiLines[index] ?? line }))
            .filter(({ line }) => !line.trim() || (line.trim() !== trimmedTitle && line.trim() !== trimmedSection));
        while (rows.length && !rows[0].line.trim()) rows.shift();
        while (rows.length && !rows[rows.length - 1].line.trim()) rows.pop();
        return rows;
    })();
    type ContextItem = { kind: 'spacer' | 'bullet' | 'block' | 'prose'; ansiLine: string; isStat?: boolean };
    const contextItems: ContextItem[] = [];
    visibleCreationContextLines.forEach(({ line, ansiLine }) => {
        const last = contextItems[contextItems.length - 1];
        if (!line.trim()) { contextItems.push({ kind: 'spacer', ansiLine: '' }); return; }
        const isStat = /(?:^|\s)(?:str|int|wis|dex|con|wil|per)\s*[:=]\s*\d/i.test(line);
        if (isStat || /^-{3,}$/.test(line.trim())) { contextItems.push({ kind: 'block', ansiLine, isStat }); return; }
        if (/^\s*\*\s+/.test(line)) { contextItems.push({ kind: 'bullet', ansiLine: ansiLine.trim() }); return; }
        if (last?.kind === 'bullet') { last.ansiLine = `${last.ansiLine} ${ansiLine.trim()}`; return; }
        contextItems.push({ kind: 'prose', ansiLine: ansiLine.trim() });
    });
    const isCharacterSummary = /^your character$/i.test(accountState.creationPrompt?.sectionTitle?.trim() ?? '');
    const statLabels: Record<string, string> = {
        str: 'Strength', int: 'Intelligence', wis: 'Wisdom', dex: 'Dexterity',
        con: 'Constitution', wil: 'Willpower', per: 'Perception'
    };
    const parsedStatContext = accountState.creationPrompt?.title.toLowerCase().includes('stat')
        ? Object.entries(accountState.stats ?? {})
            .map(([key, value]) => `${statLabels[key] ?? key}: ${value}`)
            .join('  ·  ')
        : '';
    const hasStatValuesInContext = /(?:strength|str|intelligence|int|wisdom|wis|dexterity|dex|constitution|con|willpower|wil|perception|per)\s*[:=]?\s*\d+/i.test(creationContext);
    const creationContextWithStats = parsedStatContext && !hasStatValuesInContext
        ? [creationContext, parsedStatContext].filter(Boolean).join('\n')
        : creationContext;

    return (
        <div className={`mobile-account-create${accountState.stage === 'stat-editing' ? ' is-stat-editing' : ''}${visibleCreationContextLines.length || isAccountConfirmation ? ' has-context' : ''}`}>
            <div className="mobile-account-create-overview">
                {isAccountConfirmation && (
                    <div className="mobile-account-create-context" aria-label="Welcome to MUME account information">
                        <AccountAnsiLine line="Welcome to MUME!" className="mobile-account-context-line" />
                        <AccountAnsiLine line="" className="mobile-account-context-line" />
                        <AccountAnsiLine line="Your first step here is to create an ACCOUNT." className="mobile-account-context-line" />
                        <AccountAnsiLine line="" className="mobile-account-context-line" />
                        <AccountAnsiLine line="MUME characters are organized into accounts. You can only have one account, and it cannot be shared with other players. You can create as many characters as you like, but they must all belong to this account." className="mobile-account-context-line" />
                    </div>
                )}
                {(accountState.creationPrompt?.sectionTitle || creationContextWithStats) && (
                    <div className="mobile-account-create-context" aria-label="Creation context">
                        {accountState.creationPrompt?.sectionTitle && (
                            <AccountAnsiLine
                                line={accountState.creationPrompt.sectionTitleAnsi ?? accountState.creationPrompt.sectionTitle}
                                className="mobile-account-context-line mobile-account-context-heading"
                            />
                        )}
                        {contextItems.map((item, index) => {
                            const key = `${index}-${item.ansiLine}`;
                            if (item.kind === 'spacer') return <div key={key} className="mobile-account-context-spacer" aria-hidden="true" />;
                            if (isCharacterSummary) return <AccountAnsiLine key={key} line={item.ansiLine} className="mobile-account-context-line mobile-account-context-pre" />;
                            if (item.kind === 'bullet') return <AccountAnsiLine key={key} line={item.ansiLine} className="mobile-account-context-line mobile-account-context-bullet" />;
                            if (item.kind === 'block') return <AccountAnsiLine key={key} line={item.ansiLine} className={item.isStat ? 'mobile-account-context-stats' : 'mobile-account-context-line'} />;
                            return <React.Fragment key={key}><AccountAnsiLine inline line={item.ansiLine} className="mobile-account-context-prose" />{' '}</React.Fragment>;
                        })}
                        {parsedStatContext && !hasStatValuesInContext && <div className="mobile-account-context-line">{parsedStatContext}</div>}
                    </div>
                )}
                {accountState.stage !== 'stat-editing' && accountState.creationPrompt?.title && (
                    <AccountAnsiLine
                        line={accountState.creationPrompt.titleAnsi ?? accountState.creationPrompt.title}
                        className="mobile-account-create-prompt"
                    />
                )}
                {isAccountConfirmation && accountState.currentPrompt && (
                    <AccountAnsiLine line={accountState.currentPrompt} className="mobile-account-create-prompt" />
                )}
            </div>
            {waitingForPrompt ? (
                <div className="mobile-account-empty">Waiting for creation prompt…</div>
            ) : (
                <AccountCreationPanel
                    accountState={accountState}
                    executeCommand={executeCommand}
                    triggerHaptic={triggerHaptic}
                    compactMobileNavigation={isCreationStage}
                />
            )}
        </div>
    );
};

export const MobileAccountCreationView: FC<MobileAccountCreationViewProps> = (props) => {
    const { accountState, executeCommand, isAccountConfirmation } = props;
    const directionRef = React.useRef<SlideDirection>('forward');
    const handleExecuteCommand = React.useCallback((...args: Parameters<GameContextType['executeCommand']>) => {
        directionRef.current = args[0].trim().toLowerCase() === 'back' ? 'back' : 'forward';
        return executeCommand(...args);
    }, [executeCommand]);

    const slideKey = `${accountState.stage}:${accountState.creationPrompt?.sectionTitle ?? ''}:${accountState.creationPrompt?.title ?? ''}:${isAccountConfirmation ? (accountState.currentPrompt ?? '') : ''}`;
    const currentSlideProps: MobileAccountCreationViewProps = { ...props, executeCommand: handleExecuteCommand };
    const lastSlideRef = React.useRef<{ key: string; props: MobileAccountCreationViewProps }>({ key: slideKey, props: currentSlideProps });
    const exitTimerRef = React.useRef<number | null>(null);
    const [exitingSlide, setExitingSlide] = React.useState<ExitingSlide | null>(null);

    React.useLayoutEffect(() => {
        if (lastSlideRef.current.key !== slideKey) {
            if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
            setExitingSlide({
                key: lastSlideRef.current.key,
                direction: directionRef.current,
                props: lastSlideRef.current.props
            });
            exitTimerRef.current = window.setTimeout(() => {
                exitTimerRef.current = null;
                setExitingSlide(null);
            }, SLIDE_DURATION_MS);
        }
        lastSlideRef.current = { key: slideKey, props: currentSlideProps };
    });

    React.useEffect(() => () => {
        if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    }, []);

    return (
        <div className="mobile-account-create-stage">
            {exitingSlide && (
                <div
                    key={`exit-${exitingSlide.key}`}
                    className={`mobile-account-create-pane is-exiting is-${exitingSlide.direction}`}
                    aria-hidden="true"
                >
                    <CreationSlideContent {...exitingSlide.props} />
                </div>
            )}
            <div
                key={slideKey}
                className={`mobile-account-create-pane${exitingSlide ? ` is-entering is-${exitingSlide.direction}` : ''}`}
            >
                <CreationSlideContent {...currentSlideProps} />
            </div>
        </div>
    );
};
