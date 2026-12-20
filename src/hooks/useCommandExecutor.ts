import { useCallback, useMemo, useRef, useEffect } from 'react';
import { Direction, TeleportTarget, MessageType, DrawerLine, GameAction, CaptureStage } from '../types';
import type { LegacySettingsTabId } from '../types/settingsNav';
import { extractNoun } from '../utils/gameUtils';
import { MapperRef } from '../components/Mapper/mapperTypes';
import { getExitTargetId, getGateState } from '../components/Mapper/mapperUtils';
import { useSettingsStore } from '../stores/useSettingsStore';
import { commandLatency } from '../utils/commandLatency';

// --- Command Registry Imports ---
import { CommandRegistry } from '../services/command/CommandRegistry';
import { CommandContext } from '../services/command/types';
import { SemicolonMiddleware } from '../services/command/middlewares/SemicolonMiddleware';
import { TargetMiddleware } from '../services/command/middlewares/TargetMiddleware';
import { TeleportMiddleware } from '../services/command/middlewares/TeleportMiddleware';
import { ActionMiddleware } from '../services/command/middlewares/ActionMiddleware';
import { CaptureMiddleware } from '../services/command/middlewares/CaptureMiddleware';
import { SystemCommandMiddleware } from '../services/command/middlewares/SystemCommandMiddleware';
import { recordEffectTimerCommand } from '../services/timers/effectTimerParser';
import { decodeCommandEntities } from '../utils/commandTextUtils';
import { recordCombatRechargeCommand } from '../stores/useCombatRechargeStore';
import { recordActionTimerCommand } from '../services/timers/actionTimerParser';
import { useActionTimerStore } from '../stores/useActionTimerStore';
import { isGameplayPagerControl, useGameplayPagerStore } from '../stores/useGameplayPagerStore';
import { useTutorialHintStore } from '../stores/useTutorialHintStore';
import { isInlinePracticeResponse } from '../utils/inlinePracticeResponse';

export interface ExecutorDeps {
    telnet: { sendCommand: (cmd: string) => void };
    addMessage: (
        type: MessageType, 
        text: string, 
        extra?: any, 
        mid?: string, 
        isRoomName?: boolean, 
        precalculated?: { textOnly: string, lower: string, html?: string, tokens?: any[] },
        shopItem?: any,
        practiceSkill?: any,
        practiceHeader?: any,
        isSystem?: boolean
    ) => void;
    initAudio: () => void;
    navIntervalRef: React.MutableRefObject<NodeJS.Timeout | null>;
    mapperRef: React.RefObject<MapperRef>;
    teleportTargets: TeleportTarget[];
    captureStage: React.MutableRefObject<CaptureStage>;
    setInventoryLines: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setStatsLines: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setInfoLines: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setAchievementLines?: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setScoreLines: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setEqLines: (val: DrawerLine[] | ((prev: DrawerLine[]) => DrawerLine[])) => void;
    setTarget: (val: string | null) => void;
    finalizeCapture: (targetStage?: CaptureStage) => void;
    setPendingFlags: (isSilent: boolean, fromDrawer: boolean, command?: string) => void;
    target: string | null;
    setPopoverState: (val: any) => void;
    status: 'connected' | 'disconnected' | 'connecting';
    handleTabClick: (drawer: 'character' | 'equipment') => void;
    setGearTab: (tab: 'worn' | 'inv' | 'vicinity') => void;
    setCharTab: (tab: 'info' | 'quests' | 'skills') => void;
    setIsSettingsOpen: (open: boolean) => void;
    setSettingsTab: (tab: LegacySettingsTabId) => void;
    actions: GameAction[];
    setActions: (val: GameAction[] | ((prev: GameAction[]) => GameAction[])) => void;
    activePrompt: string;
    isPasswordMode: boolean;
    gameState: import('../types').GameState;
    viewport: any;
    practice?: {
        setLastPracticedSkill: (skill: string | null) => void;
        setIsUiRequested?: (val: boolean) => void;
        setSilentSyncPending?: (val: boolean) => void;
    };
    recordEntry?: (type: any, data: any, options?: { mask?: boolean }) => void;
}

export const useCommandExecutor = (deps: ExecutorDeps) => {
    const {
        telnet, addMessage, initAudio, navIntervalRef, mapperRef, teleportTargets,
        captureStage,
        setInventoryLines, setStatsLines, setScoreLines, setEqLines, setTarget, target,
        setPopoverState, status, handleTabClick, setGearTab, setCharTab,
        setIsSettingsOpen, setSettingsTab,
        actions, setActions, activePrompt, recordEntry
    } = deps;

    // --- Initialize Registry ---
    const registry = useMemo(() => {
        const r = new CommandRegistry();
        r.use(SemicolonMiddleware);
        r.use(SystemCommandMiddleware);
        r.use(TeleportMiddleware);
        r.use(ActionMiddleware);
        r.use(CaptureMiddleware);
        r.use(TargetMiddleware);
        return r;
    }, []);

    // --- Stable Dependencies ---
    const depsRef = useRef(deps);
    useEffect(() => { depsRef.current = deps; }, [deps]);

    const executeCommand = useCallback((cmd: string, silent = false, isSystem = false, _isHistorical = false, fromDrawer = false, autoAdvancePager = false) => {
        const d = depsRef.current;
        const decodedCmd = decodeCommandEntities(cmd);
        const { telnet, addMessage, initAudio, navIntervalRef, status } = d;
        const debugMapperPrediction = (message: string) => {
            if (useSettingsStore.getState().showDebugEchoes) {
                addMessage('system', `[MapperPredict] ${message}`);
            }
        };

        
        // --- 1. Construct Context ---
        const context: CommandContext = {
            ...d,
            executeCommand,
            addMessage: addMessage as any // Cast for extended signature
        };

        // --- 2. Run Pipeline ---
        const result = registry.execute(decodedCmd, context, { silent, isSystem, fromDrawer });

        // --- 3. Process Result ---
        if (result === null) return; // Command cancelled/intercepted by middleware

        if (Array.isArray(result)) {
            result.forEach(subCmd => executeCommand(subCmd, silent, isSystem, _isHistorical, fromDrawer, autoAdvancePager));
            return;
        }

        const finalCmd = decodeCommandEntities(result);
        const normalizedFinalCmd = finalCmd.trim().toLowerCase();
        const shouldRefreshPractice = !silent && !isSystem && normalizedFinalCmd.startsWith('practice ') && !isInlinePracticeResponse();

        // --- Send bytes ASAP; GMCP remains authoritative for mapper door state. ---
        if (status === 'connected') {
            const pager = useGameplayPagerStore.getState();
            if (!pager.active || !isGameplayPagerControl(finalCmd)) {
                useGameplayPagerStore.setState({ autoAdvance: d.gameState === 'playing' && autoAdvancePager });
            }
            if (d.gameState === 'playing') commandLatency.recordSend(!silent && !isSystem);
            if (d.gameState === 'playing' && !silent && !isSystem) {
                useActionTimerStore.getState().recordBusyCommand(finalCmd);
            }
            if (typeof window !== 'undefined') {
                if (!isSystem && /^scout(?:\s|$)/i.test(finalCmd.trim())) {
                    window.dispatchEvent(new CustomEvent('mume-mapper-scout-state', {
                        detail: { active: true }
                    }));
                }
                telnet.sendCommand(finalCmd);
                window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd: finalCmd, silent, isSystem } }));
            } else {
                telnet.sendCommand(finalCmd);
            }
            if (d.gameState === 'playing' && !silent && !isSystem) {
                useTutorialHintStore.getState().commandSent(finalCmd);
            }
        } else if (!silent) {
            addMessage('error', 'Not connected.');
        }

        initAudio();

        if (!silent && !isSystem) {
            recordEffectTimerCommand(finalCmd);
            recordCombatRechargeCommand(finalCmd);
            recordActionTimerCommand(finalCmd);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('mume:command-executed', { detail: { cmd: finalCmd } }));
            }
        }

        if (normalizedFinalCmd.startsWith('practice ')) {
            d.practice?.setLastPracticedSkill(finalCmd.trim().slice(9).trim());
        } else if (normalizedFinalCmd === 'practice') {
            d.practice?.setIsUiRequested?.(!silent && !isSystem);
            if (isSystem && silent) d.practice?.setSilentSyncPending?.(true);
        }

        // --- 4. Navigation Safety ---
        if (!isSystem && navIntervalRef?.current) {
            clearInterval(navIntervalRef.current);
            navIntervalRef.current = null;
            addMessage('system', 'Navigation stopped.');
        }

        // --- 7. Echo to Log ---
        const isTimeSilence = normalizedFinalCmd === 'time' && d.gameState === 'account' && d.viewport?.isMobile;
        if (!silent && !isTimeSilence) {
            const promptPrefix = activePrompt || '';
            const logText = d.isPasswordMode ? '********' : finalCmd;
            
            (addMessage as any)('user', `${promptPrefix}${logText}`, undefined, undefined, undefined, { 
                textOnly: `${promptPrefix}${logText}`, 
                lower: `${promptPrefix}${logText}`.toLowerCase() 
            });
        }

        // --- 8. Mapper Movement Hooks & Movement Pad Visual Feedback ---
        const moveCmd = finalCmd.toLowerCase().trim();
        const padCommands: Record<string, string> = {
            n: 'n', north: 'n',
            s: 's', south: 's',
            e: 'e', east: 'e',
            w: 'w', west: 'w',
            u: 'u', up: 'u',
            d: 'd', down: 'd',
            flee: 'flee',
            look: 'look', l: 'look',
            exits: 'exits',
            scan: 'scan'
        };
        const padCmd = padCommands[moveCmd];
        if (padCmd && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('mume:movement-command-press', { detail: { cmd: padCmd } }));
        }

        const dirMap: Record<string, Direction> = {
            n: 'n', north: 'n', s: 's', south: 's', e: 'e', east: 'e', w: 'w', west: 'w',
            u: 'u', up: 'u', d: 'd', down: 'd', ne: 'ne', northeast: 'ne', nw: 'nw', northwest: 'nw',
            se: 'se', southeast: 'se', sw: 'sw', southwest: 'sw'
        };
        
        const dir = dirMap[moveCmd];
        if (dir) {
            const currentRoomId = mapperRef?.current?.stableRoomIdRef?.current;
            const rooms = mapperRef?.current?.stableRoomsRef?.current;
            const preloaded = mapperRef?.current?.preloadedCoordsRef?.current;
            const serverIdIndex = mapperRef?.current?.serverIdIndexRef?.current;
            
            if (currentRoomId && rooms && preloaded) {
                const room = rooms[currentRoomId] || rooms[`m_${currentRoomId}`];
                const rawId = currentRoomId.startsWith('m_') ? currentRoomId.substring(2) : currentRoomId;
                const wEx = preloaded[rawId]?.[4]?.[dir];
                
                const { hasExit, hasDoor, isClosed } = getGateState(room, wEx, dir, rooms, preloaded);
                debugMapperPrediction(`${dir}: room=${currentRoomId} raw=${rawId} exit=${hasExit ? 'yes' : 'no'} door=${hasDoor ? (isClosed ? 'closed' : 'open') : 'no'}`);
                
                if (hasExit && (!hasDoor || !isClosed)) {
                    const exA = room?.exits?.[dir] || wEx;
                    const targetId = getExitTargetId(exA);
                    if (targetId) {
                        const targetKey = String(targetId).replace(/^m_/, '');
                        const internalTargetId = serverIdIndex?.[targetKey] || targetKey;
                        const finalTargetId = String(internalTargetId).startsWith('m_') ? String(internalTargetId) : `m_${internalTargetId}`;
                        debugMapperPrediction(`${dir}: target=${targetId} resolved=${finalTargetId}`);
                    } else {
                        debugMapperPrediction(`${dir}: no target id on exit`);
                    }
                } else if (hasDoor && isClosed) {
                    debugMapperPrediction(`${dir}: prediction blocked by closed door`);
                }
            } else {
                debugMapperPrediction(`${dir}: missing mapper context current=${currentRoomId || 'none'} rooms=${rooms ? 'yes' : 'no'} preloaded=${preloaded ? 'yes' : 'no'}`);
            }
            if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mume-mapper-push-move', { detail: dir }));
        }

        // --- 9. Practice Refresh (send already happened) ---
        if (status === 'connected' && shouldRefreshPractice) {
            setTimeout(() => executeCommand('practice', true, true, false, true), 300);
        }

    }, [registry]);

    return { executeCommand };
};
