import React, { useCallback, useRef, useEffect } from 'react';
import { mudParser } from '../services/parser/services/mudParser';
import { useCommandExecutor } from './useCommandExecutor';
import { useInteractionHandlers } from './useInteractionHandlers';
import { useNumpadControls } from './useNumpadControls';
import { useClientMacroCommands } from './useClientMacroCommands';
import { useClientMacroHotkeys } from './useClientMacroHotkeys';
import { useFKeyControls } from './useFKeyControls';
import { getGateState } from '../components/Mapper/mapperUtils';
import { CaptureStage } from '../types';
import type { LegacySettingsTabId } from '../types/settingsNav';
import { perfMonitor } from '../utils/perfMonitor';
import { logJitterDetector } from '../utils/logJitterDetector';
import { useInputStore } from '../stores/useInputStore';
import { clearCommandCompletionSounds, queueCommandCompletionSound } from '../services/audio/commandCompletionSounds';
import { findRoomShopkeeper } from '../utils/shopkeeperUtils';
import { useCommandRecoveryStore } from '../stores/useCommandRecoveryStore';
// import { useAtmosphereStore } from '../stores/useAtmosphereStore';

const isCommunicationCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    
    // Check for shortcut prefixes: ' ; :
    const firstChar = trimmed.charAt(0);
    if (firstChar === "'" || firstChar === ';' || firstChar === ':') {
        return true;
    }
    
    const firstWord = trimmed.toLowerCase().split(/\s+/)[0];
    const commVerbs = ['say', 'tell', 'whisper', 'yell', 'shout', 'narrate', 'sing', 'emote', 'reply', 'ask', 'pray'];
    return commVerbs.includes(firstWord);
};

const LOOK_EXAMINE_COMMAND_VERBS = new Set([
    'look', 'l', 'loo', 'lo',
    'examine', 'examin', 'exami', 'exam', 'exa', 'ex'
]);

export const isLookCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return LOOK_EXAMINE_COMMAND_VERBS.has(firstWord);
    });
};

const WHO_INFO_COMMAND_VERBS = new Set([
    'who', 'wh',
    'score', 'sc', 'sco', 'scor',
    'stat', 'stats', 'status', 'st',
    'information', 'info', 'inf',
    'where', 'whe', 'wher'
]);

const WHERE_COMMAND_VERBS = new Set(['where', 'whe', 'wher']);

export const isWhoCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return WHO_INFO_COMMAND_VERBS.has(firstWord);
    });
};

export const isWhereCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    return trimmed.split(';').some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return WHERE_COMMAND_VERBS.has(firstWord);
    });
};

export const isEqOrInvCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return firstWord === 'equipment' || firstWord === 'eq' || firstWord === 'equip' ||
               firstWord === 'inventory' || firstWord === 'inv' || firstWord === 'i';
    });
};

const FLEE_COMMAND_VERBS = new Set(['flee', 'fl']);

export const isFleeCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return FLEE_COMMAND_VERBS.has(firstWord);
    });
};

const GET_COMMAND_VERBS = new Set(['get', 'take']);
const DROP_COMMAND_VERBS = new Set(['drop']);

export const isGetCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return GET_COMMAND_VERBS.has(firstWord);
    });
};

export const isDropCommand = (cmd: string): boolean => {
    const trimmed = cmd.trim();
    if (!trimmed) return false;
    const parts = trimmed.split(';');
    return parts.some(part => {
        const firstWord = part.trim().toLowerCase().split(/\s+/)[0];
        return DROP_COMMAND_VERBS.has(firstWord);
    });
};

const findCommandInput = (): HTMLTextAreaElement | HTMLInputElement | null => {
    const active = document.activeElement;
    if (
        active instanceof HTMLTextAreaElement &&
        active.id === 'mud-input'
    ) return active;
    if (
        active instanceof HTMLInputElement &&
        active.id === 'mud-input'
    ) return active;

    const candidates = Array.from(
        document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>(
            'textarea#mud-input, input#mud-input, textarea[name="mud-input"], input[name="mud-input"]'
        )
    );

    return candidates.find(el => !el.disabled && el.getClientRects().length > 0) ?? null;
};

export interface CommandControllerDeps {
    telnet: { sendCommand: (cmd: string) => void | boolean };
    addMessage: (type: any, text: string, extra?: any, mid?: string, room?: boolean, pre?: any, shop?: any, skill?: any, hdr?: any, skip?: boolean, ...rest: any[]) => void;
    initAudio: () => void;
    navIntervalRef: React.MutableRefObject<NodeJS.Timeout | null>;
    mapperRef: React.RefObject<any>;
    teleportTargets: any[];
    captureStage: React.MutableRefObject<CaptureStage>;
    setInventoryLines: (val: any) => void;
    setStatsLines: (val: any) => void;
    setInfoLines: (val: any) => void;
    setAchievementLines?: (val: any) => void;
    setScoreLines: (val: any) => void;
    setEqLines: (val: any) => void;
    setCommandPreview: (val: string | null) => void;
    setInput: (val: string) => void;
    isNewbieMode: boolean;
    status: 'connected' | 'disconnected' | 'connecting';
    target: string | null;
    setTarget: (val: string | null) => void;
    setPendingMove: (val: { dir: string; timestamp: number } | null) => void;
    activePrompt: string;
    finalizeCapture: (targetStage?: CaptureStage) => void;
    setPendingFlags: (isSilent: boolean, fromDrawer: boolean, command?: string) => void;
    popoverState: any;
    setPopoverState: (val: any) => void;
    handleTabClick: (drawer: 'character' | 'equipment') => void;
    setGearTab: (tab: 'worn' | 'inv' | 'vicinity') => void;
    setCharTab: (tab: 'info' | 'quests' | 'skills') => void;
    setIsSettingsOpen: (open: boolean) => void;
    setSettingsTab: (tab: LegacySettingsTabId) => void;
    setIsMapExpanded: (open: boolean) => void;
    setUI: React.Dispatch<React.SetStateAction<any>>;
    viewport: any;
    triggerHaptic: (ms: number) => void;
    btn: any;
    joystick: any;
    wasDraggingRef: React.RefObject<boolean>;
    ui: {
        mapExpanded: boolean;
        drawer: 'none' | 'character' | 'equipment' | 'inventory' | 'stats' | 'map';
        setManagerOpen: boolean;
        isDrawerPeeking: boolean;
    };
    actions: import('../types').GameAction[];
    setActions: (val: import('../types').GameAction[] | ((prev: import('../types').GameAction[]) => import('../types').GameAction[])) => void;
    practice: any;
    heldButton: any;
    setHeldButton: (val: any) => void;
    parley: import('../types').ParleyState;
    setParley: React.Dispatch<React.SetStateAction<import('../types').ParleyState>>;
    isTrackpadModifierActive: boolean;
    keywordOverrides: Record<string, string>;
    openKeywordEdit: (context: string, displayText: string) => void;
    help: any;
    lastCommandContextRef: React.MutableRefObject<{ context: string; displayText: string } | null>;
    entities: Record<string, import('../types').GameEntity>;
    roomNpcs: import('../types').GmcpOccupant[];
    applyOptimisticChange: (change: import('../types').OptimisticChange) => void;
    selectedObjectIds: Set<string>;
    toggleObjectSelection: (info: import('../stores/useUIStore').SelectedTargetInfo) => void;
    clearObjectSelection: () => void;
    playClickSound: () => void;
    playEffect: (name: string, options?: { pitch?: number; volume?: number }) => void;
    isSoundEnabled: boolean;
    waiting?: boolean;
    recordEntry?: (type: 'rx' | 'tx' | 'gmcp' | 'ui' | 'sys', data: any, options?: { mask?: boolean }) => void;
    clearLog: () => void;
    replayer: any;
    isPasswordMode: boolean;
    accountState: import('../types').AccountState;
    setAccountState: React.Dispatch<React.SetStateAction<import('../types').AccountState>>;
    accountStageRef: React.MutableRefObject<import('../types').AccountStage>;
    gameState: import('../types').GameState;
    sessionMode: import('../types').SessionMode;
    isSpectateMode: boolean;
    setIsSpectateMode: (val: boolean) => void;
    showSpectatePromptInLog: boolean;
    setShowSpectatePromptInLog: (val: boolean) => void;
    isHighlighterEnabled: boolean;
    setIsHighlighterEnabled: (val: boolean) => void;
    showLegacyButtons: boolean;
    setShowLegacyButtons: (val: boolean) => void;
    isImmersionMode: boolean;
    isTimestampEnabled: boolean;
    setIsTimestampEnabled: (val: boolean) => void;
    disableSmoothScroll: boolean;
    setDisableSmoothScroll: (val: boolean) => void;
    uiMode: import('../types').UiMode;
    setUiMode: (val: import('../types').UiMode) => void;
    fontFamily: string;
    setFontFamily: (val: string) => void;
    favorites: string[];
    setFavorites: (val: string[]) => void;
    nextCommandIsSilent: React.MutableRefObject<boolean>;
}


export function useCommandController(deps: CommandControllerDeps) {
    const { setInput, isNewbieMode, viewport, triggerHaptic, setTarget, setPendingMove, addMessage, waiting } = deps;

    const executor = useCommandExecutor(deps);
    const handleClientMacro = useClientMacroCommands();
    const loginSubmissionRef = useRef<string | null>(null);
    const depsRef = useRef(deps);
    depsRef.current = deps;
    useEffect(() => {
        if (deps.status !== 'connected' || deps.gameState !== 'account' || !deps.accountState.currentPrompt) loginSubmissionRef.current = null;
    }, [deps.status, deps.gameState, deps.accountState.currentPrompt]);

    const executeCommand = useCallback((cmd: string, silent = false, isSystem = false, isHistorical = false, fromDrawer = false, options?: { shouldFocus?: boolean, fromUi?: boolean, fromInput?: boolean }, fromMacro = false): void => {
        const d = depsRef.current;
        // Authentication is a literal one-line protocol exchange, never a game command.
        if (!isSystem && d.gameState === 'account' && (d.accountState.stage === 'login' || d.isPasswordMode)) {
            const key = d.accountState.stage === 'login' ? `${d.accountState.promptSeq ?? 0}:${d.accountState.currentPrompt ?? ''}` : null;
            if (d.status === 'connected' && !/[\r\n]/.test(cmd) && (!key || (d.accountState.currentPrompt && loginSubmissionRef.current !== key))) {
                if (key) loginSubmissionRef.current = key;
                const sent = d.telnet.sendCommand(cmd);
                console.info('[Login] Literal response:', sent === false ? 'socket unavailable' : 'sent', d.accountState.promptSeq ?? 0);
            }
            return;
        }
        if (!fromMacro && !isSystem && !d.isPasswordMode) {
            const trimmedLower = cmd.trim().toLowerCase();
            if (trimmedLower === '/macros') {
                d.setSettingsTab('actions'); d.setIsSettingsOpen(true); return;
            }
            if (trimmedLower === '/jitter' || trimmedLower === '/jitter clear' || trimmedLower === '/jitter on' || trimmedLower === '/jitter off') {
                if (trimmedLower === '/jitter on') {
                    logJitterDetector.setEnabled(true);
                    d.addMessage('system', '[LogJitter] Recording enabled. Run /jitter to inspect or /jitter off when done.');
                    return;
                }
                if (trimmedLower === '/jitter off') {
                    logJitterDetector.setEnabled(false);
                    d.addMessage('system', '[LogJitter] Recording disabled.');
                    return;
                }
                if (trimmedLower === '/jitter clear') {
                    logJitterDetector.clear();
                    d.addMessage('system', '[LogJitter] Cleared captured episodes.');
                    return;
                }
                const { summary, json } = logJitterDetector.formatSummary();
                if (json !== '[]' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(json).then(
                        () => d.addMessage('system', `${summary} Full JSON copied to clipboard.`),
                        () => d.addMessage('system', `${summary} Run copy(window.__LOG_JITTER_REPORTS__) in DevTools console to copy JSON.`),
                    );
                } else {
                    d.addMessage('system', summary);
                }
                return;
            }
            if (handleClientMacro(cmd,
                command => executeCommand(command, silent, isSystem, isHistorical, fromDrawer, options, true),
                message => d.addMessage('system', message), d.gameState === 'playing', options?.fromInput === true)) return;
        }
        const { viewport, waiting, isSoundEnabled, playClickSound, recordEntry, practice, nextCommandIsSilent } = d;

        const effectiveSilent = silent || nextCommandIsSilent.current;
        if (nextCommandIsSilent.current) {
            console.log(`[Controller] Silencing next command: ${cmd}`);
            nextCommandIsSilent.current = false;
        }

        if (!isSystem && !silent) {
            // A newer player command supersedes any response cue still waiting for
            // an old prompt. Otherwise a delayed prompt can play (for example) a
            // previous `who` sound after an unrelated `stand` command.
            clearCommandCompletionSounds();
            const isLook = isLookCommand(cmd);
            const isWhere = isWhereCommand(cmd);
            const isWho = isWhoCommand(cmd);
            const isEqOrInv = isEqOrInvCommand(cmd);
            const isComm = isCommunicationCommand(cmd);
            const isHelp = cmd.toLowerCase() === 'help' || cmd.toLowerCase().startsWith('help ') || cmd.trim().startsWith('?');
            const canQueueReplySound = d.status === 'connected' && d.sessionMode !== 'replay';
            if (isLook && isSoundEnabled && d.playEffect && canQueueReplySound) {
                queueCommandCompletionSound('look');
            } else if (isWhere && isSoundEnabled && d.playEffect && canQueueReplySound) {
                queueCommandCompletionSound('where');
            } else if (isWho && isSoundEnabled && d.playEffect && canQueueReplySound) {
                queueCommandCompletionSound('who');
            } else if (isEqOrInv && isSoundEnabled && d.playEffect && canQueueReplySound) {
                queueCommandCompletionSound('eqinventory');
            } else if (isComm && isSoundEnabled && d.playEffect && canQueueReplySound) {
                queueCommandCompletionSound('commsend');
            }

            // A command-specific sound is a reply/completion cue, not a replacement
            // for the immediate command-send sound.
            if (!isHelp && !options?.fromUi && isSoundEnabled && playClickSound) {
                playClickSound();
            }

            // Defensive focus: only focus elements if explicitly requested or on desktop.
            // On mobile, never auto-focus unless it's a specific 'input:' command AND we want that behavior.
            const isInputPrefix = cmd.startsWith('input:');
            const shouldFocus = options?.shouldFocus !== undefined
                ? options.shouldFocus
                : (!viewport.isMobile || isInputPrefix);

            if (shouldFocus) {
                setTimeout(() => {
                    const inputEl = findCommandInput();
                    if (inputEl) {
                        const wasReadOnly = inputEl.readOnly;
                        if (isInputPrefix && viewport.isMobile) inputEl.readOnly = false;

                        if (document.activeElement !== inputEl) inputEl.focus();

                        if (isInputPrefix && viewport.isMobile) {
                            setTimeout(() => { if (inputEl) inputEl.readOnly = wasReadOnly; }, 100);
                        }
                    }
                }, 10);
            } else if (viewport.isMobile && !viewport.isKeyboardOpen) {
                // Clear stale focus only while the keyboard is closed. Preserve
                // focus when a popover command is fired with the keyboard open.
                const inputEl = findCommandInput();
                if (inputEl && document.activeElement === inputEl) {
                    inputEl.blur();
                }
            }
        }

        if (cmd.toLowerCase() === 'practice') {
            if (options?.fromUi) practice.setIsUiRequested(true);
            
            // Silent system practice (e.g. initial connect sync)
            if (isSystem && effectiveSilent) practice.setSilentSyncPending(true);
        } else if (/^(?:list|browse)(?:\s|$)/i.test(cmd.trim()) && d.gameState !== 'account') {
            const shopkeeper = findRoomShopkeeper(d.roomNpcs, d.entities);
            if (shopkeeper) {
                import('../stores/useUIStore').then(({ useUIStore }) => {
                    useUIStore.getState().setShopkeeperName(shopkeeper.name ?? null);
                });
            }
        } else if (cmd.toLowerCase() === 'help' || cmd.toLowerCase().startsWith('help ') || cmd.trim().startsWith('?')) {
            // Help requested from the docked panel is captured into the panel.
            // A command-line help request should remain visible in the message log.
            if (fromDrawer) d.help.setIsUiRequested(true);
            if (!isSystem && !silent && d.isSoundEnabled && d.playEffect && d.status === 'connected' && d.sessionMode !== 'replay') {
                queueCommandCompletionSound('help');
            }
        }

        // --- Account Creation Option Clearing ---
        if (d.gameState === 'account' && !isSystem) {
            const accountCommand = cmd.trim().toLowerCase();
            if (accountCommand === 'create') {
                if (d.accountStageRef) d.accountStageRef.current = 'character-creation';
                d.setAccountState?.(prev => ({
                    ...prev,
                    stage: 'character-creation',
                    currentPrompt: undefined,
                    creationPrompt: {
                        title: '',
                        sectionTitle: 'Choose Your Allegiance',
                        description: '',
                        options: []
                    }
                }));
            } else {
                const stage = d.accountStageRef?.current;
                if (stage && ['character-creation', 'stat-editing'].includes(stage)) {
                    if (cmd.trim() !== '?') {
                        d.setAccountState?.(prev => ({
                            ...prev,
                            creationPrompt: prev.creationPrompt ? { ...prev.creationPrompt, options: [] } : undefined
                        }));
                    }
                }
            }
        }

        // --- Theater Mode Search Interception ---
        if (d.sessionMode === 'replay' && !effectiveSilent && !isSystem) {
            const keyword = cmd.trim().toLowerCase();
            if (keyword && d.replayer?.log) {
                // Find next occurrence in replayer log entries (Rx only)
                const logEntries = d.replayer.log.entries;
                const currentTime = d.replayer.state.currentTime;
                
                let foundIndex = -1;
                // Search forward from current playhead
                for (let i = 0; i < logEntries.length; i++) {
                    const entry = logEntries[i];
                    if (entry.type === 'rx' && entry.timestamp > currentTime) {
                        const text = (typeof entry.data === 'string' ? entry.data : new TextDecoder().decode(new Uint8Array(entry.data))).toLowerCase();
                        if (text.includes(keyword)) {
                            foundIndex = i;
                            break;
                        }
                    }
                }

                // If not found forward, wrap around/search from start
                if (foundIndex === -1) {
                    for (let i = 0; i < logEntries.length; i++) {
                        const entry = logEntries[i];
                        if (entry.type === 'rx') {
                            const text = (typeof entry.data === 'string' ? entry.data : new TextDecoder().decode(new Uint8Array(entry.data))).toLowerCase();
                            if (text.includes(keyword)) {
                                foundIndex = i;
                                break;
                            }
                        }
                    }
                }

                if (foundIndex !== -1) {
                    const match = logEntries[foundIndex];
                    console.log(`[Replayer] Match found for "${keyword}" at ${match.timestamp}ms. Seeking...`);
                    d.replayer.pause();
                    d.replayer.seek(match.timestamp);
                } else {
                    addMessage('system', `Keyword "${keyword}" not found in session log.`, undefined, undefined, undefined, { textOnly: `Keyword "${keyword}" not found in session log.`, lower: `keyword "${keyword}" not found in session log.` });
                }
            }
            return;
        }

        executor.executeCommand(cmd, effectiveSilent, isSystem, isHistorical, fromDrawer,
            !options?.fromInput && Boolean(options?.fromUi || fromDrawer));

        // if (!effectiveSilent && !isSystem) {
        //     useAtmosphereStore.getState().notifyCommandPulse();
        // }

        if (!effectiveSilent && !isSystem && recordEntry) {
            recordEntry('ui', { event: 'executeCommand', cmd }, { mask: d.isPasswordMode });
        }
    }, [executor.executeCommand, handleClientMacro]);

    const getExitState = useCallback((dir: string) => {
        const mapper = depsRef.current.mapperRef?.current;
        if (!mapper) return null;
        const roomId = mapper.stableRoomIdRef?.current;
        const rooms = mapper.stableRoomsRef?.current;
        const preloaded = mapper.preloadedCoordsRef?.current;
        if (!roomId || !rooms || !preloaded) return null;
        const room = rooms[roomId] || rooms[`m_${roomId}`];
        const rawId = roomId.startsWith('m_') ? roomId.substring(2) : roomId;
        const wEx = preloaded[rawId]?.[4]?.[dir];
        return getGateState(room, wEx, dir, rooms, preloaded);
    }, []);

    useClientMacroHotkeys(executeCommand, deps.gameState === 'playing' && !deps.isPasswordMode);
    useNumpadControls(executeCommand, getExitState);
    useFKeyControls(deps.btn?.buttonsRef, executeCommand);

    const { handleButtonClick, handleInputSwipe, handleLogClick, handleLogDoubleClick, handleLogPointerDown, handleLogPointerUp } = useInteractionHandlers({
        ...deps, executeCommand, ui: deps.ui, parley: deps.parley, setParley: deps.setParley,
        isTrackpadModifierActive: deps.isTrackpadModifierActive,
        handleTabClick: deps.handleTabClick,
        keywordOverrides: deps.keywordOverrides,
        openKeywordEdit: deps.openKeywordEdit,
        lastCommandContextRef: deps.lastCommandContextRef,
        entities: deps.entities,
        applyOptimisticChange: deps.applyOptimisticChange,
        selectedObjectIds: deps.selectedObjectIds,
        toggleObjectSelection: deps.toggleObjectSelection,
        clearObjectSelection: deps.clearObjectSelection,
        playClickSound: deps.playClickSound,
        playEffect: deps.playEffect,
        isSoundEnabled: deps.isSoundEnabled,
        initAudio: deps.initAudio,
        accountState: deps.accountState,
        setAccountState: deps.setAccountState,
        accountStageRef: deps.accountStageRef,
    });


    const handleSend = useCallback((e?: React.FormEvent) => {
        e?.preventDefault();
        const inputBeforeSend = useInputStore.getState().input;
        const loginEntry = deps.gameState === 'account' && (deps.accountState.stage === 'login' || deps.isPasswordMode);
        const cmd = loginEntry ? inputBeforeSend : inputBeforeSend.trim();

        let finalCmd = cmd;
        const currentMode = deps.parley.mode || (deps.parley.active ? 'parley' : 'command');
        if (!loginEntry && currentMode === 'help' && cmd && !cmd.startsWith('/')) {
            finalCmd = `help ${cmd}`;
        } else if (!loginEntry && currentMode === 'parley' && cmd && !cmd.startsWith('/')) {
            const TARGETLESS = ['say', 'narrate', 'shout', 'yell', 'sing', 'emote', 'act', 'group', 'pray'];
            const command = deps.parley.command === 'group' ? 'gsay' : deps.parley.command;
            const isTargetless = TARGETLESS.includes(deps.parley.command);
            if (isTargetless) {
                finalCmd = `${command} ${cmd}`;
            } else if (deps.parley.target) {
                finalCmd = `${command} ${deps.parley.target} ${cmd}`;
            } else {
                finalCmd = `${command} ${cmd}`;
            }
        }

        if (currentMode === 'command' && deps.gameState === 'playing' && deps.status === 'connected'
            && !deps.isPasswordMode && /^[a-z]/i.test(cmd) && !/[;\r\n]/.test(cmd)) {
            useCommandRecoveryStore.getState().trackCommand(cmd);
        } else {
            useCommandRecoveryStore.getState().clear();
        }

        perfMonitor.measureCommandSubmission(() => {
            executeCommand(finalCmd, false, false, false, false, { shouldFocus: !viewport.isMobile || Boolean(viewport.isKeyboardOpen), fromInput: true });
        });
        if (cmd && !loginEntry && !deps.isPasswordMode) useInputStore.getState().addToHistory(cmd);
        // Preserve any intentional command prefill produced during execution.
        if (useInputStore.getState().input === inputBeforeSend) useInputStore.getState().setInput('');

    }, [executeCommand, deps.mapperRef, deps.parley, deps.gameState, deps.status, deps.isPasswordMode, viewport.isMobile, viewport.isKeyboardOpen]);

    return { executeCommand, handleButtonClick, handleInputSwipe, handleSend, handleLogClick, handleLogDoubleClick, handleLogPointerDown, handleLogPointerUp };
}
