import React, { createContext, useContext, useState, ReactNode, useRef, useCallback, useMemo, useEffect, useLayoutEffect } from 'react';
import {
    PopoverState, CustomButton, TeleportTarget, GmcpOccupant, SessionMode, CombatHealthStatus, MessageType, InlineCategoryConfig, GameEntity
} from '../types';
import { useMessageLog } from '../hooks/useMessageLog';
import { useTutorialHintStore } from '../stores/useTutorialHintStore';
import { useReplayMessages } from '../hooks/useReplayMessages';
import { useButtons } from '../hooks/useButtons';
import { useJoystick } from '../hooks/useJoystick';
import { useButtonEditor } from '../hooks/useButtonEditor';
import { useViewport } from '../hooks/useViewport';
import { useMobileReadabilityDefault } from '../hooks/useMobileReadabilityDefault';
import { useEnvironment } from '../hooks/useEnvironment';
import { useTelnet } from '../hooks/useTelnet';
import { ProtocolHandler } from '../utils/telnet/ProtocolHandler';
import { GmcpDecoder } from '../utils/telnet/GmcpDecoder';
import { gmcpBus } from '../events/gmcpBus';
import { useGameParser } from '../hooks/GameParser/useGameParser';
import { UseGameParserDeps } from '../hooks/GameParser/types';
import { useCommandController } from '../hooks/useCommandController';
import { useSpatButtons } from '../hooks/useSpatButtons';
import { usePracticeHandler } from '../hooks/usePracticeHandler';
import { useInputStore } from '../stores/useInputStore';
import { usePanelDataStore } from '../stores/usePanelDataStore';
import { useQuestsHandler } from '../hooks/useQuestsHandler';
import { useHelpHandler } from '../hooks/useHelpHandler';
import { useKeywordOverrides } from '../hooks/useKeywordOverrides';
import { MapperRef } from '../components/Mapper/mapperTypes';

import { GameContextType, VitalsContextType, LogContextType, UIContextType, DrawerType } from './GameContext/types';
import { useGmcpHandlers } from '../hooks/useGmcpHandlers/index';
import { useGameProviderState } from './GameContext/state';
import { useSessionManager } from '../hooks/useSessionManager';
import { useAmbientController, useAudioEffects } from '../hooks/useAudioSystem';
import { useDiscordActivity } from '../hooks/useDiscordActivity';
import { useSessionRecorder, LogEntryType } from '../hooks/useSessionRecorder';
import { useSessionReplayer } from '../hooks/useSessionReplayer';
import { useSpectateBuffer } from '../hooks/useSpectateBuffer';
import { useSpectateBufferSync } from '../hooks/useSpectateBufferSync';
import { useSettings } from '../hooks/useSettings';
import { useAgentObservability } from '../hooks/useAgentObservability';
import { useLoginWimpySetup } from '../hooks/useLoginWimpySetup';
import { ansiConvert } from '../utils/ansi';
import { Tokenizer } from '../services/parser/Tokenizer';

// --- Store Imports ---
import { useUIStore } from '../stores/useUIStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useNetworkStore } from '../stores/useNetworkStore';
import { useModeStore } from '../stores/useModeStore';
import { useSessionStore } from '../stores/useSessionStore';
import { useEffectTimerStore } from '../stores/useEffectTimerStore';
import { resetSpectateEffectTimerParser } from '../services/timers/effectTimerParser';
import { useCharacterCardStore } from '../stores/useCharacterCardStore';

export const GameContext = createContext<GameContextType | undefined>(undefined);
export const VitalsContext = createContext<VitalsContextType | undefined>(undefined);
export const LogContext = createContext<LogContextType | undefined>(undefined);
export const UIContext = createContext<UIContextType | undefined>(undefined);

export interface LogActionsValue {
    addMessage: LogContextType['addMessage'];
    processMessageHtml: LogContextType['processMessageHtml'];
    processMessageTokens?: LogContextType['processMessageTokens'];
    refreshLogHighlights: LogContextType['refreshLogHighlights'];
    handleLogPointerDown: LogContextType['handleLogPointerDown'];
    handleLogPointerUp: LogContextType['handleLogPointerUp'];
}
export const LogActionsContext = createContext<LogActionsValue | undefined>(undefined);
export const useLogActions = (): LogActionsValue => {
    const resolved = useContext(LogActionsContext) ?? React.use(LogContext);
    if (!resolved) throw new Error('useLogActions must be used within a GameProvider');
    return resolved;
};

export type HeldButtonValue = Pick<VitalsContextType, 'heldButton' | 'heldButtonRef' | 'setHeldButton'>;
export const HeldButtonContext = createContext<HeldButtonValue | undefined>(undefined);
export const useHeldButton = (): HeldButtonValue => {
    const resolved = useContext(HeldButtonContext) ?? React.use(VitalsContext);
    if (!resolved) throw new Error('useHeldButton must be used within a GameProvider');
    return resolved;
};

export type GroupMembersValue = VitalsContextType['groupMembers'];
export const GroupMembersContext = createContext<GroupMembersValue | undefined>(undefined);
export const useGroupMembers = (): GroupMembersValue => {
    const context = useContext(GroupMembersContext);
    if (context !== undefined) return context;
    const fallback = React.use(VitalsContext);
    if (fallback) return fallback.groupMembers;
    throw new Error('useGroupMembers must be used within a GameProvider');
};

export interface CommandDispatchValue {
    executeCommand: GameContextType['executeCommand'];
    triggerHaptic: GameContextType['triggerHaptic'];
}
export const CommandDispatchContext = createContext<CommandDispatchValue | undefined>(undefined);
export const useCommandDispatch = (): CommandDispatchValue => {
    // React.use allows the fallback subscription only when the narrow provider is absent.
    const resolved = useContext(CommandDispatchContext) ?? React.use(GameContext);
    if (!resolved) throw new Error('useCommandDispatch must be used within a GameProvider');
    return resolved;
};

// Narrow render contexts keep visible log rows and tokens out of unrelated GameContext
// updates. In particular, TokenRenderer is mounted many times across the virtual log.
export type MessageLogShellValue = Pick<GameContextType,
    | 'inCombat'
    | 'viewport'
    | 'executeCommand'
    | 'setParley'
    | 'triggerHaptic'
    | 'playClickSound'
    | 'isTimestampEnabled'
    | 'isNewbieMode'
    | 'showSpectatePromptInLog'
    | 'sessionMode'
    | 'accountState'
>;
export const MessageLogShellContext = createContext<MessageLogShellValue | undefined>(undefined);
export const useMessageLogShell = (): MessageLogShellValue => {
    const context = useContext(MessageLogShellContext);
    if (!context) throw new Error('useMessageLogShell must be used within a GameProvider');
    return context;
};

export interface MessageLogRenderValue {
    gameState: GameContextType['gameState'];
    inlineCategories: GameContextType['inlineCategories'];
}
export const MessageLogRenderContext = createContext<MessageLogRenderValue | undefined>(undefined);
export const useMessageLogRender = (): MessageLogRenderValue => {
    const context = useContext(MessageLogRenderContext);
    if (!context) throw new Error('useMessageLogRender must be used within a GameProvider');
    return context;
};

export interface MessageLogPlaybackValue {
    replayer: UIContextType['replayer'];
    spectateBuffer: UIContextType['spectateBuffer'];
    isShaperOpen: boolean;
}
export const MessageLogPlaybackContext = createContext<MessageLogPlaybackValue | undefined>(undefined);
export const useMessageLogPlayback = (): MessageLogPlaybackValue => {
    const context = useContext(MessageLogPlaybackContext);
    if (!context) throw new Error('useMessageLogPlayback must be used within a GameProvider');
    return context;
};

// Sourced from the mode-resolved state so spectate/replay highlighting still works.
export interface TokenHighlightValue {
    target: string | null;
    opponentId: number | null;
    opponentName: string | null;
    groupMemberNames?: Set<string>;
    inlineCategories: GameContextType['inlineCategories'];
    selectedObjectIds: Set<string>;
    inCombat: boolean;
}
export const TokenHighlightContext = createContext<TokenHighlightValue | undefined>(undefined);
export const useTokenHighlight = (): TokenHighlightValue => {
    const context = useContext(TokenHighlightContext);
    if (!context) throw new Error('useTokenHighlight must be used within a GameProvider');
    return context;
};

export const useBaseGame = () => {
    const context = useContext(GameContext);
    if (!context) throw new Error('useBaseGame must be used within a GameProvider');
    return context;
};

export const useLog = () => {
    const context = useContext(LogContext);
    if (!context) throw new Error('useLog must be used within a GameProvider');
    return context;
};

export const useUI = () => {
    const context = useContext(UIContext);
    if (!context) throw new Error('useUI must be used within a GameProvider');
    return context;
};

export const useGame = () => {
    const context = useContext(GameContext);
    if (!context) throw new Error('useGame must be used within a GameProvider');
    return context;
};

export const useVitals = () => {
    const context = useContext(VitalsContext);
    if (!context) throw new Error('useVitals must be used within a GameProvider');
    return context;
};

export const GameProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // 1. Basic State
    const [highlightVersion, setHighlightVersion] = useState(0);
    const refreshLogHighlights = useCallback(() => setHighlightVersion(v => v + 1), []);
    
    // 1. Audio System
    const audioEffects = useAudioEffects();
    const {
        audioCtxRef, initAudio, playMovementSound, playDoorSound, playClickSound,
        playHitImpactSound, playOofSound, playSlashSound, playCleaveSound,
        playSmiteSound, playPierceSound, playStabSound, playArrowHitSound,
        playBuySellSound, playBashSound, playKillSound, playLevelSound,
        playIncantationSound, stopIncantationSound, playMagicExplosionSound,
        playCommMessageSound, triggerHaptic, playEffect,
        playSound, playRandomSound,
        playAchievementSound, playEventMoveSound, playWearSound, playRemoveSound, playLoadFlagSound, playRideSound, playStopRidingSound
    } = audioEffects;

    // 2. Global State
    const { vitals: v, game: s } = useGameProviderState({
        playCommMessageSound,
        playCombatHitSound: playHitImpactSound,
        playLevelUpSound: playLevelSound,
        playTravelPointSound: () => playEffect('travelpoint')
    });

    // Discord Activity SDK Integration
    const discordActivity = useDiscordActivity();

    const ui = useUIStore();
    const settingsStore = useSettingsStore();
    const mapperRef = useRef<MapperRef>(null);

    // 3. Logic Hooks
    const env = useEnvironment({
        lighting: s.lighting || 'none', setLighting: s.setLighting,
        lightningEnabled: s.lightningEnabled, setLightningEnabled: s.setLightningEnabled,
        weather: s.weather || 'none', setWeather: s.setWeather,
        isFoggy: s.isFoggy, setIsFoggy: s.setIsFoggy,
        mood: s.mood, setMood: s.setMood,
        spellSpeed: s.spellSpeed, setSpellSpeed: s.setSpellSpeed,
        alertness: s.alertness, setAlertness: s.setAlertness
    });

    // --- State Refs ---
    const inCombatRef = useRef(false);
    const roomNameRef = useRef<string | null>(null);
    const pendingGmcpCommRef = useRef<{ sender: string; chan: string; msg?: string } | null>(null);
    const lastCommIdBySenderRef = useRef(new Map<string, string>());
    const lastCommMsgIdRef = useRef<string | null>(null);
    const lastCommTimeRef = useRef(0);
    const isSoundEnabledRef = useRef(true);
    const soundTriggersRef = useRef<any[]>([]);
    const captureStage = useRef<any>('none');
    const captureOwnerDrawer = useRef<any>('none');
    const nextCommandIsSilent = useRef(false);

    const viewport = useViewport(s.uiMode, s.disableSmoothScroll, s.isImmersionMode, s.fontFamily, s.isTimestampEnabled, s.isNewbieMode);
    useMobileReadabilityDefault(viewport.isMobile);
    const mode = useModeStore();
    const session = useSessionStore();
    const { sessionMode, setSessionMode, replayHUDState, setReplayHUDState, isSilentReplay } = session;

    // 3. Ambient Controller (Must be after state initialization)
    useAmbientController(s.gameState, s.accountState.stage, sessionMode);

    // 4. Session & Replayer
    const replayMsg = useReplayMessages();
    const activeLog = mode.activeView === 'self' ? s.userSession.log : s.spectateSession.log;
    
    // Stable message routing: ensure snoop lines always land in the spectate bucket 
    // regardless of which view is currently active. This prevents "leaking" snoop 
    // data into the main log or losing our own tells while viewing the target.
    const routedAddMessage = React.useCallback((type: MessageType, text: string, extra?: any, mid?: string, isRoomName?: boolean, precalculated?: any, shopItem?: any, practiceSkill?: any, practiceHeader?: any, isSystem?: boolean, replyTarget?: string, replyCommand?: string, commSender?: string, commAction?: string, commText?: string, commColor?: string, commSenderTokens?: any, commTextTokens?: any, providedCombatSide?: any, providedIsHitImpact?: boolean, providedIsDamageImpact?: boolean, providedIsAvoidDamageImpact?: boolean, providedIsMissImpact?: boolean, providedIsHitterImpact?: boolean, providedIsSnoop?: boolean, providedIsSnoopInput?: boolean, providedIsRipMessage?: boolean, providedIsSocial?: boolean, resourceGain?: import('../types').ResourceGain, providedIsMagicRipple?: boolean) => {
        const textOnly = (precalculated?.textOnly || text || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
        const looksLikePrompt = textOnly.length <= 80 && (
            type === 'prompt' ||
            textOnly === '>' ||
            (textOnly.endsWith('>') && /(?:^|[\s\[\]!(*>])(?:HP|MA|MV|SP):\w+/i.test(textOnly))
        );

        const isBlankLine = textOnly.length === 0;

        // Spectate snoop output is routed to the target log, but MUME also sends
        // the observer's prompt/spacer between snoop bursts. Keep that boundary
        // useful for parsers while preventing USERS log prompt spam.
        if (mode.isSpectating && !providedIsSnoop && (looksLikePrompt || isBlankLine)) {
            return;
        }

        // Bump activity for atmospheric effects
        s.bumpActivity();

        const args = [type, text, extra, mid, isRoomName, precalculated, shopItem, practiceSkill, practiceHeader, isSystem, replyTarget, replyCommand, commSender, commAction, commText, commColor, commSenderTokens, commTextTokens, providedCombatSide, providedIsHitImpact, providedIsDamageImpact, providedIsAvoidDamageImpact, providedIsMissImpact, providedIsHitterImpact, providedIsSnoop, providedIsSnoopInput, providedIsRipMessage, providedIsSocial, resourceGain, providedIsMagicRipple] as const;
        if (type === 'snoop' || type === 'snoop-command' || type === 'snoop-vitals' || providedIsSnoop) {
            (s.spectateSession.log.addMessage as any)(...args);
        } else {
            (s.userSession.log.addMessage as any)(...args);
        }
    }, [s.userSession.log, s.spectateSession.log, s.bumpActivity, mode.isSpectating]);

    const { addSystemMessage, clearLog } = activeLog;
    const addMessage = routedAddMessage; // Use the router for the parser

    // 5. Networking
    const telnetRef = useRef<any>(null);
    const executeCommandRef = useRef<any>(null);
    const sendGMCPProxy = useCallback((pkg: string, data: any = null) => {
        if (telnetRef.current) {
            telnetRef.current.sendGMCP(pkg, data);
        }
    }, []);
    const sendCommandProxy = useCallback((cmd: string) => {
        telnetRef.current?.sendCommand(cmd);
    }, []);
    const sendSilentCommandProxy = useCallback((cmd: string) => {
        executeCommandRef.current?.(cmd, true, true, false, true);
    }, []);

    const handleSaveMumeEdit = useCallback((text: string) => {
        if (s.mumeEditState.key && telnetRef.current) {
            const editId = Number(s.mumeEditState.key);
            telnetRef.current.sendGMCP("Mume.Client.Write", {
                id: isNaN(editId) ? s.mumeEditState.key : editId,
                text: text
            });
        }
        s.setMumeEditState(prev => ({ ...prev, isOpen: false, context: null }));
    }, [s.mumeEditState.key, s.setMumeEditState]);

    // Remote editing is a GMCP session; cancellation must release its server ID.
    const handleCancelMumeEdit = useCallback(() => {
        if (s.mumeEditState.key && telnetRef.current) {
            const editId = Number(s.mumeEditState.key);
            telnetRef.current.sendGMCP('MUME.Client.CancelEdit', {
                id: isNaN(editId) ? s.mumeEditState.key : editId
            });
        }
        s.setMumeEditState(prev => ({ ...prev, isOpen: false, context: null }));
    }, [s.mumeEditState.key, s.setMumeEditState]);

    const gmcpHandlers = useGmcpHandlers({
        mapperRef: mapperRef, roomDescRef: s.userSession.game.roomDescRef,
        setCurrentTerrain: s.userSession.game.setCurrentTerrain,
        setRoomChars: s.userSession.game.setRoomChars,
        setRoomItems: s.userSession.game.setRoomItems, characterName: s.userSession.game.characterName,
        setAbilities: s.userSession.game.setAbilities, addMessage, setCharacterName: s.userSession.game.setCharacterName,
        setPlayerPosition: s.userSession.game.setPlayerPosition,
        setInCombat: s.userSession.game.setInCombat,
        setRoomName: s.userSession.game.setRoomName,
        setRoomDesc: s.userSession.game.setRoomDesc,
        setRoomZone: s.userSession.game.setRoomZone,
        setRoomExits: s.userSession.game.setRoomExits, setDiscoveredItems: s.userSession.game.setDiscoveredItems,
        setMood: s.setMood,
        setSpellSpeed: s.setSpellSpeed,
        setAlertness: s.setAlertness,
        setBufferName: s.userSession.vitals.setBufferName, setPlayerHealthStatus: s.userSession.vitals.setPlayerHealthStatus,
        setOpponentHealthStatus: s.userSession.vitals.setOpponentHealthStatus,
        setBufferHealthStatus: s.userSession.vitals.setBufferHealthStatus, setOpponentName: s.userSession.vitals.setOpponentName,
        setCharacterInfo: s.userSession.vitals.setCharacterInfo, characterInfo: s.userSession.vitals.characterInfo, opponentName: s.userSession.vitals.opponentName,
        bufferName: s.userSession.vitals.bufferName, roomChars: s.userSession.game.roomChars, roomPlayers: s.userSession.game.roomPlayers, roomNpcs: s.userSession.game.roomNpcs, setGroupMembers: s.userSession.vitals.setGroupMembers,
        setMumeEditState: s.setMumeEditState, setWhoList: s.userSession.game.setWhoList, setWhereList: s.userSession.game.setWhereList,
        opponentId: s.userSession.vitals.opponentId, setOpponentId: s.userSession.vitals.setOpponentId,
        detectLighting: env.detectLighting,
        playMovementSound, playDoorSound, playAchievementSound, playEventMoveSound, playEffect, setWeather: s.userSession.game.setWeather, setIsFoggy: s.userSession.game.setIsFoggy, 
        setStats: s.userSession.vitals.setStats, // ALWAYS update user session with real GMCP
        playerPositionRef: s.userSession.game.playerPositionRef, setIsRiding: s.userSession.game.setIsRiding, isRidingRef: s.userSession.game.isRidingRef, isSpectateMode: s.isSpectateMode, inlineCategories: s.inlineCategories,
        registerEntity: s.registry.registerEntity,
        sendGMCP: sendGMCPProxy,
        sendSilentCommand: sendSilentCommandProxy,
        pendingGmcpCommRef,
        gameTime: s.gameTime,
        setGameTime: s.setGameTime
    });

    // Stable ref to gmcpHandlers so replay onData can dispatch without stale closures.
    const gmcpHandlersRef = useRef(gmcpHandlers);
    useEffect(() => { gmcpHandlersRef.current = gmcpHandlers; }, [gmcpHandlers]);

    // Mirrors useTelnet.onGmcp but without server setup calls — routes GMCP from replay
    // log entries to the same handlers that live data uses (map, lighting, vitals, music).
    const dispatchReplayGmcp = useCallback((pkg: string, dataStr: string) => {
        const h = gmcpHandlersRef.current as any;
        let parsed: any = null;
        try { parsed = JSON.parse(dataStr); } catch (_) {}
        const pkgLower = pkg.toLowerCase();
        const isRoomCharsFullSet = [
            'room.chars',
            'room.chars.set',
            'room.chars.list',
            'room.players',
            'room.npcs',
            'mume.client.chars'
        ].includes(pkgLower);
        const isRoomCharAdd = [
            'room.chars.add',
            'room.char.add',
            'room.players.add',
            'room.npcs.add',
            'room.addplayer',
            'room.addnpc',
            'room.addchar'
        ].includes(pkgLower);
        const isRoomCharUpdate = [
            'room.chars.update',
            'room.char.update',
            'room.players.update',
            'room.npcs.update'
        ].includes(pkgLower);
        const isRoomCharRemove = [
            'room.chars.remove',
            'room.char.remove',
            'room.players.remove',
            'room.npcs.remove',
            'room.removeplayer',
            'room.removenpc',
            'room.removechar'
        ].includes(pkgLower);

        if (pkg.startsWith('Char.Vitals')) h.onCharVitals?.(parsed);
        else if (pkg.startsWith('Room.Info')) h.onRoomInfo?.(parsed);
        else if (pkgLower === 'group.set' || pkgLower === 'group') h.onGroupSet?.(parsed);
        else if (pkgLower === 'group.add') h.onGroupAdd?.(parsed);
        else if (pkgLower === 'group.update') h.onGroupUpdate?.(parsed);
        else if (pkgLower === 'group.remove') h.onGroupRemove?.(parsed);
        else if (isRoomCharAdd) h.onAddChar?.(parsed);
        else if (isRoomCharUpdate) h.onUpdateChar?.(parsed);
        else if (isRoomCharRemove) h.onRemoveChar?.(parsed);
        else if (pkg.startsWith('Room.Players') && isRoomCharsFullSet) h.onRoomPlayers?.(parsed);
        else if (isRoomCharsFullSet) h.onRoomNpcs?.(parsed);

        // Generic routing for remaining packages (Char.Ride, Mume.MumeEdit, etc.)
        const parts = pkg.split('.');
        const handlerName = `on${parts[0]}${parts[parts.length - 1]}`;
        if (!pkgLower.startsWith('group.') && h[handlerName]) h[handlerName](parsed);
    }, []);

    const replayer = useSessionReplayer(useCallback((type, payload, isPrivacyMode, isSilent = false) => {
        if (type === 'gmcp') {
            // Always process GMCP — including during silent rehydration (seek) so that
            // map position, vitals, and lighting are correct at the seek target.
            const { pkg, data } = payload as { pkg: string; data: string };
            dispatchReplayGmcp(pkg, data);
            return;
        }

        if (isSilent) return; // Don't add messages during silent rehydration

        if (type === 'rx') {
            if (typeof payload === 'object' && payload.text) {
                // Pre-processed message — inject directly into sandboxed replay store
                replayMsg.addMessage(
                    payload.type, payload.text, payload.extra, payload.mid,
                    payload.isRoomName, payload.precalculated,
                    payload.shopItem, payload.practiceSkill, payload.practiceHeader,
                    false,
                    payload.replyTarget, payload.replyCommand,
                    payload.commSender, payload.commAction, payload.commText, payload.commColor,
                    undefined, undefined,
                    payload.providedCombatSide, payload.providedIsHitImpact,
                    payload.providedIsDamageImpact, payload.providedIsAvoidDamageImpact,
                    payload.providedIsMissImpact, payload.providedIsHitterImpact,
                    payload.providedIsSnoop, payload.providedIsSnoopInput,
                    payload.providedIsRipMessage, payload.providedIsSocial ?? payload.isSocial
                );
            } else {
                // Raw text (older logs) — add as plain game message, no parser
                const text = typeof payload === 'string' ? payload : new TextDecoder().decode(new Uint8Array(payload));
                replayMsg.addMessage('game', text);
            }
        } else if (type === 'tx') {
            const cmd = typeof payload === 'string' ? payload : String(payload);
            replayMsg.addMessage('user', cmd);
        }
    }, [replayMsg.addMessage, dispatchReplayGmcp]));

    // 5. Telnet & Networking
    const gameStateRef = React.useRef(s.gameState);
    React.useEffect(() => { gameStateRef.current = s.gameState; }, [s.gameState]);

    const telnet = useTelnet({
        connectionUrl: settingsStore.connectionUrl,
        processLine: (line, tokens, chunkEffects) => {
            return parserRef.current?.processLine(line, tokens, chunkEffects) ?? null;
        },
        // A single Telnet chunk can route lines to either session log (for example,
        // when snooped output is mixed with the player's own output).
        getGameState: () => gameStateRef.current,
        recordEntry: (type, data) => s.userSession.recorder.recordEntry(type, data),
        setPrompt: v.setActivePrompt,
        onCharNameChange: gmcpHandlers.onCharNameChange,
        onPositionChange: gmcpHandlers.onPositionChange,
        handlers: {
            setStatus: s.setStatus,
            setStats: s.setStats,
            setWeather: s.setWeather,
            setIsFoggy: s.setIsFoggy,
            setInCombat: s.setInCombat,
            addMessage,
            detectLighting: env.detectLighting,
            addDiagnosticLog: ui.addDiagnosticLog,
            onEchoChange: (visible: boolean) => {
                console.log('[GameContext] onEchoChange:', visible);
                s.setIsPasswordMode(!visible);
            },
            ...gmcpHandlers
        }
    });

    useEffect(() => {
        telnetRef.current = telnet;
    }, [telnet]);

    // Scope per-character stores (magic keys, effect timers) to the active character.
    useEffect(() => {
        const name = s.characterName;
        useSettingsStore.getState().setCurrentCharacter(name);
        useEffectTimerStore.getState().setCurrentCharacter(name);
    }, [s.characterName]);

    const previousSpectateTimerTargetRef = useRef(mode.spectateTarget);
    useEffect(() => {
        if (previousSpectateTimerTargetRef.current === mode.spectateTarget) return;
        previousSpectateTimerTargetRef.current = mode.spectateTarget;
        resetSpectateEffectTimerParser();
    }, [mode.spectateTarget]);

    // --- Always-on recording: auto-start on connect, auto-save on disconnect ---
    const previousStatusRef = useRef(s.status);
    useEffect(() => {
        if (s.gameState !== 'playing' || s.status !== 'connected') useTutorialHintStore.getState().clear();
    }, [s.gameState, s.status]);
    useEffect(() => gmcpBus.on('Session.Start', useTutorialHintStore.getState().clear), []);
    useEffect(() => {
        if (s.status === 'connected') {
            s.userSession.recorder.startRecording(s.characterName || undefined, 'user');
        } else if (s.status === 'disconnected') {
            if (s.userSession.recorder.isRecording) {
                s.userSession.recorder.stopAndSave(s.characterName || undefined);
            }

            if (previousStatusRef.current !== 'disconnected') {
                s.setGameState('account');
                s.setAccountState(prev => ({
                    ...prev,
                    stage: 'login',
                    currentPrompt: undefined,
                    loginError: undefined,
                    isCreatingAccount: false,
                    creationPrompt: undefined,
                    selectedCharacter: null,
                    charCapture: null
                }));
                s.setIsPasswordMode(false);
                v.setActivePrompt(null);
                captureStage.current = 'none' as any;
            }
        }

        previousStatusRef.current = s.status;
    }, [s.status]); // eslint-disable-line react-hooks/exhaustive-deps

    const spectateBuffer = useSpectateBuffer();
    const noopSound = useCallback(() => {}, []);

    useEffect(() => {
        if (!mode.isSpectating) {
            spectateBuffer.clear();
        }
    }, [mode.isSpectating, spectateBuffer.clear]);

    // --- DVR: sync vitals/weather/audio state with buffer position ---
    const { recordHit, recordOof, recordClick } = useSpectateBufferSync({
        isSpectating: mode.isSpectating,
        spectateTarget: mode.spectateTarget,
        displayCutoff: spectateBuffer.displayCutoff,
        isLive: spectateBuffer.isLive,
        isPlaying: spectateBuffer.isPlaying,
        playHitImpactSound: mode.activeView === 'target' ? playHitImpactSound : noopSound,
        playOofSound: mode.activeView === 'target' ? playOofSound : noopSound,
        playClickSound: mode.activeView === 'target' ? playClickSound : noopSound,
    });

    // Wrapped spectate sounds: record every snooped event, but only play when the
    // target channel is the visible live channel.
    const playHitImpactSoundSpectate = useCallback((modifier?: any) => {
        recordHit(modifier);
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playHitImpactSound(modifier);
    }, [playHitImpactSound, mode.isSpectating, mode.activeView, recordHit, spectateBuffer.isLive]);

    const playOofSoundSpectate = useCallback(() => {
        recordOof();
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playOofSound();
    }, [playOofSound, mode.isSpectating, mode.activeView, recordOof, spectateBuffer.isLive]);

    const playNearbyCombatSoundSpectate = useCallback((name: string, options?: { filterFrequency?: number, volumeMultiplier?: number }) => {
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playEffect(name, options);
    }, [playEffect, mode.isSpectating, mode.activeView, spectateBuffer.isLive]);

    const playIncantationSoundSpectate = useCallback(() => {
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playIncantationSound();
    }, [playIncantationSound, mode.isSpectating, mode.activeView, spectateBuffer.isLive]);

    const playSpellEffectSpectate = useCallback((name: string) => {
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playEffect(name);
    }, [playEffect, mode.isSpectating, mode.activeView, spectateBuffer.isLive]);

    const playClickSoundSpectate = useCallback(() => {
        recordClick();
        if (!mode.isSpectating || mode.activeView !== 'target' || !spectateBuffer.isLive) return;
        playClickSound();
    }, [playClickSound, mode.isSpectating, mode.activeView, recordClick, spectateBuffer.isLive]);

    // --- DVR: track GMCP room-info snapshots so seeking replays the correct map state ---
    const spectateRoomSnapshotsRef = useRef<Array<{ timestamp: number; detail: any }>>([]);

    useEffect(() => {
        if (!mode.isSpectating) {
            spectateRoomSnapshotsRef.current = [];
            return;
        }
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            spectateRoomSnapshotsRef.current.push({ timestamp: Date.now(), detail });
            // Only forward to mapper when watching live; buffer restore handles the non-live case
            if (spectateBuffer.isLive) {
                window.dispatchEvent(new CustomEvent('mume-gmcp-room-info', { detail }));
            }
        };
        window.addEventListener('mume-spectate-room-update', handler);
        return () => window.removeEventListener('mume-spectate-room-update', handler);
    }, [mode.isSpectating, spectateBuffer.isLive]);

    useEffect(() => {
        if (spectateBuffer.isLive) return;
        const cutoff = spectateBuffer.displayCutoff;
        const snapshots = spectateRoomSnapshotsRef.current;
        let best: { timestamp: number; detail: any } | null = null;
        for (const snap of snapshots) {
            if (snap.timestamp <= cutoff) best = snap;
        }
        if (best) {
            window.dispatchEvent(new CustomEvent('mume-gmcp-room-info', { detail: best.detail }));
        }
    }, [spectateBuffer.isLive, spectateBuffer.displayCutoff]);

    // --- Always-on spectate recording: auto-start/stop with spectate session ---
    useEffect(() => {
        if (mode.isSpectating) {
            s.spectateSession.recorder.startRecording(s.characterName || undefined, 'spectate', mode.spectateTarget || undefined);
        } else {
            if (s.spectateSession.recorder.isRecording) {
                s.spectateSession.recorder.stopAndSave();
            }
            spectateBuffer.clear();
        }
    }, [mode.isSpectating]); // eslint-disable-line react-hooks/exhaustive-deps

    // --- Record snooped GMCP events into spectate session log for replay ---
    // Room.Info and Room.UpdateExits arrive as text lines (via parseLogGmcp), never as
    // structured GMCP entries, so they would be absent from the log and the map/music
    // would not update during replay. Subscribe here and persist them as 'gmcp' entries
    // so that dispatchReplayGmcp can route them to onRoomInfo / onRoomUpdateExits.
    useEffect(() => {
        if (!mode.isSpectating) return;
        const unsubs = (['Room.Info', 'Room.UpdateExits'] as const).map(event =>
            gmcpBus.on(event, (data: any) => {
                if (!data.isSnooped) return;
                s.spectateSession.recorder.recordEntry('gmcp', {
                    pkg: event,
                    data: JSON.stringify(data)
                });
            })
        );
        return () => unsubs.forEach(u => u());
    }, [mode.isSpectating]); // eslint-disable-line react-hooks/exhaustive-deps

    // --- Replay session lifecycle: drive sessionMode from replayer.log ---
    useEffect(() => {
        if (replayer.log) {
            setSessionMode('replay');
        } else {
            setSessionMode('live');
            replayMsg.clearMessages();
        }
    }, [replayer.log]); // eslint-disable-line react-hooks/exhaustive-deps

    // --- State Synchronization ---
    const previousInputGameState = useRef(s.gameState);
    useLayoutEffect(() => {
        if (s.gameState === 'playing' && previousInputGameState.current !== 'playing') {
            useInputStore.getState().setInput('');
        }
        previousInputGameState.current = s.gameState;
    }, [s.gameState]);
    useEffect(() => {
        // Safety: ensure password mode is reset when entering game
        if (s.gameState === 'playing' && s.isPasswordMode) {
            console.log('[GameContext] Resetting isPasswordMode for playing state');
            s.setIsPasswordMode(false);
        }
    }, [s.gameState]);

    useEffect(() => {
        if (s.isPasswordMode) {
            console.log('[GameContext] isPasswordMode is now TRUE (Input masked)');
        } else {
            console.log('[GameContext] isPasswordMode is now FALSE (Input visible)');
        }
    }, [s.isPasswordMode]);

    // 6. Final Controller & Parser
    const { spatButtons, setSpatButtons, triggerSpitManual } = useSpatButtons(useRef<HTMLDivElement>(null), triggerHaptic);
    const practice = usePracticeHandler(s.userSession.game.setAbilities, s.userSession.game.setPracticeLines);
    const spectatePractice = usePracticeHandler(s.spectateSession.game.setAbilities, s.spectateSession.game.setPracticeLines, false);
    React.useEffect(() => {
        const nextSession = s.gameState === 'playing' && s.characterName ? s.characterName : null;
        const reset = () => {
            usePanelDataStore.getState().setSession(null);
            usePanelDataStore.getState().setSession(nextSession);
            practice.setPracticeData(null);
            s.userSession.game.setAbilities({});
            s.userSession.game.setInventoryLines([]);
            s.userSession.game.setEqLines([]);
        };
        if (usePanelDataStore.getState().session !== nextSession) reset();
        return gmcpBus.on('Session.Start', reset);
    }, [s.gameState, s.characterName]);
    const activePractice = mode.isSpectating && mode.activeView === 'target' ? spectatePractice : practice;
    const previousSpectatePanelTargetRef = useRef(mode.spectateTarget);
    useEffect(() => {
        if (previousSpectatePanelTargetRef.current === mode.spectateTarget) return;
        previousSpectatePanelTargetRef.current = mode.spectateTarget;
        s.spectateSession.game.setInventoryLines([]);
        s.spectateSession.game.setEqLines([]);
        s.spectateSession.game.setPracticeLines([]);
        s.spectateSession.game.setAbilities({});
        s.spectateSession.game.setContainerContents({});
        spectatePractice.setPracticeData(null);
        spectatePractice.setIsPracticeActive(false);
    }, [
        mode.spectateTarget,
        s.spectateSession.game.setInventoryLines,
        s.spectateSession.game.setEqLines,
        s.spectateSession.game.setPracticeLines,
        s.spectateSession.game.setAbilities,
        s.spectateSession.game.setContainerContents,
        spectatePractice.setPracticeData,
        spectatePractice.setIsPracticeActive
    ]);
    const btn = useButtons({
        abilities: s.abilities,
        characterClass: s.characterClass,
        characterName: s.characterName,
        characterInfo: v.characterInfo,
        target: v.target,
        inlineCategories: s.inlineCategories,
        practiceData: activePractice.practiceData
    });
    useEffect(() => {
        btn.setAddMessage(addMessage);
    }, [btn, addMessage]);
    const joystick = useJoystick(triggerHaptic, s.roomExits, playClickSound, v.target);
    const editor = useButtonEditor(btn);
    const help = useHelpHandler();
    const quests = useQuestsHandler(s.setQuests, s.quests.activeQuests);
    const keywordOverrides = useKeywordOverrides();
    const openKeywordEdit = useCallback((context: string, displayText: string) => {
        ui.setKeywordEditState({ context, displayText });
    }, [ui]);
    const parserExecuteCommandRef = useRef<null | ((command: string, echo?: boolean, fromMacro?: boolean, silent?: boolean, fromDrawer?: boolean) => void)>(null);

    const deps: UseGameParserDeps = useMemo(() => ({
        // Basic Actions
        addMessage,
        addSystemMessage,
        clearLog,
        executeCommandRef: parserExecuteCommandRef,
        
        // Mapper/World
        mapperRef: mapperRef,
        setDeathRoomId: (id: string | null) => {}, // Placeholder

        // Handlers
        practiceHandler: practice,
        spectatePracticeHandler: spectatePractice,
        questsHandler: quests,
        helpHandler: help,
        keywordOverrides: keywordOverrides.overrides,

        // Audio/Visual
        playEffect,
        playHitImpactSound,
        playOofSound,
        playSpectateHitImpactSound: playHitImpactSoundSpectate,
        playSpectateOofSound: playOofSoundSpectate,
        playSpectateNearbyCombatSound: playNearbyCombatSoundSpectate,
        playSpectateIncantationSound: playIncantationSoundSpectate,
        playSpectateSpellEffect: playSpellEffectSpectate,
        playKillSound,
        playLevelSound,
        playClickSound: playClickSoundSpectate,
        playSlashSound,
        playCleaveSound,
        playSmiteSound,
        playPierceSound,
        playStabSound,
        playArrowHitSound,
        playCommMessageSound,
        playBuySellSound,
        playBashSound,
        playIncantationSound,
        stopIncantationSound,
        playMagicExplosionSound,
        playDoorSound,
        playMovementSound,
        playWearSound,
        playRemoveSound,
        playRideSound,
        playStopRidingSound,
        triggerHaptic,
        triggerXpTicker: v.triggerXpTicker,
        triggerTpTicker: v.triggerTpTicker,

        // State Refs
        sessionMode: session.sessionMode,
        inCombatRef,
        roomDescRef: s.roomDescRef,
        roomNameRef,
        pendingGmcpCommRef,
        lastCommIdBySenderRef,
        lastCommMsgIdRef,
        lastCommTimeRef,
        isSoundEnabledRef,
        soundTriggersRef,
        captureStage,
        captureOwnerDrawer,
        accountStageRef: s.accountStageRef,
        actionsRef: s.actionsRef,

        // UI/Visibility
        isMobile: viewport.isMobile,
        isNewbieMode: s.isNewbieMode,
        drawer: ui.drawer,

        // Session/Game Data
        gameState: s.gameState as any,
        setGameState: s.setGameState,
        characterName: s.characterName,
        spectateCharacterName: s.spectateCharacterName,
        groupMembers: v.groupMembers,
        activeGroupMembers: v.groupMembers,
        isSpectateMode: s.isSpectateMode,
        activeView: mode.activeView,
        spectateTarget: s.spectateTarget,
        spectateRoomName: s.spectateRoomName,
        spectateRoomDesc: s.spectateRoomDesc,
        activePrompt: v.activePrompt,
        gameTime: s.gameTime,
        accountState: s.accountState,
        inlineCategories: s.inlineCategories,
        spectateQueue: s.spectateQueue,
        setSpectateQueue: s.setSpectateQueue,
        lastSnoopStartTime: s.lastSnoopStartTime,
        setLastSnoopStartTime: s.setLastSnoopStartTime,
        objectColor: settingsStore.objectColor,
        npcColor: settingsStore.npcColor,
        playerColor: settingsStore.playerColor,
        roomColor: settingsStore.roomColor,
        roomPlayers: s.roomPlayers,
        roomNpcs: s.roomNpcs,
        roomItems: s.roomItems,
        bufferName: v.bufferName,
        target: v.target,
        selectedObjectIds: s.selectedObjectIds,

        // Setters
        setMood: s.setMood,
        setPlayerPosition: s.setPlayerPosition,
        setEntities: s.setEntities,
        setDiscoveredItems: s.setDiscoveredItems,
        setQuests: s.setQuests,
        setIsPasswordMode: s.setIsPasswordMode,
        setAccountState: s.setAccountState,
        setIsSpectateMode: mode.setIsSpectating,
        setGameTime: s.setGameTime,
        setRoomNum: s.userSession.game.setRoomNum,
        setUserRoomNum: s.userSession.game.setRoomNum,
        setWeather: s.setWeather,
        setIsFoggy: s.setIsFoggy,
        setLightningEnabled: s.setLightningEnabled,
        
        // Spectate Setters
        setSpectateStats: s.setSpectateStats,
        setSpectateWaiting: s.setSpectateWaiting,
        setSpectateCharacterName: s.setSpectateCharacterName,
        setSpectatePosition: s.setSpectatePosition,
        setSpectateInCombat: s.setSpectateInCombat,
        setSpectateOpponentName: s.setSpectateOpponentName,
        setSpectateOpponentStatus: s.setSpectateOpponentStatus,
        setSpectateRoomNum: s.setSpectateRoomNum,
        setSpectateRoomName: s.setSpectateRoomName,
        setSpectateRoomDesc: s.setSpectateRoomDesc,
        setSpectateRoomZone: s.setSpectateRoomZone,
        setSpectateActivePrompt: s.setSpectateActivePrompt,
        setSpectateWeather: s.setSpectateWeather,
        setSpectateIsFoggy: s.setSpectateIsFoggy,
        setSpectateLightningEnabled: s.spectateSession.game.setLightningEnabled,
        // Drawer Setters
        setInventoryLines: s.setInventoryLines,
        setEqLines: s.setEqLines,
        setStatsLines: s.setStatsLines,
        setPracticeLines: s.setPracticeLines,
        setWhoLines: s.setWhoLines,
        setWhereLines: s.setWhereLines,
        setScoreLines: s.setScoreLines,
        setInfoLines: s.setInfoLines,
        setQuestLines: s.setQuestLines,
        setAchievementLines: s.setAchievementLines,
        whoList: s.active.game.whoList,
        whereList: s.active.game.whereList,
        setWhoList: s.active.game.setWhoList,
        setWhereList: s.active.game.setWhereList,
        
        captureSession: s.active.game.captureSession,
        setCaptureSession: s.active.game.setCaptureSession,
        captureSessionRef: s.active.game.captureSessionRef,

        sendCommand: sendCommandProxy,
        setInput: s.setInput,

        // Others
        setPopoverState: ui.setPopoverState,
        addDiagnosticLog: ui.addDiagnosticLog,
        registerEntity: s.registry.registerEntity,
        entities: s.registry.entities,
        entitiesRef: s.registry.entitiesRef,
        ansiConvert,
        btn,
        quests: s.quests,
        practice: practice,
        help: help
    }), [s, v, ui, viewport, settingsStore, mode, addMessage, addSystemMessage, clearLog, playHitImpactSound, playOofSound, playHitImpactSoundSpectate, playOofSoundSpectate, playNearbyCombatSoundSpectate, playIncantationSoundSpectate, playSpellEffectSpectate, playClickSoundSpectate, playSlashSound, playCleaveSound, playSmiteSound, playPierceSound, playStabSound, playArrowHitSound, playCommMessageSound, playBuySellSound, playBashSound, playIncantationSound, stopIncantationSound, playMagicExplosionSound, playDoorSound, playMovementSound, playWearSound, playRemoveSound, playRideSound, playStopRidingSound, triggerHaptic, playEffect, playKillSound, playLevelSound, practice, spectatePractice, quests, help, keywordOverrides, btn, session.sessionMode, mapperRef]);


    const parser = useGameParser(deps, s.userSession, s.spectateSession);
    const parserRef = useRef(parser);
    useEffect(() => { parserRef.current = parser; }, [parser]);

    const sessionManager = useSessionManager({
        status: s.status,
        activePrompt: v.activePrompt?.text || '',
        addSystemMessage,
        telnetSendCommand: telnet.send,
        telnetConnect: telnet.connect,
        groupMembers: v.groupMembers,
        spatButtons,
        triggerSpitManual,
        gameState: s.gameState as any,
        accountStage: s.accountState.stage as any,
        isPasswordMode: s.isPasswordMode
    });

    const uiValue: UIContextType = useMemo(() => {
        const requestDrawerRefresh = (drawer: DrawerType) => {
            if (drawer === 'equipment') {
                const gearCommand = ui.gearTab === 'worn' ? 'eq' : ui.gearTab === 'inv' ? 'inv' : 'look';
                executeCommandRef.current?.(gearCommand, true, true, false, true);
            } else if (drawer === 'character') {
                if (ui.charTab === 'quests') executeCommandRef.current?.('quest', true, true, false, true);
                else if (ui.charTab === 'skills') executeCommandRef.current?.('practice', true, true, false, true);
                else if (ui.charTab === 'achievements') executeCommandRef.current?.('achievement', true, true, false, true);
            }
        };

        return {
            ui: {
            drawer: ui.drawer,
            isDrawerPeeking: ui.isDrawerPeeking,
            peekingDrawer: ui.isDrawerPeeking ? (ui.drawer as any) : 'none',
            setManagerOpen: ui.setManagerOpen,
            mapExpanded: ui.mapExpanded,
            isMenuOpen: ui.isMenuOpen,
            isSetMenuOpen: ui.isSetMenuOpen,
            isShaperOpen: ui.isShaperOpen,
            isShaperAccessOpen: ui.isShaperAccessOpen,
            menuView: ui.menuView,
            mapMode: ui.mapMode,
            peekingSource: 'none' as any,
            showMapperToolbar: settingsStore.showMapperToolbar,
            characterTab: ui.characterTab,
            managerSelectedSet: ui.managerSelectedSet,
        },
        setUI: ui.setUI as any,
        popoverState: ui.popoverState,
        setPopoverState: ui.setPopoverState,
        isSettingsOpen: ui.isSettingsOpen,
        setIsSettingsOpen: ui.setIsSettingsOpen,
        isLibraryOpen: ui.isLibraryOpen,
        setIsLibraryOpen: ui.setIsLibraryOpen,
        settingsTab: ui.settingsTab,
        setSettingsTab: ui.setSettingsTab,
        controlsSubTab: ui.controlsSubTab,
        setControlsSubTab: ui.setControlsSubTab,
        setIsMapExpanded: ui.setMapExpanded,
        setIsSetManagerOpen: (open: boolean) => ui.setUI({ setManagerOpen: open }),
        setManagerSelectedSet: ui.setManagerSelectedSet,
        setShowMapperToolbar: settingsStore.setShowMapperToolbar,
        gearTab: ui.gearTab,
        setGearTab: ui.setGearTab,
        charTab: ui.charTab,
        setCharTab: ui.setCharTab,
        handleTabClick: (drawer: 'none' | 'account' | 'character' | 'equipment' | 'status') => {
            if (viewport.isMobile) {
                if (drawer === 'account') {
                    ui.setDrawer('account');
                } else if (drawer === 'character') {
                    const anchorRect = typeof window === 'undefined'
                        ? null
                        : { left: window.innerWidth / 2, top: window.innerHeight * 0.52, width: 0, height: 0 };
                    ui.setDrawer('none');
                    ui.setMapExpanded(true);
                    useCharacterCardStore.getState().open(anchorRect);
                } else {
                    ui.setDrawer('none');
                    ui.setMapExpanded(true);
                }
                return;
            }
            if (drawer === 'none') {
                const defaultDrawer = s.gameState === 'account' && s.userSession.mode !== 'replay' ? 'account' : 'status';
                ui.setDrawer(viewport.isMobile ? 'none' : defaultDrawer);
                return;
            }
            if (ui.drawer === drawer) {
                requestDrawerRefresh(drawer);
                return;
            }

            ui.setDrawer(drawer);
            requestDrawerRefresh(drawer);
            playEffect('drawertab');
            if (viewport.isMobile) {
                ui.setMapExpanded(false);
            }
        },
        displayInventoryLines: s.inventoryLines,
        displayEqLines: s.eqLines,
        statsLines: s.statsLines,
        scoreLines: s.scoreLines,
        playerLines: [...s.whoLines, ...s.whereLines],
        infoLines: s.infoLines,
        practiceLines: s.practiceLines,
        questLines: s.questLines,
        achievementLines: s.achievementLines,
        whoLines: s.whoLines,
        whereLines: s.whereLines,
        setWhoLines: s.setWhoLines,
        setWhereLines: s.setWhereLines,
        toggleMap: () => {
            if (viewport.isMobile && ui.drawer !== 'none') {
                ui.setDrawer('none');
                ui.setMapExpanded(true);
            } else if (!viewport.isMobile) {
                ui.setMapExpanded(true);
            } else {
                ui.setMapExpanded(!ui.mapExpanded);
            }
            playEffect('drawertab');
        },
        characterName: s.characterName,
        isRecording: s.userSession.recorder.isRecording,
        duration: s.userSession.recorder.duration,
        replayer,
        spectateBuffer,
        };
    }, [ui, s.inventoryLines, s.eqLines, s.statsLines, s.scoreLines, s.infoLines, s.practiceLines, s.questLines, s.achievementLines, s.whoLines, s.whereLines, s.characterName, s.userSession.recorder, settingsStore.showMapperToolbar, settingsStore.setShowMapperToolbar, replayer, spectateBuffer]);

    const controller = useCommandController({
        telnet, addMessage, initAudio, navIntervalRef: { current: null }, mapperRef,
        teleportTargets: settingsStore.teleportTargets, help, 
        captureStage,
        setInventoryLines: s.setInventoryLines, setStatsLines: s.setStatsLines,
        setInfoLines: s.setInfoLines, setAchievementLines: s.setAchievementLines, setScoreLines: s.setScoreLines, setEqLines: s.setEqLines,
        setCommandPreview: s.setCommandPreview, setInput: s.setInput, isNewbieMode: s.isNewbieMode,
        status: s.status, target: v.target, setTarget: v.setTarget, setPendingMove: v.setPendingMove,
        activePrompt: v.activePrompt?.text || '', finalizeCapture: parser.finalizeCapture, popoverState: s.popoverState,
        setPendingFlags: parser.setPendingFlags,
        setPopoverState: s.setPopoverState,
        handleTabClick: uiValue.handleTabClick,
        setGearTab: uiValue.setGearTab,
        setCharTab: uiValue.setCharTab,
        setIsSettingsOpen: ui.setIsSettingsOpen, setSettingsTab: ui.setSettingsTab,
        setIsMapExpanded: s.setIsMapExpanded, setUI: s.setUI as any, viewport, triggerHaptic,
        btn, joystick, wasDraggingRef: { current: false }, ui: s.ui as any,
        actions: s.actions, setActions: s.setActions, practice: activePractice, heldButton: v.heldButton,
        setHeldButton: v.setHeldButton, parley: s.parley, setParley: s.setParley,
        isTrackpadModifierActive: s.isTrackpadModifierActive,
        keywordOverrides: keywordOverrides.overrides, openKeywordEdit, lastCommandContextRef: { current: null },
        entities: s.entities, applyOptimisticChange: s.applyOptimisticChange,
        roomNpcs: s.roomNpcs,
        selectedObjectIds: s.selectedObjectIds, toggleObjectSelection: s.toggleObjectSelection,
        clearObjectSelection: s.clearObjectSelection, playClickSound, playEffect, isSoundEnabled: s.isSoundEnabled,
        waiting: !!v.stats?.conditions?.waiting, recordEntry: s.userSession.recorder.recordEntry, gameState: s.gameState, isPasswordMode: s.isPasswordMode,
        sessionMode, replayer, isSpectateMode: s.isSpectateMode, setIsSpectateMode: mode.setIsSpectating,
        showSpectatePromptInLog: settingsStore.showSpectatePromptInLog,
        setShowSpectatePromptInLog: settingsStore.setShowSpectatePromptInLog,
        isImmersionMode: settingsStore.isImmersionMode,
        
        isHighlighterEnabled: true, setIsHighlighterEnabled: (v) => {}, // Placeholder
        isTimestampEnabled: settingsStore.isTimestampEnabled, setIsTimestampEnabled: settingsStore.setIsTimestampEnabled,
        disableSmoothScroll: settingsStore.disableSmoothScroll, setDisableSmoothScroll: settingsStore.setDisableSmoothScroll,
        showLegacyButtons: false, setShowLegacyButtons: (v) => {}, // Placeholder
        uiMode: settingsStore.uiMode, setUiMode: settingsStore.setUiMode,
        fontFamily: settingsStore.fontFamily, setFontFamily: settingsStore.setFontFamily,
        favorites: settingsStore.favorites, setFavorites: settingsStore.setFavorites,
        accountState: s.accountState, setAccountState: s.setAccountState,
        accountStageRef: s.accountStageRef, clearLog,
        nextCommandIsSilent
    });

    useEffect(() => {
        executeCommandRef.current = controller.executeCommand;
        parserExecuteCommandRef.current = controller.executeCommand;
    }, [controller.executeCommand]);

    useLoginWimpySetup(controller.executeCommand);

    const tokenContextRef = useRef({
        target: v.target,
        roomChars: s.roomChars,
        roomPlayers: s.roomPlayers,
        roomNpcs: s.roomNpcs,
        groupMembers: v.groupMembers,
        roomItems: s.roomItems,
        inventoryLines: s.inventoryLines,
        eqLines: s.eqLines,
        discoveredItems: s.discoveredItems,
        inlineCategories: s.inlineCategories,
        npcColor: settingsStore.npcColor,
        playerColor: settingsStore.playerColor,
        objectColor: settingsStore.objectColor,
        roomColor: settingsStore.roomColor,
        buttons: btn.buttons,
        selectedObjectIds: s.selectedObjectIds,
        whoList: s.userSession.game.whoList,
    });
    tokenContextRef.current = {
        target: v.target,
        roomChars: s.roomChars,
        roomPlayers: s.roomPlayers,
        roomNpcs: s.roomNpcs,
        groupMembers: v.groupMembers,
        roomItems: s.roomItems,
        inventoryLines: s.inventoryLines,
        eqLines: s.eqLines,
        discoveredItems: s.discoveredItems,
        inlineCategories: s.inlineCategories,
        npcColor: settingsStore.npcColor,
        playerColor: settingsStore.playerColor,
        objectColor: settingsStore.objectColor,
        roomColor: settingsStore.roomColor,
        buttons: btn.buttons,
        selectedObjectIds: s.selectedObjectIds,
        whoList: s.userSession.game.whoList,
    };

    const processMessageTokens = useCallback((rawText: string, location?: string) => {
        const latest = tokenContextRef.current;
        const ctx = {
            target: latest.target,
            currentOccupants: Object.values(latest.roomChars || {}),
            roomChars: latest.roomChars,
            roomPlayers: latest.roomPlayers,
            roomNpcs: latest.roomNpcs,
            activeGroupMembers: latest.groupMembers,
            roomItems: latest.roomItems,
            inventoryItems: latest.inventoryLines,
            equipmentItems: latest.eqLines,
            discoveredItems: latest.discoveredItems,
            inlineCategories: latest.inlineCategories,
            npcColor: latest.npcColor,
            playerColor: latest.playerColor,
            objectColor: latest.objectColor,
            roomColor: latest.roomColor,
            buttons: latest.buttons,
            selectedObjectIds: latest.selectedObjectIds,
            onlinePlayers: latest.whoList.map(w => w.name)
        };
        return Tokenizer.getInstance().tokenize(rawText, ctx as any, location);
    }, []);

    const logActionsValue = useMemo<LogActionsValue>(() => ({
        addMessage: activeLog.addMessage,
        processMessageHtml: activeLog.processMessageHtml,
        processMessageTokens,
        refreshLogHighlights,
        handleLogPointerDown: controller.handleLogPointerDown,
        handleLogPointerUp: controller.handleLogPointerUp,
    }), [activeLog.addMessage, activeLog.processMessageHtml, processMessageTokens, refreshLogHighlights, controller.handleLogPointerDown, controller.handleLogPointerUp]);

    const heldButtonValue = useMemo<HeldButtonValue>(() => ({
        heldButton: v.heldButton,
        heldButtonRef: v.heldButtonRef,
        setHeldButton: v.setHeldButton,
    }), [v.heldButton, v.heldButtonRef, v.setHeldButton]);

    const commandDispatchValue = useMemo<CommandDispatchValue>(() => ({
        executeCommand: controller.executeCommand,
        triggerHaptic,
    }), [controller.executeCommand, triggerHaptic]);

    const logValue: LogContextType = useMemo(() => ({
        ...activeLog,
        replayMessages: replayMsg.messages,
        refreshLogHighlights,
        handleLogPointerDown: controller.handleLogPointerDown,
        handleLogPointerUp: controller.handleLogPointerUp,
        processMessageTokens,
    }), [activeLog, replayMsg.messages, refreshLogHighlights, controller.handleLogPointerDown, controller.handleLogPointerUp, processMessageTokens]);

    // Stable vitals snapshot — excludes hot-path fields so combat HP/prompt updates
    // don't rebuild the GameContext value and re-render all 50 consumers.
    // Components needing stats, target, or activePrompt must use useVitals() instead.
    const vStable = useMemo(() => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { stats: _s, target: _t, activePrompt: _ap, setActivePrompt: _sap, ...rest } = v;
        return rest;
    }, [
        v.deathRoomId, v.heldButton, v.heldButtonRef,
        v.isMendingMode, v.mendingTarget, v.bufferName, v.playerHealthStatus,
        v.opponentName, v.opponentId, v.opponentHealthStatus, v.bufferHealthStatus,
        v.characterInfo, v.groupMembers, v.pendingMove,
        v.xpHistory, v.xpEvent, v.tpHistory, v.tpEvent, v.gameTime, v.roomName, v.characterName,
        v.setStats, v.setTarget, v.setDeathRoomId, v.setHeldButton,
        v.setIsMendingMode, v.setMendingTarget, v.setBufferName, v.setPlayerHealthStatus,
        v.setOpponentId, v.setOpponentName, v.setOpponentHealthStatus, v.setBufferHealthStatus,
        v.setCharacterInfo, v.setGroupMembers, v.setPendingMove,
        v.triggerXpTicker, v.triggerTpTicker, v.setGameTime
    ]);

    // Highlight-only vitals projection: identity changes ONLY when target/opponent change,
    // not on HP/prompt ticks. Lets every TokenRenderer skip combat-tick re-renders.
    const groupMemberNamesKey = [
        ...(v.groupMembers || [])
            .filter(m => !m.isYou && (m.name || m.label))
            .flatMap(m => {
                const names = [m.name, m.label].filter((val): val is string => typeof val === 'string' && val.length > 0);
                return names.filter(name => !names.some(other => other !== name && other.trim().toLowerCase().endsWith(` ${name.trim().toLowerCase()}`)));
            }),
        ...(v.bufferName ? [v.bufferName] : [])
    ]
        .map(val => val.replace(/^[*-]+|[*-]+$/g, '').replace(/^(a|an|the)\s+/i, '').trim().toLowerCase())
        .filter(Boolean)
        .sort()
        .join('|');
    const groupMemberNames = useMemo(
        () => new Set<string>(groupMemberNamesKey ? groupMemberNamesKey.split('|') : []),
        [groupMemberNamesKey]
    );

    const tokenHighlightValue = useMemo<TokenHighlightValue>(() => ({
        target: v.target,
        opponentId: v.opponentId,
        opponentName: v.opponentName,
        groupMemberNames,
        inlineCategories: s.inlineCategories,
        selectedObjectIds: s.selectedObjectIds,
        inCombat: s.inCombat,
    }), [v.target, v.opponentId, v.opponentName, groupMemberNames, s.inlineCategories, s.selectedObjectIds, s.inCombat]);

    const messageLogRenderValue = useMemo<MessageLogRenderValue>(() => ({
        gameState: s.gameState,
        inlineCategories: s.inlineCategories,
    }), [s.gameState, s.inlineCategories]);

    const messageLogPlaybackValue = useMemo<MessageLogPlaybackValue>(() => ({
        replayer,
        spectateBuffer,
        isShaperOpen: Boolean(ui.isShaperOpen),
    }), [replayer, spectateBuffer, ui.isShaperOpen]);

    const messageLogShellValue = useMemo<MessageLogShellValue>(() => ({
        inCombat: s.inCombat,
        viewport,
        executeCommand: controller.executeCommand,
        setParley: s.setParley,
        triggerHaptic,
        playClickSound,
        isTimestampEnabled: settingsStore.isTimestampEnabled,
        isNewbieMode: s.isNewbieMode,
        showSpectatePromptInLog: settingsStore.showSpectatePromptInLog,
        sessionMode,
        accountState: s.accountState,
    }), [
        s.inCombat, viewport, controller.executeCommand, s.setParley,
        triggerHaptic, playClickSound, settingsStore.isTimestampEnabled,
        s.isNewbieMode, settingsStore.showSpectatePromptInLog, sessionMode, s.accountState
    ]);

    const value: GameContextType = useMemo(() => ({
        ...s,
        ...vStable,
        telnet,
        parser,
        ...controller,
        handleSaveMumeEdit,
        handleCancelMumeEdit,
        setRoomChars: s.setRoomChars,
        addMessage,
        btn,
        joystick,
        editor,
        replayer,
        viewport,
        env,
        audioCtxRef,
        initAudio,
        playSound,
        playRandomSound,
        playDoorSound,
        playClickSound,
        playCommMessageSound,
        triggerHaptic,
        spatButtons,
        setSpatButtons,
        triggerSpitManual,
        diagnosticLogs: ui.diagnosticLogs,
        addDiagnosticLog: ui.addDiagnosticLog,
        selectedObjectIds: s.selectedObjectIds,
        toggleObjectSelection: s.toggleObjectSelection,
        clearObjectSelection: s.clearObjectSelection,
        accountStageRef: s.accountStageRef,
        gameTime: s.gameTime,
        setGameTime: s.setGameTime,
        teleportTargets: settingsStore.teleportTargets,
        setTeleportTargets: settingsStore.setTeleportTargets,
        practice: activePractice,
        help,
        quests,
        keywordOverrides: keywordOverrides.overrides,
        containerRef: { current: null },
        exportSettings: () => ({}),
        exportSettingsFile: () => {},
        importSettings: () => {},
        handleSoundUpload: () => {},
        handleMmapperModeChange: () => {},
        isRecording: s.userSession.recorder.isRecording,
        duration: s.userSession.recorder.duration,
        mapperRef: mapperRef,
        sessionMode,
        setSessionMode,
        addToQueue: parser.addToQueue,
        rotateQueue: parser.rotateQueue,
        removeFromQueue: parser.removeFromQueue,
        discordActivity
    }), [
        s, vStable, telnet, parser, controller, btn, joystick, editor, replayer,
        viewport, env, audioCtxRef, initAudio, spatButtons, ui.diagnosticLogs,
        activePractice, practice, spectatePractice, help, quests, keywordOverrides,
        s.userSession.recorder, mapperRef, sessionMode, setSessionMode,
        discordActivity, handleSaveMumeEdit, handleCancelMumeEdit
    ]);

    return (
        <GameContext.Provider value={value}>
            <CommandDispatchContext.Provider value={commandDispatchValue}>
                <MessageLogShellContext.Provider value={messageLogShellValue}>
                <MessageLogRenderContext.Provider value={messageLogRenderValue}>
                    <MessageLogPlaybackContext.Provider value={messageLogPlaybackValue}>
                        <VitalsContext.Provider value={v as any}>
                            <GroupMembersContext.Provider value={v.groupMembers}>
                                <HeldButtonContext.Provider value={heldButtonValue}>
                                    <TokenHighlightContext.Provider value={tokenHighlightValue}>
                                        <UIContext.Provider value={uiValue}>
                                            <LogContext.Provider value={logValue}>
                                                <LogActionsContext.Provider value={logActionsValue}>
                                                    {children}
                                                </LogActionsContext.Provider>
                                            </LogContext.Provider>
                                        </UIContext.Provider>
                                    </TokenHighlightContext.Provider>
                                </HeldButtonContext.Provider>
                            </GroupMembersContext.Provider>
                        </VitalsContext.Provider>
                    </MessageLogPlaybackContext.Provider>
                </MessageLogRenderContext.Provider>
            </MessageLogShellContext.Provider>
            </CommandDispatchContext.Provider>
        </GameContext.Provider>
    );
};
