/**
 * @file state.ts
 * @description Initializes and composes the global game provider state.
 */

import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
    GameStats, LightingType, WeatherType, DrawerLine, GameAction,
    ParleyState, PopoverState, CombatHealthStatus, QuestData,
    GroupMember, OptimisticChange, SessionSlot
} from '../../types';
import { extractNoun, extractColorTaggedKeyword, sanitizeGameTarget } from '../../utils/gameUtils';
import { useEntityRegistry } from '../../hooks/useEntityRegistry';
import { useSessionState } from './useSessionState';
import { useUIStore } from '../../stores/useUIStore';
import { useInputStore } from '../../stores/useInputStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { bumpImmersionActivity, resetImmersionActivity } from '../../utils/immersionActivity';
import { useModeStore } from '../../stores/useModeStore';
import { useSpectateLiveVitalsStore } from '../../stores/spectate/useSpectateLiveVitalsStore';
import { useSpectateLiveRoomStore } from '../../stores/spectate/useSpectateLiveRoomStore';
import { useSpectateLiveCombatStore } from '../../stores/spectate/useSpectateLiveCombatStore';

export const useGameProviderState = (audioTriggers?: {
    playCommMessageSound: () => void;
    playCombatHitSound: () => void;
    playLevelUpSound: () => void;
    playTravelPointSound: () => void;
}) => {
    // Settings & UI Stores
    const settings = useSettingsStore();
    const uiStore = useUIStore();
    const mode = useModeStore();

    const {
        isNewbieMode, isSoundEnabled, setIsSoundEnabled, theme, setTheme, autoConnect, setAutoConnect,
        showDebugEchoes, setShowDebugEchoes, uiMode, setUiMode, disableSmoothScroll, setDisableSmoothScroll, isHighlighterEnabled, setIsHighlighterEnabled,
        isTimestampEnabled, setIsTimestampEnabled,
        isTextRevealEnabled, setIsTextRevealEnabled,
        fontFamily, setFontFamily,
        connectionUrl, setConnectionUrl,
    } = settings;

    // Registry

    // --- Global App State ---
    const [status, setStatus] = useState<'connected' | 'disconnected' | 'connecting'>('disconnected');
    const [gameState, setGameState] = useState<import('../../types').GameState>('account');
    const [characterName, setCharacterName] = useState<string | null>(null);
    const [activeSession, setActiveSession] = useState<SessionSlot>('user');
    const [isPasswordMode, setIsPasswordMode] = useState(false);
    const popoverState = uiStore.popoverState;
    const setPopoverState = uiStore.setPopoverState;
    const [parley, setParley] = useState<ParleyState>({ active: false, mode: 'command', command: 'tell', target: null, message: '' });
    const [mumeEditState, setMumeEditState] = [uiStore.mumeEditState, uiStore.setMumeEditState] as const;

    const setInput = useInputStore(s => s.setInput);
    const [commandPreview, setCommandPreview] = useState<string | null>(null);

    const [accountState, setAccountState] = useState<import('../../types').AccountState>({
        stage: 'login',
        characters: [],
        selectedCharacter: null
    });
    const accountStageRef = useRef<import('../../types').AccountStage>('login');
    React.useEffect(() => { accountStageRef.current = accountState.stage; }, [accountState.stage]);

    // --- Activity State ---
    // Activity is only consumed by the immersion ember effect via imperative
    // subscription so 100ms decay ticks never re-render GameProvider.
    React.useEffect(() => {
        if (!settings.isImmersionMode) resetImmersionActivity();
    }, [settings.isImmersionMode]);

    const bumpActivity = useCallback(() => {
        if (!useSettingsStore.getState().isImmersionMode) return;
        bumpImmersionActivity();
    }, []);

    // --- Global Refs ---
    const roomDescRef = useRef<string | null>(null);
    const isAccountModeRef = useRef(true);
    React.useEffect(() => { isAccountModeRef.current = gameState === 'account'; }, [gameState]);

    // --- Session Slots ---
    const spectateAudioTriggers = useMemo(() => audioTriggers ? {
        ...audioTriggers,
        playCommMessageSound: () => {
            if (mode.activeView === 'target') {
                audioTriggers.playCommMessageSound();
            }
        }
    } : undefined, [audioTriggers, mode.activeView]);

    const userSession = useSessionState(characterName, isNewbieMode, gameState, roomDescRef, isAccountModeRef, false, audioTriggers);
    const spectateSession = useSessionState(characterName, isNewbieMode, gameState, roomDescRef, isAccountModeRef, true, spectateAudioTriggers);
    // These live stores are used for setter actions, not whole-store rendering.
    const spectateLiveVitals = useSpectateLiveVitalsStore.getState();
    const spectateLiveRoom = useSpectateLiveRoomStore.getState();
    const spectateLiveCombat = useSpectateLiveCombatStore.getState();
    const showLiveSpectate = mode.isSpectating && mode.activeView === 'target';
    const liveOpponentName = useSpectateLiveCombatStore(state => showLiveSpectate ? state.opponentName : null);
    const liveBufferName = useSpectateLiveCombatStore(state => showLiveSpectate ? state.bufferName : null);

    const active = mode.isSpectating && mode.activeView === 'target' ? spectateSession : userSession;
    const sharedGameTime = userSession.game.gameTime ?? spectateSession.game.gameTime;
    const setSharedGameTime = userSession.game.setGameTime;

    // --- UI State ---
    const executeCommandRef = useRef<(cmd: string, silent?: boolean, isSystem?: boolean, isHistorical?: boolean, fromDrawer?: boolean) => void>(() => { });
    const ui = {
        ...uiStore,
        stats: active.game.statsLines.length + active.game.scoreLines.length,
        info: active.game.infoLines.length + active.game.practiceLines.length + active.game.questLines.length + active.game.achievementLines.length,
        inventory: active.game.inventoryLines.length + active.game.eqLines.length,
        players: active.game.whoLines.length + active.game.whereLines.length
    };

    // --- Parser Engine (Aliased to active session) ---
    const vitals = {
        ...active.vitals,
        gameTime: sharedGameTime,
        setGameTime: setSharedGameTime,
        opponentName: (mode.isSpectating && mode.activeView === 'target')
            ? (liveOpponentName || active.vitals.opponentName)
            : active.vitals.opponentName,
        bufferName: (mode.isSpectating && mode.activeView === 'target')
            ? (liveBufferName || active.vitals.bufferName)
            : active.vitals.bufferName,
        stats: {
            hp: active.vitals.stats?.hp || 0,
            maxHp: active.vitals.stats?.maxHp || 0,
            mana: active.vitals.stats?.mana || 0,
            maxMana: active.vitals.stats?.maxMana || 0,
            move: active.vitals.stats?.move || 0,
            maxMove: active.vitals.stats?.maxMove || 0,
            wimpy: active.vitals.stats?.wimpy || 0,
            ob: active.vitals.stats?.ob,
            db: active.vitals.stats?.db,
            pb: active.vitals.stats?.pb,
            armour: active.vitals.stats?.armour,
            conditions: active.vitals.stats?.conditions || {}
        }
    } as any;

    const latestStatsRef = useRef(vitals.stats);
    latestStatsRef.current = vitals.stats;

    const uiMemo = useMemo(() => ui, [
        uiStore,
        active.game.statsLines.length,
        active.game.scoreLines.length,
        active.game.infoLines.length,
        active.game.practiceLines.length,
        active.game.questLines.length,
        active.game.achievementLines.length,
        active.game.inventoryLines.length,
        active.game.eqLines.length,
        active.game.whoLines.length,
        active.game.whereLines.length
    ]);

    const game = useMemo(() => ({
        ...active.game,
        gameTime: sharedGameTime,
        setGameTime: setSharedGameTime,
        ...settings,
        ...active.game.registry,
        ...uiMemo,
        ui: uiMemo, // Keep nested ui for compatibility
        get stats() { return latestStatsRef.current; }, // Read live stats without rebuilding GameContext on every vitals tick
        status, setStatus,
        gameState, setGameState,
        activeSession, setActiveSession,
        userSession, spectateSession,
        active,

        // Explicit Spectate Values
        spectateRoomName: spectateSession.game.roomName,
        spectateRoomDesc: spectateSession.game.roomDesc,
        spectateRoomNum: spectateSession.game.roomNum,
        spectateInCombat: spectateSession.game.inCombat,
        spectateRoomZone: spectateSession.game.roomZone,
        spectateTerrain: spectateSession.game.currentTerrain,
        spectateLighting: spectateSession.game.lighting,
        spectateWeather: spectateSession.game.weather,
        spectateIsFoggy: spectateSession.game.isFoggy,
        spectateGroupMembers: spectateSession.vitals.groupMembers,
        spectateCharacterName: spectateSession.game.characterName,

        // Explicit Spectate Mapping
        setSpectateStats: spectateLiveVitals.setStats,
        setSpectateWaiting: (waiting: boolean) => spectateLiveVitals.setStats(prev => ({
            ...prev,
            conditions: { ...prev.conditions, waiting }
        })),
        setSpectateCharacterName: (name: string | null) => {
            spectateLiveVitals.setCharacterName(name);
            spectateSession.game.setCharacterName(name);
        },
        setSpectatePosition: spectateLiveVitals.setPosition,
        setSpectateInCombat: spectateLiveVitals.setInCombat,
        setSpectateOpponentName: spectateLiveCombat.setOpponentName,
        setSpectateOpponentStatus: spectateLiveCombat.setOpponentHealthStatus,
        setSpectateRoomNum: (num: number | null) => spectateLiveRoom.setRoomInfo({ roomNum: num ?? 0 }),
        setSpectateRoomName: spectateLiveRoom.setRoomName,
        setSpectateRoomDesc: spectateLiveRoom.setRoomDesc,
        setSpectateRoomZone: spectateLiveRoom.setRoomZone,
        setSpectateActivePrompt: spectateLiveVitals.setActivePrompt,
        setSpectateWeather: spectateLiveVitals.setWeather,
        setSpectateIsFoggy: spectateLiveVitals.setIsFoggy,
        setStats: active.vitals.setStats,
        isSpectateMode: mode.isSpectating,

        isPasswordMode, setIsPasswordMode,
        popoverState, setPopoverState,
        parley, setParley,
        mumeEditState, setMumeEditState,
        selectedObjectIds: active.log.selectedObjectIds,
        toggleObjectSelection: active.log.toggleObjectSelection,
        clearObjectSelection: active.log.clearObjectSelection,
        setInput,
        commandPreview, setCommandPreview,
        diagnosticLogs: uiStore.diagnosticLogs,
        addDiagnosticLog: uiStore.addDiagnosticLog,
        accountState, setAccountState, accountStageRef,
        executeCommandRef,
        roomDescRef,
        isAccountModeRef,
        displayInventoryLines: active.game.inventoryLines,
        displayEqLines: active.game.eqLines,
        spectateQueue: mode.spectateQueue,
        setSpectateQueue: mode.setSpectateQueue,
        lastSnoopStartTime: mode.lastSnoopStartTime,
        setLastSnoopStartTime: mode.setLastSnoopStartTime,
        messageActivity: 0,
        bumpActivity
    } as any), [
        active.game, active.log, active.vitals.setStats,
        sharedGameTime, setSharedGameTime, settings, uiMemo,
        status, gameState, activeSession, userSession, spectateSession,
        spectateSession.vitals.groupMembers,
        spectateLiveVitals, spectateLiveRoom, spectateLiveCombat,
        mode.isSpectating, mode.spectateQueue, mode.setSpectateQueue,
        mode.lastSnoopStartTime, mode.setLastSnoopStartTime,
        isPasswordMode, popoverState, setPopoverState, parley,
        mumeEditState, setMumeEditState, setInput, commandPreview,
        uiStore.diagnosticLogs, uiStore.addDiagnosticLog,
        accountState, bumpActivity
    ]);

    return { vitals, game };
};
