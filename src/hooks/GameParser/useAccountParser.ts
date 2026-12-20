/**
 * @file useAccountParser.ts
 * @description Specialized hook for parsing MUME account-level output, including login,
 * character selection, and account menu navigation. Optimized for "Pure Terminal" interaction.
 */

import { useCallback, useRef } from 'react';
import { gmcpBus } from '../../events/gmcpBus';
import { useUIStore } from '../../stores/useUIStore';
import { useModeStore } from '../../stores/useModeStore';
import { escapeHtml, sanitizeMumeHtml } from '../../utils/securityUtils';
import { ansiConvert } from '../../utils/ansi';
import { appendCreationContextAnsiLine, appendCreationContextLine } from '../../utils/accountCreationContext';
import { isAccountLoginErrorLine } from '../../utils/accountLoginPrompt';
import { isImmediatelyPlayableCharacter, parseAccountCharacterRow } from './accountCharacterListParser';
import { buildAccountCharacterLineHtml } from './accountCharacterListHtml';
import { parseCharacterLoginNotice } from '../../utils/accountCharacterLoginNotice';
import { accountCaptureQueue } from '../../services/command/accountCaptureQueue';

// --- Logic Section: Types ---

interface UseAccountParserProps {
    accountState: import('../../types').AccountState;
    setAccountState: React.Dispatch<React.SetStateAction<import('../../types').AccountState>>;
    accountStageRef: React.MutableRefObject<import('../../types').AccountStage>;
    gameState: import('../../types').GameState;
    setGameState: React.Dispatch<React.SetStateAction<import('../../types').GameState>>;
    sendCommand: (cmd: string) => void;
    executeCommandRef: React.MutableRefObject<((cmd: string, silent?: boolean, isSystem?: boolean, isHistorical?: boolean, fromDrawer?: boolean) => void) | undefined>;
    isMobile?: boolean;
    addDiagnosticLog?: (msg: string) => void;
    addMessage?: (type: import('../../types').MessageType, text: string, isCombat?: boolean, mid?: string, isRoomName?: boolean, precalculated?: { textOnly: string; lower: string; html?: string }) => void;
    setMessages?: React.Dispatch<React.SetStateAction<import('../../types').Message[]>>;
    clearLog?: () => void;
    setIsPasswordMode: (val: boolean) => void;
    captureStage: React.MutableRefObject<string>;
    rememberLogin?: boolean;
    loginName?: string;
    loginPassword?: string;
    setInput?: (val: string) => void;
}

// --- Logic Section: Hook Implementation ---

export function useAccountParser({ accountState, setAccountState, accountStageRef, gameState, setGameState, sendCommand, executeCommandRef, isMobile, addDiagnosticLog, addMessage, setMessages, clearLog, setIsPasswordMode, captureStage, rememberLogin, loginName, loginPassword, setInput }: UseAccountParserProps) {
    // Use Refs to keep parseAccountLine stable and avoid re-render loops
    const gameStateRef = useRef(gameState);
    gameStateRef.current = gameState;
    const charsRef = useRef(accountState.characters);
    charsRef.current = accountState.characters;
    const isMobileRef = useRef(isMobile);
    isMobileRef.current = isMobile;
    const rememberLoginRef = useRef(rememberLogin);
    rememberLoginRef.current = rememberLogin;
    const loginNameRef = useRef(loginName);
    loginNameRef.current = loginName;
    const loginPasswordRef = useRef(loginPassword);
    loginPasswordRef.current = loginPassword;
    const setInputRef = useRef(setInput);
    setInputRef.current = setInput;

    // --- State for Automated Gathering ---
    const isSilentListingRef = useRef(false);
    const characterListDirtyRef = useRef(false);
    const pendingCreatedCharacterNameRef = useRef<string | null>(null);
    const hasSentGameEntrySetupRef = useRef(false);
    const isCreatingAccountRef = useRef(Boolean(accountState.isCreatingAccount));
    isCreatingAccountRef.current = Boolean(accountState.isCreatingAccount);
    const hasLoginErrorRef = useRef(Boolean(accountState.loginError));
    hasLoginErrorRef.current = Boolean(accountState.loginError);

    // --- Char Data Capture (info/practice/link/lag/time in account mode) ---
    const charCaptureModeRef = useRef<'info' | 'practice' | 'link' | 'lag' | 'time' | null>(null);
    const charCaptureLinesRef = useRef<string[]>([]);
    const prevCharCaptureModeRef = useRef<'info' | 'practice' | 'link' | 'lag' | 'time' | null>(null);

    // Sync charCapture from accountState prop → ref (runs every render, stable)
    charCaptureModeRef.current = accountState.charCapture?.type ?? null;
    // When the capture type changes, reset the line buffer so old lines don't bleed in
    if (prevCharCaptureModeRef.current !== charCaptureModeRef.current) {
        if (charCaptureModeRef.current !== null) {
            charCaptureLinesRef.current = [];
        }
        prevCharCaptureModeRef.current = charCaptureModeRef.current;
    }

    const parseAccountLine = useCallback((line: string, isPrompt: boolean = false): boolean => {
        const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');
        const trimmedLine = cleanLine.trim();
        if (accountStageRef.current === 'character-creation' || accountStageRef.current === 'stat-editing') {
            characterListDirtyRef.current = true;
        }

        if (!trimmedLine) {
            if (accountStageRef.current === 'character-creation') {
                setAccountState(prev => {
                    const currentPrompt = prev.creationPrompt;
                    if (!currentPrompt) return prev;
                    const description = appendCreationContextLine(currentPrompt.description, '');
                    if (description === currentPrompt.description) return prev;
                    const descriptionAnsiLines = appendCreationContextAnsiLine(
                        currentPrompt.description, description, currentPrompt.descriptionAnsiLines ?? [], ''
                    );
                    return { ...prev, creationPrompt: { ...currentPrompt, description, descriptionAnsiLines } };
                });
            }            if (isSilentListingRef.current) return true;
            // Surgically suppress empty lines ONLY during stat editing to prevent layout 'shifting'.
            // For all other account stages, preserve them to maintain intended terminal spacing.
            return accountStageRef.current === 'stat-editing';
        }

        // Entry restrictions are feedback, not rows in a character listing.
        const characterLoginNotice = accountStageRef.current === 'account-menu'
            ? parseCharacterLoginNotice(trimmedLine) : undefined;
        if (characterLoginNotice) {
            setAccountState(prev => ({ ...prev, characterLoginNotice,
                characters: prev.characters.filter(character => !parseCharacterLoginNotice(character.rawLine || '')) }));
            addMessage?.('error', trimmedLine, false, undefined, false,
                { textOnly: trimmedLine, lower: trimmedLine.toLowerCase() });
            return true;
        }

        const isGameEntryNotice = trimmedLine.includes('Welcome to the land of Middle-earth')
            || trimmedLine.toLowerCase().includes('reconnecting');
        if (!isGameEntryNotice && accountStageRef.current === 'account-menu' && accountCaptureQueue.consume(line, sendCommand)) return true;

        // Capture the initial allegiance rows even when an earlier prompt was missed
        // or a React render has temporarily synchronized a stale account stage.
        const numberedCreationOption = trimmedLine.match(/^\s*\((\d{1,3})\)\s+(.+)$/);
        if (gameStateRef.current === 'account' && numberedCreationOption
            && accountStageRef.current !== 'stat-editing') {
            characterListDirtyRef.current = true;
            const [, id, label] = numberedCreationOption;
            const createOptionMatch = label.trim().match(/^Create\s+([^\s]+)/i);
            if (createOptionMatch) pendingCreatedCharacterNameRef.current = createOptionMatch[1];
            accountStageRef.current = 'character-creation';
            setAccountState(prev => {
                const prompt = prev.creationPrompt ?? { title: '', description: '', options: [] };
                const created = createOptionMatch ? { lastCreatedCharacterName: createOptionMatch[1] } : {};
                if (prompt.options.some(option => option.id === id)) {
                    return prev.stage === 'character-creation' ? { ...prev, ...created } : { ...prev, ...created, stage: 'character-creation' };
                }
                return {
                    ...prev,
                    ...created,
                    stage: 'character-creation',
                    currentPrompt: undefined,
                    creationPrompt: { ...prompt, options: [...prompt.options, { id, label: label.trim() }] }
                };
            });
            const lineHtml = sanitizeMumeHtml(
                `<span class="inline-btn account-menu-cmd creation-choice-inline" data-context="${escapeHtml(id)}">${ansiConvert.toHtml(line)}</span>`
            );
            addMessage?.('account-menu-item', trimmedLine, false, undefined, false, { textOnly: trimmedLine, lower: trimmedLine.toLowerCase(), html: lineHtml });
            return true;
        }

        // Keep the game's section heading separate from the rolling context and
        // prompt title, since the final choice prompt replaces the title.
        const isCreationSectionHeading = /^(?:choose your\b|your character$)/i.test(trimmedLine);
        if (gameStateRef.current === 'account' && isCreationSectionHeading) {
            accountStageRef.current = 'character-creation';
            setAccountState(prev => ({
                ...prev,
                stage: 'character-creation',
                currentPrompt: undefined,
                creationPrompt: {
                    ...(prev.creationPrompt ?? { title: '', description: '', options: [] }),
                    sectionTitle: trimmedLine,
                    sectionTitleAnsi: line
                }
            }));
        }

        // Sync silent listing ref with state
        if (accountState.isGathering) {
            isSilentListingRef.current = true;
        }

        // --- Silent Listing Mode Fast-Path ---
        if (isSilentListingRef.current && !isGameEntryNotice) {
            // 1. Detect Paginator (needs auto-advance)
            const isPaginator = trimmedLine.includes('Return: continue') ||
                                trimmedLine.includes('*** [Hit Return') ||
                                (trimmedLine.startsWith('***') && trimmedLine.toLowerCase().includes('continue')) ||
                                (trimmedLine.includes('(') && trimmedLine.includes('%)') && trimmedLine.includes('continue'));
            if (isPaginator) {
                queueMicrotask(() => sendCommand(''));
                return true;
            }

            // 2. Detect Ending Prompt Account>
            if (trimmedLine.endsWith('Account>') || trimmedLine === 'Account>') {
                console.log('[AccountParser] Silent listing finished');
                isSilentListingRef.current = false;
                setAccountState(prev => ({ 
                    ...prev, 
                    isGathering: false, 
                    stage: 'account-menu',
                    currentPrompt: undefined,
                    creationPrompt: undefined,
                    pointsLeft: undefined,
                    stats: undefined
                }));
                setGameState('account');
                captureStage.current = 'none';
                setIsPasswordMode(false);
                return true;
            }

            // 3. Detect Character Entries (to populate characters array in state)
            const isSelectStage = accountStageRef.current === 'account-menu';
            const character = isSelectStage ? parseAccountCharacterRow(cleanLine) : null;
            if (character) {
                setAccountState(prev => {
                    const charKey = character.name.toLowerCase();
                    const isNewlyCreated = Boolean(prev.lastCreatedCharacterName) && charKey === prev.lastCreatedCharacterName!.toLowerCase();
                    const shouldSelect = isNewlyCreated || (!prev.selectedCharacter && isImmediatelyPlayableCharacter(character));
                    const isSelectedUpdate = !shouldSelect && prev.selectedCharacter?.name.toLowerCase() === charKey;
                    const exists = prev.characters.some(c => c.name.toLowerCase() === charKey);
                    return {
                        ...prev,
                        characters: exists
                            ? prev.characters.map(c => c.name.toLowerCase() === charKey ? character : c)
                            : [...prev.characters, character],
                        ...(shouldSelect
                            ? { selectedCharacter: character, charSelectTab: null, charInfoLines: [], charPracticeLines: [] }
                            : isSelectedUpdate
                                ? { selectedCharacter: character }
                                : {}),
                        ...(isNewlyCreated ? { lastCreatedCharacterName: undefined } : {})
                    };
                });
                return true;
            }

            // Suppress every other line during silent listing from both screen logging and side-effects
            return true;
        }

        // --- 0. Global Prompt Detection: Account> ---
        // If we see this, we are ALWAYS at the main account menu.
        // We use endsWith to catch cases where the prompt might follow some text without a newline.
        if (trimmedLine.endsWith('Account>') || trimmedLine === 'Account>') {
            console.log('[AccountParser] Main Account Menu detected');
            if (accountStageRef.current === 'login') setInputRef.current?.('');
            accountStageRef.current = 'account-menu';

            // Commit any active char data capture (info/practice response finished)
            if (charCaptureModeRef.current) {
                const captureType = charCaptureModeRef.current;
                const capturedLines = [...charCaptureLinesRef.current];
                charCaptureLinesRef.current = [];
                setAccountState(prev => ({
                    ...prev,
                    stage: 'account-menu',
                    currentPrompt: undefined,
                    creationPrompt: undefined,
                    isGathering: false,
                    pointsLeft: undefined,
                    stats: undefined,
                    charCapture: null,
                    ...(captureType === 'info' ? { charInfoLines: capturedLines }
                        : captureType === 'link' ? { linkLines: capturedLines }
                        : captureType === 'lag' ? { lagLines: capturedLines }
                        : captureType === 'time' ? { timeLines: capturedLines }
                        : { charPracticeLines: capturedLines })
                }));
            } else {
                setAccountState(prev => ({
                    ...prev,
                    stage: 'account-menu',
                    currentPrompt: undefined,
                    creationPrompt: undefined,
                    isGathering: false,
                    pointsLeft: undefined,
                    stats: undefined
                }));
            }

            captureStage.current = 'none';
            setIsPasswordMode(false);
            setGameState('account');

            if (isMobileRef.current || characterListDirtyRef.current) {
                if (charsRef.current.length === 0 || characterListDirtyRef.current) {
                    characterListDirtyRef.current = false;
                    isSilentListingRef.current = true;
                    const createdName = pendingCreatedCharacterNameRef.current;
                    pendingCreatedCharacterNameRef.current = null;
                    setAccountState(prev => ({ ...prev, selectedMenuCommand: 'play', characters: [], selectedCharacter: null, charSelectTab: null, isGathering: true, lastCreatedCharacterName: createdName ?? prev.lastCreatedCharacterName }));
                    setTimeout(() => {
                        if (isSilentListingRef.current && accountStageRef.current === 'account-menu') executeCommandRef.current?.('list', true);
                    }, 50);
                } else {
                    isSilentListingRef.current = false;
                    setAccountState(prev => ({ ...prev, selectedMenuCommand: prev.selectedMenuCommand || 'play' }));
                }
            } else {
                isSilentListingRef.current = false;
            }

            return true;
        }

        // Fire login setup commands regardless of current game state (handles reconnects too)
        if (isGameEntryNotice) {
            accountCaptureQueue.reset();
            console.log('[AccountParser] Login detected via welcome line');
            pendingCreatedCharacterNameRef.current = null;
            isSilentListingRef.current = false;
            setInputRef.current?.('');
            accountStageRef.current = 'none';
            useModeStore.getState().stopSpectate();
            setGameState('playing');
            isCreatingAccountRef.current = false;
            hasLoginErrorRef.current = false;
            setAccountState(prev => ({
                ...prev,
                stage: 'none',
                currentPrompt: undefined,
                loginError: undefined,
                characterLoginNotice: undefined,
                isCreatingAccount: false,
                creationPrompt: undefined,
                selectedMenuCommand: null,
                selectedCharacter: null,
                charSelectTab: null,
                charCapture: null,
                lastCreatedCharacterName: undefined,
                isGathering: false
            }));
            useUIStore.getState().setUI({ drawer: !isMobileRef.current ? 'status' : 'none', isDrawerPeeking: false, mapExpanded: true });
            setIsPasswordMode(false);
            gmcpBus.emit('Session.Start', { characterName: 'Player' });

            if (!hasSentGameEntrySetupRef.current) {
                hasSentGameEntrySetupRef.current = true;
                executeCommandRef.current?.('change xml on', true, true, true, false);
                executeCommandRef.current?.('change editor external', true, true, true, false);
            }

            return false;
        }

        // During gameplay, skip all account parsing except detecting return to Account>
        if ((gameStateRef.current as string) === 'playing') {
            if (trimmedLine.endsWith('Account>') || trimmedLine === 'Account>') {
                hasSentGameEntrySetupRef.current = false;
                setGameState('account');
                setAccountState(prev => ({ 
                    ...prev, 
                    stage: 'account-menu', 
                    currentPrompt: undefined,
                    creationPrompt: undefined,
                    pointsLeft: undefined,
                    stats: undefined
                }));
                captureStage.current = 'none';
                setIsPasswordMode(false);
                return true;
            }
            return false;
        }

        // --- Char Data Capture: intercept info/practice response lines ---
        // Active between sending `info <name>`/`practice <name>` and the next Account> prompt.
        if (charCaptureModeRef.current && !isPrompt) {
            charCaptureLinesRef.current.push(line);
            return true;
        }

        // 1. Detect Login Prompts
        const lowerLine = trimmedLine.toLowerCase();
        const isNamePrompt = lowerLine.includes('by what name do you wish') || lowerLine.includes('enter new account name:');
        const isPasswordPrompt = lowerLine.includes('password:') || lowerLine.includes('passphrase:') || lowerLine.includes('verify:');

        if (isNamePrompt || isPasswordPrompt || isPrompt) {
            // Check if the trimmed line matches known prompts even if isPrompt is false (e.g. text line that is a prompt)
            const activePrompt = isNamePrompt || (isPrompt && (lowerLine.includes('by what name') || lowerLine.includes('enter new account name')));
            const activePassPrompt = isPasswordPrompt || (isPrompt && (lowerLine.includes('password') || lowerLine.includes('passphrase') || lowerLine.includes('verify')));

            if (activePrompt || activePassPrompt) {
                if (activePrompt) accountCaptureQueue.reset();
                if (activePrompt || gameStateRef.current !== 'playing') {
                    console.log(`[AccountParser] Detected prompt: ${activePrompt ? 'Name' : 'Password'}. Switching to account state.`);
                    setGameState('account');

                    let promptText = lowerLine.includes('account password') ? "Account Password:" : (trimmedLine || "Password:");
                    const isExistingLoginName = lowerLine.includes('by what name');
                    const isNewAccountName = lowerLine.includes('enter new account name');
                    const isVerifyPrompt = lowerLine.includes('verify:') || (isPrompt && lowerLine.includes('verify'));
                    if (activePrompt) promptText = "By what name do you wish to be known?";
                    if (isNewAccountName) promptText = "Enter new account name:";
                    if (isVerifyPrompt) promptText = "Verify:";

                    if (isExistingLoginName) {
                        isCreatingAccountRef.current = false;
                    } else if (isNewAccountName || isVerifyPrompt) {
                        isCreatingAccountRef.current = true;
                    }
                    const isCreatingAccount = isCreatingAccountRef.current;

                    setAccountState(prev => ({
                        ...prev,
                        stage: 'login',
                        currentPrompt: promptText,
                        promptSeq: (prev.promptSeq ?? 0) + 1,
                        isCreatingAccount
                    }));
                    captureStage.current = 'none';
                    hasSentGameEntrySetupRef.current = false;

                    accountStageRef.current = 'login';
                    if (activePassPrompt) {
                        setIsPasswordMode(true);
                        if (isMobileRef.current) { setInputRef.current?.(''); }
                        else if (isCreatingAccount || hasLoginErrorRef.current) {
                            setInputRef.current?.('');
                        } else if (rememberLoginRef.current && loginPasswordRef.current) {
                            setInputRef.current?.(loginPasswordRef.current!);
                        }
                    } else if (activePrompt) {
                        setIsPasswordMode(false);
                        if (isMobileRef.current) { setInputRef.current?.(''); }
                        else if (isCreatingAccount || hasLoginErrorRef.current) {
                            setInputRef.current?.('');
                        } else if (rememberLoginRef.current && loginNameRef.current) {
                            setInputRef.current?.(loginNameRef.current!);
                        }
                    }

                    // Do not inject a specialized account-prompt message here.
                    // Instead, let the original line fall through so it appears
                    // exactly where the game sends it in the terminal stream.
                }
            }
        }

        // Capture server login/registration feedback & error text so mobile login cards always show it.
        if (
            accountStageRef.current === 'login' &&
            !isPrompt &&
            !isNamePrompt &&
            !isPasswordPrompt &&
            isAccountLoginErrorLine(trimmedLine)
        ) {
            hasLoginErrorRef.current = true;
            setAccountState(prev => ({
                ...prev,
                loginError: prev.loginError && prev.loginError !== trimmedLine
                    ? `${prev.loginError} ${trimmedLine}`.slice(-260)
                    : trimmedLine
            }));
        }

        // --- Paginator Auto-Advance (silent listing only) ---
        // Manual `list` commands keep the pager prompt visible so the user can
        // continue, go back, or quit it from the command input.
        const isPaginator = trimmedLine.includes('Return: continue') ||
                            trimmedLine.includes('*** [Hit Return') ||
                            (trimmedLine.startsWith('***') && trimmedLine.toLowerCase().includes('continue')) ||
                            (trimmedLine.includes('(') && trimmedLine.includes('%)') && trimmedLine.includes('continue'));

        if (isPaginator) {
            if (isSilentListingRef.current || accountState.isGathering) {
                // Use queueMicrotask so the current parse cycle and React state updates
                // fully commit before the server receives our newline and floods us with
                // the next page.
                queueMicrotask(() => sendCommand(''));
                return true;
            }

            // Keep manual pager prompts in the visible account log. Returning false
            // lets the normal input send Return, b, or q to the server pager.
            return false;
        }

        // --- Silent Listing Suppression ---
        if (isSilentListingRef.current) {
            if (trimmedLine === 'Account>') {
                isSilentListingRef.current = false;
                setAccountState(prev => ({ ...prev, isGathering: false, stage: 'account-menu' }));
            }
        }

        const shouldSuppress = isSilentListingRef.current;

        // --- 0. Detect Stat Edit Trigger ---
        if ((trimmedLine.includes('Please specify an ability') && trimmedLine.includes('(str, int, etc.)')) ||
            (trimmedLine.includes('Enter ability') && trimmedLine.includes('"R" (reset)'))) {
            accountStageRef.current = 'stat-editing';
            
            const statOptions = [
                { id: 'str', label: 'Strength' },
                { id: 'int', label: 'Intelligence' },
                { id: 'wis', label: 'Wisdom' },
                { id: 'dex', label: 'Dexterity' },
                { id: 'con', label: 'Constitution' },
                { id: 'wil', label: 'Willpower' },
                { id: 'per', label: 'Perception' },
                { id: 'R', label: 'Reset (R)' },
                { id: 'Q', label: 'Done (Q)' }
            ];

            setAccountState(prev => ({ 
                ...prev, 
                stage: 'stat-editing', 
                currentPrompt: undefined,
                creationPrompt: {
                    title: 'Stat Editing',
                    description: trimmedLine,
                    descriptionAnsiLines: [line],
                    options: statOptions
                }
            }));
            captureStage.current = 'none';
            setGameState('account');
        }

        // --- 0d. Detect Account Confirmation (New Account Flow) ---
        if (trimmedLine.includes('Do you have another account on MUME')) {
            accountStageRef.current = 'account-confirmation';
            isCreatingAccountRef.current = true;
            setAccountState(prev => ({ 
                ...prev, 
                stage: 'account-confirmation', 
                isCreatingAccount: true,
                currentPrompt: trimmedLine,
                creationPrompt: {
                    title: 'Account Confirmation',
                    description: '',
                    options: [
                        { id: 'y', label: 'Yes' },
                        { id: 'n', label: 'No' }
                    ]
                }
            }));
            captureStage.current = 'none';
            setGameState('account');
        }

        // --- 0a. Detect Character Creation Start ---
        const isCreationChoicePrompt = trimmedLine.includes('Pick a number, "back", "?"');
        const continuesExistingCreationPrompt = isCreationChoicePrompt
            || trimmedLine.includes('Which side will you fight for');
        if (trimmedLine.includes('You must now choose a name for your character') || 
            trimmedLine.includes('Enter a name for your character') ||
            trimmedLine.includes('What name do you wish to have') ||
            trimmedLine.includes('Choose Your Allegiance') ||
            trimmedLine.includes('Which side will you fight for') ||
            isCreationChoicePrompt) {
            accountStageRef.current = 'character-creation';
            isCreatingAccountRef.current = false;
            setAccountState(prev => ({ 
                ...prev, 
                stage: 'character-creation', 
                isCreatingAccount: false,
                currentPrompt: undefined,
                selectedMenuCommand: null,
                creationPrompt: continuesExistingCreationPrompt
                    ? prev.creationPrompt ?? { title: '', description: '', options: [] }
                    : { title: '', description: '', options: [] }
            }));
            captureStage.current = 'none';
            setGameState('account');
        }

        // --- 0b. Detect Character Creation Prompts ---
        const isParenthesizedCreationOption = /^\s*\([\w\d]{1,3}\)\s+/.test(trimmedLine);
        if (gameStateRef.current === 'account' && isParenthesizedCreationOption
            && accountStageRef.current !== 'character-creation'
            && accountStageRef.current !== 'stat-editing') {
            // Treat the game's numbered creation choices as authoritative evidence that
            // creation parsing is active, even if an earlier prompt line was missed.
            accountStageRef.current = 'character-creation';
            setAccountState(prev => ({
                ...prev,
                stage: 'character-creation',
                currentPrompt: undefined,
                creationPrompt: prev.creationPrompt ?? { title: '', description: '', options: [] }
            }));
        }
        const isCreationRelatedStage = ['character-creation', 'stat-editing'].includes(accountStageRef.current);
        if (isCreationRelatedStage) {
            const createdMatch = trimmedLine.match(/^Name:\s+([^\s]+)$/i)
                ?? trimmedLine.match(/^\(\d+\)\s+Create\s+([^\s]+)/i);
            if (createdMatch) {
                pendingCreatedCharacterNameRef.current = createdMatch[1];
                setAccountState(prev => prev.lastCreatedCharacterName === createdMatch[1] ? prev : { ...prev, lastCreatedCharacterName: createdMatch[1] });
            }
        }
        
        if (isCreationRelatedStage) {
            setAccountState(prev => {
                const currentPrompt = prev.creationPrompt ?? { title: '', description: '', options: [] };
                const description = appendCreationContextLine(currentPrompt.description, trimmedLine);
                if (description === currentPrompt.description) return prev;
                const descriptionAnsiLines = appendCreationContextAnsiLine(
                    currentPrompt.description,
                    description,
                    currentPrompt.descriptionAnsiLines ?? [],
                    line
                );
                return { ...prev, creationPrompt: { ...currentPrompt, description, descriptionAnsiLines } };
            });

            if (trimmedLine.includes('Do you want to use the default configuration') ||
                trimmedLine.startsWith('Choose Your') ||
                /^your character$/i.test(trimmedLine) ||
                trimmedLine.includes('Compared to other') ||
                trimmedLine.includes('review the following statistics') ||
                trimmedLine.includes('What race do you want to be') ||
                trimmedLine.includes('What sex do you want to be') ||
                trimmedLine.includes('Are you sure you want to be a') ||
                trimmedLine.includes('You will be a') ||
                trimmedLine.includes('Enter a name for your character')) {
                const isStatsIntroduction = trimmedLine.includes('review the following statistics');
                const isConfirmationLine = trimmedLine.includes('You will be a') || trimmedLine.includes('Are you sure you want to be a');
                const isSectionHeading = /^(?:choose your\b|your character$)/i.test(trimmedLine);
                // If coming back from stat-editing, switch stage so options aren't suppressed
                if (accountStageRef.current === 'stat-editing') {
                    accountStageRef.current = 'character-creation';
                    setAccountState(prev => ({
                        ...prev,
                        stage: 'character-creation',
                        pointsLeft: undefined,
                        creationPrompt: {
                            title: isStatsIntroduction || isSectionHeading && !/^choose your\b/i.test(trimmedLine) ? '' : trimmedLine,
                            titleAnsi: isStatsIntroduction ? undefined : line,
                            sectionTitle: isSectionHeading
                                ? trimmedLine : prev.creationPrompt?.sectionTitle,
                            sectionTitleAnsi: isSectionHeading
                                ? line : prev.creationPrompt?.sectionTitleAnsi,
                            description: isStatsIntroduction ? trimmedLine : isConfirmationLine ? (prev.creationPrompt?.description ?? '') : '',
                            descriptionAnsiLines: isStatsIntroduction ? [line] : isConfirmationLine ? (prev.creationPrompt?.descriptionAnsiLines ?? []) : [],
                            options: []
                        }
                    }));
                } else {
                    // A new major question starts a fresh context so prior stages do not bleed forward.
                    setAccountState(prev => ({
                        ...prev,
                        creationPrompt: {
                            title: isStatsIntroduction || isSectionHeading && !/^choose your\b/i.test(trimmedLine) ? '' : trimmedLine,
                            titleAnsi: isStatsIntroduction ? undefined : line,
                            sectionTitle: isSectionHeading
                                ? trimmedLine : prev.creationPrompt?.sectionTitle,
                            sectionTitleAnsi: isSectionHeading
                                ? line : prev.creationPrompt?.sectionTitleAnsi,
                            description: isStatsIntroduction ? trimmedLine : isConfirmationLine ? (prev.creationPrompt?.description ?? '') : '',
                            descriptionAnsiLines: isStatsIntroduction ? [line] : isConfirmationLine ? (prev.creationPrompt?.descriptionAnsiLines ?? []) : [],
                            options: []
                        }
                    }));
                }
            }

            if (trimmedLine.match(/(Str|Int|Wis|Wisdom|Dex|Con|Wil|Will|Per)\s*[:=]\s*(\d+)/i)) {
                const stats: Record<string, number> = {};
                const matches = Array.from(trimmedLine.matchAll(/(Str|Int|Wis|Wisdom|Dex|Con|Wil|Will|Per)\s*[:=]\s*(\d+)/gi));
                for (const match of matches) {
                    const key = match[1].toLowerCase();
                    const canonicalKey = key.startsWith('wis') ? 'wis' : key.startsWith('wil') ? 'wil' : key;
                    stats[canonicalKey] = parseInt(match[2]);
                }
                if (Object.keys(stats).length > 0) {
                    setAccountState(prev => ({ ...prev, stats: { ...(prev.stats || {}), ...stats } }));
                    // Mobile keeps the creation surface compact; desktop keeps the raw log visible.
                    if (accountStageRef.current === 'stat-editing' && isMobileRef.current) return true;
                }
            }

            if (trimmedLine.includes('point left') || trimmedLine.includes('points left')) {
                const match = trimmedLine.match(/(\d+)\s+point[s]?\s+left/i);
                if (match) {
                    const points = parseInt(match[1]);
                    setAccountState(prev => ({ ...prev, pointsLeft: points }));
                    // If we see points, we are definitely in stat-editing
                    if (accountStageRef.current !== 'stat-editing') {
                        accountStageRef.current = 'stat-editing';
                        setAccountState(prev => ({ ...prev, stage: 'stat-editing' }));
                    }
                    return isMobileRef.current;
                }
            }

            if (trimmedLine.includes('will you be') || trimmedLine.includes('Pick a number') || trimmedLine.includes('Select an option') || /^option\s*,\s*["']?back["']?/i.test(trimmedLine) || trimmedLine.includes('Compared to other') || (trimmedLine.includes('?') && trimmedLine.length < 100)) {
                setAccountState(prev => {
                    if (prev.creationPrompt?.title === trimmedLine) return prev;
                    const previousContext = prev.creationPrompt?.description?.trim();
                    const contextLines = (previousContext ?? '').split('\n');
                    const previousLine = contextLines.at(-2) ?? '';
                    if (/^[a-z]/.test(trimmedLine) && contextLines.at(-1) === trimmedLine
                        && previousLine && !/[.!?:>]\s*$/.test(previousLine)) return prev;
                    const previousTitle = prev.creationPrompt?.title?.trim();
                    const previousAnsiLines = prev.creationPrompt?.descriptionAnsiLines ?? [];
                    const shouldKeepPreviousTitle = Boolean(previousTitle && previousTitle !== trimmedLine
                        && previousTitle !== prev.creationPrompt?.sectionTitle
                        && !(previousContext ?? '').split('\n').includes(previousTitle));
                    const contextWithPreviousTitle = shouldKeepPreviousTitle
                        ? appendCreationContextLine(previousContext ?? '', previousTitle ?? '')
                        : previousContext ?? '';
                    const contextAnsiLines = shouldKeepPreviousTitle
                        ? appendCreationContextAnsiLine(
                            previousContext ?? '',
                            contextWithPreviousTitle,
                            previousAnsiLines,
                            prev.creationPrompt?.titleAnsi ?? previousTitle ?? ''
                        )
                        : previousAnsiLines;
                    return {
                        ...prev,
                        creationPrompt: {
                            options: prev.creationPrompt?.options || [],
                            title: trimmedLine,
                            titleAnsi: line,
                            sectionTitle: prev.creationPrompt?.sectionTitle,
                            sectionTitleAnsi: prev.creationPrompt?.sectionTitleAnsi,
                            description: contextWithPreviousTitle,
                            descriptionAnsiLines: contextAnsiLines
                        }
                    };
                });
            }

            // Capture numbered and lettered options like (1) Description, 1) Description, or (a) Option.
            // Also handle options that might not start the line but follow a prompt
            // Only match 1-3 character options (like (1), (a), (10), (str)) to avoid matching long flavor text like "(The man...)"
            // Also ensure it doesn't look like a full parenthesized sentence (starting with '(' and ending with ')')
            const optionMatch = trimmedLine.match(/^\s*\(?([\w\d]{1,3})\)\s+([^(\[]+)/) ||
                               trimmedLine.match(/\(([\w\d]{1,3})\)\s+([^(\[]+)/);
            
            if (optionMatch && accountStageRef.current !== 'stat-editing') {
                const id = optionMatch[1];
                const label = optionMatch[2].trim();
                
                // Heuristic: If it starts and ends with parentheses, it's likely flavor text, not a menu option.
                // MUME menu options like "(1) Choice" or "(str) Stat" don't end with a closing parenthesis for the whole line.
                const isFlavorText = trimmedLine.startsWith('(') && trimmedLine.endsWith(')');
                const isLikelyOption = !isFlavorText && id.length <= 3 && label.length > 0 && !label.includes(':') && !label.includes('points left');
                
                if (isLikelyOption) {
                    setAccountState(prev => {
                        const currentPrompt = prev.creationPrompt || { title: '', description: '', options: [] };
                        const existingOptions = currentPrompt.options || [];
                        if (existingOptions.some(o => o.id === id)) return prev;
                        
                        return {
                            ...prev,
                            creationPrompt: {
                                ...currentPrompt,
                                options: [...existingOptions, { id, label }]
                            }
                        };
                    });
                    // Render as a tappable inline button that sends the option ID
                    const lineHtml = sanitizeMumeHtml(
                        `<span class="inline-btn account-menu-cmd creation-choice-inline" data-context="${escapeHtml(id)}">${ansiConvert.toHtml(line)}</span>`
                    );
                    addMessage?.('account-menu-item', trimmedLine, false, undefined, false, { textOnly: trimmedLine, lower: trimmedLine.toLowerCase(), html: lineHtml });
                    return true;
                }
            }
        }

        if (trimmedLine.includes('review the following statistics') || trimmedLine.includes('provided values, as stats have a major impact')) {
            accountStageRef.current = 'character-creation';
            setAccountState(prev => ({ ...prev, stage: 'character-creation', currentPrompt: undefined }));
        }

        const isSelectionLine = /^\s*\(\d{1,2}\)/.test(trimmedLine);
        if (isSelectionLine) {
            const isEditSelection = trimmedLine.includes('Edit') && accountStageRef.current !== 'stat-editing';
            // Just detect state
        }

        const isStatLine = /Str:\s*\d+.*Int:\s*\d+.*Wis:\s*\d+/i.test(trimmedLine);
        if (isStatLine) {
            if (accountStageRef.current === 'stat-editing' && isMobileRef.current) {
                setMessages?.(prev => prev.filter(m => m.id !== 'account-stat-line'));
                return true;
            }
        }

        const isPointsLine = /point[s]?\s+left/i.test(trimmedLine);
        if (isPointsLine) {
            if (accountStageRef.current === 'stat-editing' && isMobileRef.current) {
                setMessages?.(prev => prev.filter(m => m.id !== 'account-points-line'));
                return true;
            }
        }

        // 2. Detect Character List Headers
        if (trimmedLine.includes('Character') && (trimmedLine.includes('Level') || trimmedLine.includes('Race'))) {
            setGameState('account');
            setAccountState(prev => ({
                ...prev,
                stage: 'account-menu',
                characters: [],
                currentPrompt: undefined
            }));
            setIsPasswordMode(false);
            return shouldSuppress;
        }

        // "Characters in account "name"" header and "Name  Rce  Sub  Lvl..." column header
        const lowerTrimmed = trimmedLine.toLowerCase();
        const isCharacterListTitle = lowerTrimmed.startsWith('characters in account');
        const isCharacterListColumnHeader = trimmedLine.startsWith('Name') && /\bRce\b/.test(trimmedLine) && /\bLvl\b/.test(trimmedLine);
        if (isCharacterListTitle || isCharacterListColumnHeader) {
            if (!shouldSuppress) {
                const headerHtml = isCharacterListTitle
                    ? buildAccountCharacterLineHtml(line)
                    : buildAccountCharacterLineHtml(line, { name: 'Name', rent: 'Rent' });
                addMessage?.('account-character-list', cleanLine, false, undefined, false, {
                    textOnly: cleanLine,
                    lower: cleanLine.toLowerCase(),
                    html: sanitizeMumeHtml(headerHtml)
                });
            }
            return true;
        }

        // 3. Detect Character Entries
        const isSelectStage = accountStageRef.current === 'account-menu';
        const character = isSelectStage ? parseAccountCharacterRow(cleanLine) : null;
        if (character) {
            setAccountState(prev => {
                const charKey = character.name.toLowerCase();
                const isNewlyCreated = Boolean(prev.lastCreatedCharacterName) && charKey === prev.lastCreatedCharacterName!.toLowerCase();
                const shouldSelect = isNewlyCreated || (!prev.selectedCharacter && isImmediatelyPlayableCharacter(character));
                const isSelectedUpdate = !shouldSelect && prev.selectedCharacter?.name.toLowerCase() === charKey;
                const exists = prev.characters.some(c => c.name.toLowerCase() === charKey);
                return {
                    ...prev,
                    characters: exists
                        ? prev.characters.map(c => c.name.toLowerCase() === charKey ? character : c)
                        : [...prev.characters, character],
                    ...(shouldSelect
                        ? { selectedCharacter: character, charSelectTab: null, charInfoLines: [], charPracticeLines: [] }
                        : isSelectedUpdate
                            ? { selectedCharacter: character }
                            : {}),
                    ...(isNewlyCreated ? { lastCreatedCharacterName: undefined } : {})
                };
            });
            setGameState('account');

            if (!shouldSuppress) {
                const lineHtml = sanitizeMumeHtml(
                    `<span class="inline-btn account-char-name" data-context="${escapeHtml(character.name)}">${buildAccountCharacterLineHtml(line, character)}</span>`
                );
                addMessage?.('account-character-list', cleanLine, false, undefined, false, { textOnly: cleanLine, lower: cleanLine.toLowerCase(), html: lineHtml });
            }
            return true;
        }

        // Host Remnants
        const isHostRemnant = (gameState === 'account') && 
                            (/^[0-9a-zA-Z\.\-]{3,}$/.test(trimmedLine)) &&
                            (trimmedLine.includes('.') || trimmedLine.includes('-')) &&
                            !trimmedLine.includes('selection:') && 
                            !trimmedLine.includes('Character') &&
                            !trimmedLine.includes('lugath');
        
        if (isHostRemnant) return false;

        // 4. Detect Selection Footers
        if ((trimmedLine.includes('(P)lay') && trimmedLine.includes('(N)ew')) ||
            (trimmedLine.includes('Select a character') && trimmedLine.includes('(N)ew')) ||
            trimmedLine.includes('If you have never played MUME before')) {
            setGameState('account');
            setAccountState(prev => ({ ...prev, stage: 'account-menu', currentPrompt: undefined }));
            setIsPasswordMode(false);
            return false;
        }

        // 6. Detect Account Menu Header
        if (trimmedLine.includes('Available commands:')) {
            if (accountStageRef.current === 'login') setInputRef.current?.('');
            setGameState('account');
            accountStageRef.current = 'account-menu';
            isCreatingAccountRef.current = false;
            hasLoginErrorRef.current = false;
            setAccountState(prev => ({ ...prev, stage: 'account-menu', isCreatingAccount: false, loginError: undefined, currentPrompt: undefined }));
            setIsPasswordMode(false);
            return false;
        }

        // 7. General Account Menu Content Catch
        const isMenuStage = accountStageRef.current === 'account-menu';
        const menuKeywords = ['create', 'play', 'time', 'list', 'move', 'password', 'add', 'info', 'practice', 'link', 'lag', 'help', 'menu', 'quit'];
        const lowerClean = trimmedLine.toLowerCase();
        
        const matchedKeyword = isMenuStage ? menuKeywords.find(kw => lowerClean.startsWith(kw)) : undefined;
        const isMenuLine = !!matchedKeyword || (isMenuStage && trimmedLine.startsWith('Where <sort>'));
        const isIntroLine = lowerClean.includes('type new to create') || lowerClean.includes('? for help');

        if (isMenuStage && matchedKeyword) {
                        const lineHtml = `<span class="inline-btn account-menu-cmd" data-context="${matchedKeyword}">${escapeHtml(trimmedLine)}</span>`;
            addMessage?.('account-menu-item', trimmedLine, false, undefined, false, { textOnly: trimmedLine, lower: lowerClean, html: lineHtml });
            return true;
        }

        if (isMenuLine || isIntroLine || isSelectionLine) {
            // Let fall through
        }

        // 7. General Suppression for Creation/Stat Stages
        // Removed broad suppression to allow game descriptive/flavor text to appear.
        // Surgical suppression is handled above for stats, points, and options.

        return false;
    }, [setAccountState, setGameState, addMessage, gameState, accountState.isGathering, sendCommand, captureStage]);

    return { parseAccountLine };
}
