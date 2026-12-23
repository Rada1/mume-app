/**
 * @file useGameParser.ts
 * @description Orchestrator hook that coordinates specialized sub-parsers to process game output.
 * COMPLETELY REFACTORED: Removed all legacy capture/drawer logic in favor of the Reactive Capture Machine.
 */

import React, { useCallback, useRef, useMemo, useEffect } from 'react';
import { playRescueMessageSound } from './rescueSound';
import { getTextConditionUpdate } from '../../utils/textConditionUpdates';
import { filterInlinePracticeResponse } from '../../utils/inlinePracticeResponse';
import { commandLatency } from '../../utils/commandLatency';
import { getPersonalContainerHeaderLocation } from '../../objects/containerInspectionContext';
import { getResolvedTraitSections } from '../../utils/inlineActionModel';
import { useGameplayPagerStore } from '../../stores/useGameplayPagerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { gmcpBus } from '../../events/gmcpBus';
import { DrawerLine, EntityCapability, MessageType } from '../../types';
import { Token, EntityToken, TextToken } from '../../types/tokens';
import { useQuestsHandler } from '../useQuestsHandler';
import { useEntityRegistry } from '../useEntityRegistry';
import { useCaptureParser } from './useCaptureParser';
import { useTriggerProcessor } from '../useTriggerProcessor';
import { isLiveCharacterStateOrMovement, isSelfPositionFeedback, useMessageRouter } from './useMessageRouter';
import { useCombatParser } from './useCombatParser';
import { useRoomParser } from './useRoomParser';
import { useCommParser } from './useCommParser';
import { joinCommXmlLines } from './commXmlLineJoin';
import { useStatParser } from './useStatParser';
import { useAtmosphereParser } from './useAtmosphereParser';
import { usePromptParser } from './usePromptParser';
import { useAccountParser } from './useAccountParser';
import { useTimeParser } from './useTimeParser';
import { useAliasParser } from './useAliasParser';
import { useLogGmcpParser } from './useLogGmcpParser';
import { UseGameParserDeps } from './types';
import { useSpectateAutomator } from '../useSpectateAutomator';
import { PipelineOrchestrator } from '../../services/parser/PipelineOrchestrator';
import { Tokenizer } from '../../services/parser/Tokenizer';
import { useActionTracker } from './useActionTracker';
import { useSpellCompletionTracker } from './useSpellCompletionTracker';
import { buildPlayerLineTokens } from './playerLineTokens';
import { formatCombatLineTokens } from './combatLineTokens';
import { useUIStore } from '../../stores/useUIStore';
import { useRoomStore } from '../../stores/useRoomStore';
import { useCombatStore } from '../../stores/useCombatStore';
import { useSpectateLiveVitalsStore } from '../../stores/spectate/useSpectateLiveVitalsStore';
import { isSnoopedStatusPrompt } from '../../utils/promptLineFormat';
import { getEndedEffectTimerEntry, parseEffectTimerLine, recordEffectTimerCommand } from '../../services/timers/effectTimerParser';
import { parseActionTimerLine } from '../../services/timers/actionTimerParser';
import { parseIdentifyMagicKey, parseMagicKeyLine, upsertMagicKeyTarget } from '../../utils/magicKeyUtils';
import { parseResourceGainLine } from '../../utils/resourceGainUtils';
import { consumeTextMapperLine, createTextMapperState, extractXmlMovementDir } from './textMapperEvents';
import { useShaperLiveImportStore } from '../../shaper/import/useShaperLiveImportStore';
import { canBootstrapExpectedCapture } from './captureBootstrap';
import { useMumeTwoInspectionStore } from '../../stores/useMumeTwoInspectionStore';
import { consumeCommandCompletionSound } from '../../services/audio/commandCompletionSounds';
import { beginCharacterInfoRefresh } from '../../utils/characterInfoRefreshTracker';
import { changesCombatStatsFromSpell } from '../../utils/spellCombatStatUtils';
import { useCommandShopStore } from '../../stores/useCommandShopStore';
import { usePanelDataStore } from '../../stores/usePanelDataStore';
import { useCommandPracticeStore } from '../../stores/useCommandPracticeStore';
import { useShopListParser } from './useShopListParser';
import { useGameplayPager } from './useGameplayPager';
import { hasXmlTag } from '../../utils/xmlTagUtils';
import { parseWhereScanPlayers } from '../../services/parser/whereScan';
import { stripAnsiControlSequences, stripNonSgrAnsiSequences } from '../../utils/ansi';
import { isEnvironmentEventLine } from '../../utils/environmentEventUtils';
import { shouldHideSilentLootCapture } from './silentLootCapture';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import {
    isSilentEquipmentCaptureResponseLine,
    type EquipmentCaptureProgress,
} from './equipmentCaptureOutput';

const decodeTextEntities = (text: string) => text
    .replace(/&gt;/gi, '>')
    .replace(/&lt;/gi, '<')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");

const decodeAccountDisplayEntities = (html: string) => html
    .replace(/&amp;(lt|gt|quot|apos);/gi, '&$1;')
    .replace(/&amp;(#(?:39|34|x27|x22));/gi, '&$1;');

const extractXmlRoomTitle = (line: string): string | null => {
    if (!/<\/?name\b/i.test(line)) return null;

    const nameMatch = line.match(/<name\b[^>]*>(.*?)<\/name>/i);
    const rawTitle = nameMatch?.[1]?.trim();
    if (!rawTitle) return null;

    return decodeTextEntities(rawTitle.replace(/<[^>]+>/g, '')).trim() || null;
};

const extractXmlRoomArea = (line: string): string | null => {
    const decodedLine = decodeTextEntities(line);
    const attrs = decodedLine.match(/<room\b([^>]*)>/i)?.[1];
    if (attrs) {
        const rawArea = attrs.match(/\barea\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]*))/i);
        const area = rawArea?.[1] ?? rawArea?.[2] ?? rawArea?.[3];
        const cleanArea = area ? decodeTextEntities(area).trim() : '';
        if (cleanArea) return cleanArea;
    }
    const trailingZone = decodedLine
        .match(/<\/name\b[^>]*>\s*(?:\x1b\[[0-9;]*m\s*)*\(([^()]+)\)/i)?.[1]
        ?.replace(/\x1b\[[0-9;]*m/g, '')
        .trim();
    return trailingZone || null;
};

const extractXmlTagText = (line: string, tagName: string): string | null => {
    const tagPattern = new RegExp(`<${tagName}\\b[^>]*>(.*?)<\\/${tagName}>`, 'i');
    const rawText = line.match(tagPattern)?.[1]?.trim();
    if (!rawText) return null;

    return decodeTextEntities(rawText.replace(/<[^>]+>/g, '')).trim() || null;
};

const extractXmlRoomInfo = (line: string): { num: number; area?: string; terrain?: string } | null => {
    if (!/<room\b/i.test(line)) return null;
    const roomAttrs = line.match(/<room\b([^>]*)/i)?.[1];
    if (!roomAttrs) return null;
    const idStr = roomAttrs.match(/\bid=["']?(\d+)["']?/i)?.[1];
    if (!idStr) return null;
    const num = parseInt(idStr, 10);
    if (isNaN(num)) return null;
    const area = roomAttrs.match(/\barea=["']([^"']*)["']/i)?.[1];
    const terrain = roomAttrs.match(/\bterrain=["']?(\w+)["']?/i)?.[1];
    return { num, area, terrain };
};

const stripAnsiCodes = stripAnsiControlSequences;
const SNOOP_PREFIX_REGEX = /^((?:\x1b\[[0-9;]*m|\s)*)(?:&amp;|&|mp;)[A-Za-z](?:\x1b\[[0-9;]*m)*(?:\s|$)/;
const COMM_XML_OPEN_REGEX = /<(tell|say|narrate|shout|yell|song|sing|pray|whisper|social|emote)(?:\s+[^>]*)?>/i;

const redactAccountDisplayLine = (line: string): string => line
    .replace(/\s+Host\s*$/, '')
    .replace(/\s+(?:\d{1,3}(?:[.-]\d{1,3}){2,}[\w.-]*|[\w-]+(?:\.[\w-]+){2,})\s*$/, '');

const getUnclosedCommXmlTag = (text: string): string | null => {
    const match = text.match(COMM_XML_OPEN_REGEX);
    if (!match) return null;
    const tag = match[1].toLowerCase();
    const closeRegex = new RegExp(`<\\/${tag}>`, 'i');
    return closeRegex.test(text.slice(match.index || 0)) ? null : tag;
};

const isPromptBoundaryLine = (text: string): boolean => {
    const clean = stripAnsiCodes(text).trim();
    if (!clean) return false;
    // XML object rows end in </object>; that final > is markup, not a prompt.
    if (/<\/[a-zA-Z][a-zA-Z0-9_-]*>\s*$/.test(clean)) return false;

    return (
        /(?:^|[\s\[\]!(*>])(?:HP|MA|MV|SP):\w+/i.test(clean) ||
        /^[!*[(][^\r\n]{0,24}\bHP:\w+/i.test(clean) ||
        /^[^\r\n]{0,48}>\s*$/.test(clean)
    );
};

const stripInlineMarkup = (text: string): string => text
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+[^>]*)?\/?>|&lt;|&gt;|&amp;/g, (match: string) => {
        if (/^<[A-Z]>$/.test(match)) return match;
        if (match === '&lt;') return '<';
        if (match === '&gt;') return '>';
        if (match === '&amp;') return '&';
        return '';
    });

const normalizeSpectateTellCommand = (text: string | undefined): string => {
    const decoded = stripInlineMarkup(text || '')
        .replace(/&(?:apos|#39);/gi, "'")
        .replace(/&(?:quot|#34);/gi, '"')
        .trim();
    return decoded.replace(/^(['"])(.*?)\1$/, '$2').trim().toLowerCase();
};

const normalizeSpectatePlayerName = (text: string | undefined): string => stripInlineMarkup(text || '')
    .replace(/\x1b?\[[0-9;]*m/g, '')
    .replace(/&(?:amp;)?[A-Za-z]/gi, '')
    .trim();

const isGameplayXmlLine = (text: string): boolean => {
    const clean = stripInlineMarkup(text).trim().toLowerCase();
    if (!clean) return false;
    if (clean.endsWith('account>')) return false;
    if (clean.includes('by what name do you wish') || clean.includes('account password:') || clean === 'password:') return false;

    return /<\/?(?:room|name|description|character|player|object|exit|prompt|movement|header|status|enemy|movein|moveout|move_in|move_out)\b/i.test(text) ||
        /&lt;\/?(?:room|name|description|character|player|object|exit|prompt|movement|header|status|enemy|movein|moveout|move_in|move_out)\b/i.test(text);
};

const isWhereTableHeader = (text: string): boolean => {
    const clean = stripInlineMarkup(text).trim();
    return /^player\s+distance\s+direction\s+room$/i.test(clean);
};

const isWhereTableLine = (text: string): boolean => {
    const clean = stripInlineMarkup(text).trim();
    if (!clean) return false;
    if (isWhereTableHeader(clean)) return true;
    if (/^[-_=\u2500\u2501\u2014\u2015\s]{5,}$/.test(clean)) return true;
    if (/^(?:no-?one|nobody)\s+(?:is\s+)?(?:nearby|around|visible)/i.test(clean)) return true;
    return /^(?:[!*=+?~-]+\s*)?[A-Z\u00C0-\u00DE][\w\u00C0-\u00FF'`-]{1,20}[*!~]?\s{2,}.+/.test(clean);
};

const createWhereLine = (
    rawText: string,
    ansiConvert: any,
    registerEntity?: (id: string, name: string, location: any, category?: string) => void
): DrawerLine => {
    const text = stripInlineMarkup(rawText).trimEnd();
    const isHeader = isWhereTableHeader(text) || /^[-_=\u2500\u2501\u2014\u2015\s]{5,}$/.test(text.trim());
    return {
        id: `where-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text: text.trim(),
        rawText,
        html: ansiConvert.toHtml(text),
        tokens: isHeader ? [{ type: 'text', content: text }] : (buildPlayerLineTokens(text, registerEntity) || [{ type: 'text', content: text }]),
        isHeader,
        isItem: false
    };
};

const normalizeStageToCaptureType = (stage: unknown) => {
    const normalized = String(stage || 'none').toLowerCase();
    if (normalized === 'eq') return 'equipment';
    if (normalized === 'inv') return 'inventory';
    if (normalized === 'stat' || normalized === 'status') return 'stats';
    if (normalized === 'quest') return 'quests';
    if (normalized === 'sc') return 'score';
    return normalized;
};

const addSnoopedPlainLine = (
    addMessage: UseGameParserDeps['addMessage'],
    ansiConvert: UseGameParserDeps['ansiConvert'],
    text: string,
    html?: string,
    messageType: MessageType = 'game',
    isRoomName: boolean = false
) => {
    const textOnly = stripAnsiCodes(text);
    const mid = `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    addMessage(
        messageType,
        text,
        undefined,
        mid,
        isRoomName,
        {
            textOnly,
            lower: textOnly.toLowerCase(),
            html: html || ansiConvert.toHtml(text)
        },
        undefined,
        undefined,
        undefined,
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true
    );
    gmcpBus.emit('Game.Text', { type: messageType, text: textOnly });
};

const buildHelpTermTokens = (prefix: string, termsStr: string, splitOnComma: boolean): Token[] => {
    const tokens: Token[] = [];
    if (prefix) tokens.push({ type: 'text', content: prefix } as TextToken);
    const terms = splitOnComma
        ? termsStr.split(/\s*,\s*/).map(t => t.trim()).filter(Boolean)
        : termsStr.split(/\s+/).filter(Boolean);
    terms.forEach((term, i) => {
        tokens.push({
            type: 'entity',
            content: term,
            entityId: `help-term-${term.toLowerCase()}`,
            metadata: { cmd: 'help', category: 'cat-help-term', context: term, action: 'command' },
        } as EntityToken);
        if (i < terms.length - 1) {
            tokens.push({ type: 'text', content: splitOnComma ? ', ' : ' ' } as TextToken);
        }
    });
    return tokens;
};

type ParserSession = ReturnType<typeof import('../../context/GameContext/useSessionState').useSessionState>;

export const useGameParser = (deps: UseGameParserDeps, session: ParserSession, spectateSession?: ParserSession) => {
    const rememberLogin = useSettingsStore(s => s.rememberLogin);
    const loginName = useSettingsStore(s => s.loginName);
    const loginPassword = useSettingsStore(s => s.loginPassword);

    // 1. Session Destructuring
    const { setStats, setTarget, setPlayerHealthStatus, setOpponentHealthStatus, setOpponentName, setBufferHealthStatus, setBufferName, setCharacterInfo } = session.vitals as any;
    const { 
        setRoomName, setRoomDesc, setRoomZone, setCurrentTerrain, setInCombat, 
        setPlayerPosition, setIsRiding, setWeather, setIsFoggy, setLightningEnabled, 
        inventoryLines: sessionInventoryLines, setInventoryLines: sessionSetInventoryLines, setStatsLines: sessionSetStatsLines,
        roomNum: sessionRoomNum,
        setInfoLines, setScoreLines: sessionSetScoreLines, setQuestLines, setAchievementLines,
        setPracticeLines: sessionSetPracticeLines, setWhoLines, setWhereLines, 
        eqLines: sessionEqLines, setEqLines: sessionSetEqLines, setRoomItems: sessionSetRoomItems,
        roomItems: sessionRoomItems, setContainerContents: sessionSetContainerContents,
        containerContents: sessionContainerContents, setRoomExits, setGameTime
    } = session.game as any;

    // 2. Core Logic Hooks
    const { processTriggers } = useTriggerProcessor({ 
        isSoundEnabledRef: deps.isSoundEnabledRef, 
        soundTriggersRef: deps.soundTriggersRef, 
        buttonsRef: deps.btn?.buttonsRef || { current: [] }, 
        setButtons: deps.btn?.setButtons || (() => {}), 
        buttonTimers: deps.btn?.buttonTimers || { current: {} }, 
        setActiveSet: deps.btn?.setActiveSet || (() => {}), 
        actionsRef: deps.actionsRef, 
        executeCommandRef: deps.executeCommandRef,
        playSound: (deps.playSound || (() => {})) as any,
        playRandomSound: (deps.playRandomSound || (() => {})) as any
    });

    const { setQuests } = deps;
    const { finalizeQuests } = useQuestsHandler(setQuests, deps.quests.activeQuests);
    const { registerEntity, extractNoun } = useEntityRegistry();
    const nearbyCaptureRef = useRef<{ active: boolean; isSilent: boolean; lines: DrawerLine[] }>({ active: false, isSilent: false, lines: [] });
    const corpseContentsRef = useRef<string | null>(null);
    const mountCargoCaptureRef = useRef<{ sessionStart: number; parent: string } | null>(null);
    const silentEquipmentCaptureProgressRef = useRef<EquipmentCaptureProgress>({ active: false });
    const pendingHelpInterestRef = useRef(false);
    const pendingWhoisRef = useRef<string | null>(null);
    const groupReportRef = useRef(false);
    const practiceReportRef = useRef(false);
    useEffect(() => {
        const onCommand = (event: Event) => {
            const command = (event as CustomEvent<{ cmd?: string }>).detail?.cmd || '';
            const whois = command.trim().match(/^whois\s+([\p{L}'-]+)\s*$/iu)?.[1];
            if (whois) pendingWhoisRef.current = whois;
            if (/^(?:gr|gro|grou|group)\s*$/i.test(command.trim())) groupReportRef.current = true;
            if (/^(?:pr|pra|prac|pract|practi|practic|practice)\s*$/i.test(command.trim())) practiceReportRef.current = true;
        };
        window.addEventListener('mume-command-sent', onCommand);
        return () => window.removeEventListener('mume-command-sent', onCommand);
    }, []);
    const identifiedObjectRef = useRef<{ name: string; time: number } | null>(null);
    const pendingCommXmlRef = useRef<{ tag: string; line: string; isSnoop: boolean } | null>(null);
    const textMapperStateRef = useRef(createTextMapperState());
    const scoutStopPendingRef = useRef(false);
    const scoutingRoomRef = useRef(false);
    const finalizeNearbyCapture = useCallback(() => {
        const capture = nearbyCaptureRef.current;
        const lines = capture.active ? [...capture.lines] : [];
        if (capture.active) setWhereLines(lines);
        if (capture.active && !capture.isSilent && !deps.isSpectateMode) {
            gmcpBus.emit('Game.WhereScan', {
                players: parseWhereScanPlayers(lines.map(line => line.text)),
                startedAt: performance.now(),
            });
        }
        const store = useUIStore.getState();
        const currentPopover = store.popoverState;
        if (currentPopover?.isCapturingWhere) {
            store.setPopoverState({
                ...currentPopover,
                capturedWhereLines: lines.map(line => line.html || line.text),
                isCapturingWhere: false
            });
        }
        nearbyCaptureRef.current = { active: false, isSilent: false, lines: [] };
        if (deps.captureStage.current === 'where') deps.captureStage.current = 'none' as any;
    }, [setWhereLines, deps.captureStage, deps.isSpectateMode]);
    
    // 3. The Reactive Capture Machine (The only capture system left)
    const capture = useCaptureParser({
        tracksPanelSync: true,
        captureSession: deps.captureSession,
        setCaptureSession: deps.setCaptureSession,
        setInventoryLines: sessionSetInventoryLines,
        setEqLines: sessionSetEqLines,
        setStatsLines: sessionSetStatsLines,
        setPracticeLines: sessionSetPracticeLines,
        setWhoLines,
        setWhoList: session.game.setWhoList,
        setScoreLines: sessionSetScoreLines,
        setInfoLines,
        setQuestLines,
        setAchievementLines,
        setContainerContents: session.game.setContainerContents,
        practiceHandler: deps.practiceHandler,
        registerEntity,
        ansiConvert: deps.ansiConvert,
        captureStage: deps.captureStage,
        setCharacterInfo
    });
    const spectateCaptureStage = useRef('none');
    const spectateCapture = useCaptureParser({
        captureSession: spectateSession?.game.captureSession ?? null,
        setCaptureSession: spectateSession?.game.setCaptureSession ?? (() => {}),
        setInventoryLines: spectateSession?.game.setInventoryLines ?? (() => {}),
        setEqLines: spectateSession?.game.setEqLines ?? (() => {}),
        setStatsLines: spectateSession?.game.setStatsLines ?? (() => {}),
        setPracticeLines: spectateSession?.game.setPracticeLines ?? (() => {}),
        setWhoLines: spectateSession?.game.setWhoLines ?? (() => {}),
        setWhoList: spectateSession?.game.setWhoList ?? (() => {}),
        setScoreLines: spectateSession?.game.setScoreLines ?? (() => {}),
        setInfoLines: spectateSession?.game.setInfoLines ?? (() => {}),
        setQuestLines: spectateSession?.game.setQuestLines ?? (() => {}),
        setAchievementLines: spectateSession?.game.setAchievementLines ?? (() => {}),
        setCharacterInfo: spectateSession
            ? info => spectateSession.vitals.setCharacterInfo(previous => ({ ...previous, ...info }))
            : undefined,
        setContainerContents: spectateSession?.game.setContainerContents,
        practiceHandler: deps.spectatePracticeHandler,
        registerEntity,
        ansiConvert: deps.ansiConvert,
        captureStage: spectateCaptureStage
    });
    const previousSpectateCaptureTargetRef = useRef(deps.spectateTarget);
    useEffect(() => {
        if (previousSpectateCaptureTargetRef.current === deps.spectateTarget) return;
        previousSpectateCaptureTargetRef.current = deps.spectateTarget;
        spectateCapture.resetSession();
    }, [deps.spectateTarget, spectateCapture.resetSession]);

    const { parseLogGmcp, resetSpectateContext } = useLogGmcpParser({
        isSpectateMode: deps.isSpectateMode,
        sessionMode: deps.sessionMode,
        addMessage: deps.addMessage,
        setSpectateStats: deps.setSpectateStats,
        setSpectateWaiting: deps.setSpectateWaiting,
        setSpectateCharacterName: deps.setSpectateCharacterName,
        spectateCharacterName: deps.spectateCharacterName,
        characterName: session.game.characterName,
        mapperRef: deps.mapperRef,
        setRoomName: deps.setSpectateRoomName,
        setRoomDesc: deps.setSpectateRoomDesc,
        setRoomZone: deps.setSpectateRoomZone,
        setRoomNum: deps.setSpectateRoomNum, 
        setCurrentTerrain,
        setRoomExits,
        detectLighting: deps.detectLighting,
        setWeather: deps.setWeather,
        setIsFoggy: deps.setIsFoggy,
        setSpectateWeather: deps.setSpectateWeather,
        setSpectateIsFoggy: deps.setSpectateIsFoggy,
        playMovementSound: deps.playMovementSound,
        playDoorSound: deps.playDoorSound
    });

    const router = useMessageRouter({
        roomCharacters: [...session.game.roomPlayers, ...session.game.roomNpcs],
        capture,
        setWhoList: session.game.setWhoList, 
        setWhereList: session.game.setWhereList, 
        setRoomItems: session.game.setRoomItems, 
        registerEntity: deps.registerEntity, 
        setCharacterInfo, 
        setDiscoveredItems: deps.setDiscoveredItems, 
        extractNoun, 
        ansiConvert: deps.ansiConvert,
        playerPosition: deps.playerPosition, 
        inlineCategories: deps.inlineCategories, 
        isSpectateMode: deps.isSpectateMode
    });

    const combat = useCombatParser({ 
        inCombatRef: deps.inCombatRef, 
        playHitImpactSound: deps.playHitImpactSound,
        playOofSound: deps.playOofSound, 
        playSpectateHitImpactSound: deps.playSpectateHitImpactSound,
        playSpectateOofSound: deps.playSpectateOofSound,
        playSpectateNearbyCombatSound: deps.playSpectateNearbyCombatSound,
        playKillSound: deps.playKillSound, 
        playLevelSound: deps.playLevelSound, 
        playEffect: deps.playEffect,
        playArrowHitSound: deps.playArrowHitSound,
        setInCombat,
        characterName: session.game.characterName, 
        spectateCharacterName: deps.spectateCharacterName,
        isSpectateMode: deps.isSpectateMode, 
        addMessage: deps.addMessage,
        groupMembers: deps.groupMembers,
        roomPlayers: deps.roomPlayers,
        setCharacterInfo,
        setOpponentHealthStatus,
        setOpponentName,
        triggerXpTicker: deps.triggerXpTicker,
        triggerTpTicker: deps.triggerTpTicker,
        setSpectateInCombat: deps.setSpectateInCombat,
        setSpectateOpponentName: deps.setSpectateOpponentName,
        setSpectateOpponentStatus: deps.setSpectateOpponentStatus
    });

    const xmlRoomDescriptionsRef = useRef({
        player: { active: false, completed: false },
        spectate: { active: false, completed: false },
    });

    const room = useRoomParser({
        roomNameRef: deps.roomNameRef, 
        roomDescRef: deps.roomDescRef as any,
        capture,
        spectateRoomName: deps.spectateRoomName, 
        spectateRoomDesc: deps.spectateRoomDesc, 
        isSpectateMode: deps.isSpectateMode
    });

    const refreshEquipmentCombatStats = useCallback(() => {
        // Equipment changes affect the prompt's OB, DB, PB, and armour values.
        // Request the same compact info payload used after a mood change.
        deps.executeCommandRef.current?.('info %O %D %k %A', false, true, true, false);
    }, [deps.executeCommandRef]);

    const inventorySyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (inventorySyncTimerRef.current !== null) {
            clearTimeout(inventorySyncTimerRef.current);
            inventorySyncTimerRef.current = null;
        }
    }, []);
    const scheduleInventorySync = useCallback(() => {
        if (inventorySyncTimerRef.current !== null) clearTimeout(inventorySyncTimerRef.current);
        inventorySyncTimerRef.current = setTimeout(() => {
            inventorySyncTimerRef.current = null;
            const panelData = usePanelDataStore.getState();
            if (panelData.session) {
                panelData.request('inventory', command => {
                    deps.executeCommandRef.current?.(command, true, true, false, true);
                }, true);
            } else {
                deps.executeCommandRef.current?.('inventory', true, true, false, true);
            }
        }, 150);
    }, [deps.executeCommandRef]);

    const refreshEncumbrance = useCallback(() => {
        beginCharacterInfoRefresh(['burden']);
        deps.executeCommandRef.current?.('info %C', true, true, true, false);
    }, [deps.executeCommandRef]);

    const actionTracker = useActionTracker({
        capture,
        roomNum: sessionRoomNum,
        setInventoryLines: sessionSetInventoryLines,
        setEqLines: sessionSetEqLines,
        inventoryLines: sessionInventoryLines,
        eqLines: sessionEqLines,
        roomItems: sessionRoomItems,
        setRoomItems: sessionSetRoomItems,
        containerContents: sessionContainerContents,
        setContainerContents: sessionSetContainerContents,
        registerEntity,
        setCharacterInfo,
        extractNoun,
        ansiConvert: deps.ansiConvert,
        onWear: () => {
            deps.playWearSound();
            refreshEquipmentCombatStats();
        },
        onRemove: () => {
            deps.playRemoveSound();
            refreshEquipmentCombatStats();
        },
        onGet: () => {
            deps.playEffect?.('get');
        },
        onDrop: () => {
            deps.playEffect?.('drop');
            scheduleInventorySync();
        },
        onSaddle: refreshEncumbrance,
        onUnsaddle: () => {
            refreshEncumbrance();
            scheduleInventorySync();
        }
    });

    const spellCompletion = useSpellCompletionTracker({
        playIncantationSound: deps.playIncantationSound,
        playEffect: deps.playEffect,
        playSpectateIncantationSound: deps.playSpectateIncantationSound,
        playSpectateEffect: deps.playSpectateSpellEffect
    });

    const comm = useCommParser({
        pendingGmcpCommRef: deps.pendingGmcpCommRef, 
        lastCommIdBySenderRef: deps.lastCommIdBySenderRef, 
        lastCommMsgIdRef: deps.lastCommMsgIdRef, 
        lastCommTimeRef: deps.lastCommTimeRef
    });

    const stat = useStatParser({
        setSpectateStats: spectateSession?.vitals.setStats,
        setMood: deps.setMood, 
        setStats, 
        setCharacterInfo, 
        inCombatRef: deps.inCombatRef, 
        executeCommandRef: deps.executeCommandRef, 
        capture
    });

    const atmosphere = useAtmosphereParser({
        setWeather: deps.setWeather, 
        setIsFoggy: deps.setIsFoggy, 
        setSpectateWeather: deps.setSpectateWeather,
        setSpectateIsFoggy: deps.setSpectateIsFoggy,
        setLightningEnabled: deps.setLightningEnabled,
        setSpectateLightningEnabled: deps.setSpectateLightningEnabled,
        triggerHaptic: deps.triggerHaptic,
        playDoorSound: deps.playDoorSound,
        playRideSound: deps.playRideSound,
        playStopRidingSound: deps.playStopRidingSound,
        playEffect: deps.playEffect,
        setPlayerPosition,
        setIsRiding,
        refreshCombatStats: refreshEquipmentCombatStats,
        isSpectateMode: deps.isSpectateMode,
        setSpectatePosition: deps.setSpectatePosition,
    });

    const prompt = usePromptParser({
        capture,
        setStats,
        setPlayerHealthStatus,
        setOpponentHealthStatus,
        setOpponentName,
        setBufferHealthStatus,
        setBufferName,
        finalizeCapture: capture.finalizeSession,
        isSpectateMode: deps.isSpectateMode,
        setSpectateStats: deps.setSpectateStats,
        captureStage: deps.captureStage,
        setSpectateOpponentName: deps.setSpectateOpponentName,
        setSpectateOpponentStatus: deps.setSpectateOpponentStatus,
        inCombatRef: deps.inCombatRef
    });

    const account = useAccountParser({
        gameState: deps.gameState as any,
        setGameState: deps.setGameState,
        accountStageRef: deps.accountStageRef,
        setAccountState: deps.setAccountState,
        setIsPasswordMode: deps.setIsPasswordMode,
        accountState: deps.accountState,
        executeCommandRef: deps.executeCommandRef,
        sendCommand: deps.sendCommand || (() => {}),
        addMessage: deps.addMessage,
        clearLog: deps.clearLog,
        captureStage: deps.captureStage,
        rememberLogin,
        loginName,
        loginPassword,
        setInput: deps.setInput,
        isMobile: deps.isMobile,
    });

    const parseShopList = useShopListParser(capture, deps);
    const parseGameplayPager = useGameplayPager({
        gameState: deps.gameState,
        sendCommand: deps.sendCommand,
        addMessage: deps.addMessage,
        ownsCapture: () => capture.isSilent() || capture.isPendingSilent()
            || nearbyCaptureRef.current.isSilent || deps.help.isHelpActiveRef.current
            || deps.help.isUiRequestedRef.current,
    });
    const parseAliasLine = useAliasParser();
    const time = useTimeParser({
        setGameTime,
        gameTime: deps.gameTime
    });

    const automator = useSpectateAutomator({
        spectateQueue: deps.spectateQueue,
        setSpectateQueue: deps.setSpectateQueue,
        lastSnoopStartTime: deps.lastSnoopStartTime,
        setLastSnoopStartTime: deps.setLastSnoopStartTime,
        spectateCharacterName: deps.spectateCharacterName,
        setSpectateCharacterName: deps.setSpectateCharacterName,
        executeCommand: (cmd: string) => deps.executeCommandRef.current?.(cmd),
        addSystemMessage: deps.addSystemMessage,
        isSpectateMode: deps.isSpectateMode,
        resetSpectateContext
    });

    // 4. Main Processing Pipeline
    const processLine = useCallback((line: string, tokensOrOptions?: any, chunkEffects?: Set<string>) => {
        if (line === null || line === undefined) return;

        const tokens = Array.isArray(tokensOrOptions) ? tokensOrOptions : undefined;
        const options = !Array.isArray(tokensOrOptions) ? tokensOrOptions : undefined;
        const isFramedPrompt = options?.isPrompt || (tokens as any)?.isPrompt;
        const isRedrawPrompt = options?.isRedrawPrompt || (tokens as any)?.isRedrawPrompt;

        const cleanLine = line.replace(/\r/g, '');

        let strippedLine = cleanLine;
        if (isFramedPrompt && cleanLine.includes('<prompt')) {
            strippedLine = cleanLine
                .replace(/<prompt[^>]*>|<\/prompt>/g, '')
                .replace(/&gt;/gi, '>')
                .replace(/&lt;/gi, '<')
                .replace(/&amp;/gi, '&');
        }
        
        let isSnoop = false;
        let isSnoopedPrompt = false;
        let lineToParse = strippedLine;
        const snoopMatch = cleanLine.match(SNOOP_PREFIX_REGEX);
        if (snoopMatch) {
            isSnoop = true;
            lineToParse = cleanLine.replace(SNOOP_PREFIX_REGEX, '$1');
            isSnoopedPrompt = /^<prompt\b[^>]*>[\s\S]*<\/prompt>$/i.test(stripAnsiCodes(lineToParse).trim());
            if (lineToParse.includes('<prompt')) {
                lineToParse = lineToParse
                    .replace(/<prompt[^>]*>|<\/prompt>/g, '')
                    .replace(/&gt;/gi, '>')
                    .replace(/&lt;/gi, '<')
                    .replace(/&amp;/gi, '&')
                    .trim();
            }
            isSnoopedPrompt ||= isSnoopedStatusPrompt(stripAnsiCodes(lineToParse));
        }
        const isPromptResolved = isFramedPrompt || isSnoopedPrompt;

        const pendingCommXml = pendingCommXmlRef.current;
        if (pendingCommXml) {
            lineToParse = joinCommXmlLines(pendingCommXml.line, lineToParse);
            isSnoop = pendingCommXml.isSnoop;
            const closeRegex = new RegExp(`<\\/${pendingCommXml.tag}>`, 'i');
            if (!closeRegex.test(lineToParse)) {
                pendingCommXmlRef.current = { ...pendingCommXml, line: lineToParse };
                return;
            }
            pendingCommXmlRef.current = null;
        } else {
            const unclosedCommTag = getUnclosedCommXmlTag(lineToParse);
            if (unclosedCommTag) {
                pendingCommXmlRef.current = { tag: unclosedCommTag, line: lineToParse, isSnoop };
                return;
            }
        }

        const lineCapture = isSnoop ? spectateCapture : capture;
        if (parseGameplayPager(lineToParse, isSnoop)) return;

        // --- Help Response Capture ---
        // Intercept help headers, buffer help output until the next prompt, suppress from log, and show in a popup card
        const lowerLine = lineToParse.toLowerCase();
        const isHeaderLine = !isSnoop && (lowerLine.includes('<header') || lowerLine.includes('&lt;header'));
        const isPromptLine = isPromptResolved || 
            lowerLine.includes('<prompt') || 
            lowerLine.includes('&lt;prompt') || 
            isPromptBoundaryLine(lineToParse) || 
            prompt.parsePrompt(stripAnsiCodes(lineToParse), isSnoop).isMatch;
        const isEndPromptLine = isPromptLine && !isHeaderLine;

        // Command feedback belongs to the reply, not the outgoing command. A MUME
        // prompt is the reliable boundary that marks that reply as complete.
        if (!isSnoop && isEndPromptLine) {
            useGameplayPagerStore.setState({ active: false, autoAdvance: false });
            commandLatency.recordPrompt();
            const completionEffect = consumeCommandCompletionSound();
            if (completionEffect && deps.isSoundEnabledRef.current) deps.playEffect(completionEffect);
        }

        if (deps.help.isUiRequestedRef.current) {
            if (isHeaderLine) {
                deps.help.setIsHelpActive(true);
                deps.help.setIsUiRequested(false);
            } else if (isEndPromptLine) {
                deps.help.setIsUiRequested(false);
                if (deps.help.handleNoHelpFound) {
                    deps.help.handleNoHelpFound();
                }
            }
        }

        if (deps.help.isHelpActiveRef.current) {
            if (isEndPromptLine) {
                if (deps.setPopoverState) {
                    deps.help.scheduleFinalizeHelp(deps.setPopoverState);
                }
            } else {
                // Strip the prompt tag and its contents if present on the header line
                const cleanHelpLine = lineToParse
                    .replace(/<(prompt)\b[^>]*>.*?<\/\1>/gi, '')
                    .replace(/&lt;(prompt)\b[^&]*&gt;.*?&lt;\/\1&gt;/gi, '')
                    .replace(/<\/?(?:header|help)\b[^>]*>/gi, '')
                    .replace(/&lt;\/?(?:header|help)\b[^&]*&gt;/gi, '');

                deps.help.parseHelpLine(cleanHelpLine);
                if (deps.setPopoverState && /^\s*See also:\s*.+/i.test(stripAnsiCodes(cleanHelpLine))) {
                    deps.help.finalizeHelp(deps.setPopoverState);
                }
                return;
            }
        }

        if (!isSnoop && deps.gameState === 'account' && isGameplayXmlLine(lineToParse)) {
            deps.accountStageRef.current = 'none' as any;
            deps.setAccountState(prev => ({
                ...prev,
                stage: 'none',
                currentPrompt: undefined,
                creationPrompt: undefined,
                selectedMenuCommand: null,
                selectedCharacter: null,
                charSelectTab: null,
                charCapture: null,
                isGathering: false
            }));
            useUIStore.getState().setUI({ drawer: !deps.isMobile ? 'status' : 'none', isDrawerPeeking: false, mapExpanded: true });
            deps.setIsPasswordMode(false);
            deps.setGameState('playing');
        }

        const snoopedRoomInfo = isSnoop ? extractXmlRoomInfo(lineToParse) : null;
        if (snoopedRoomInfo) {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('mume-spectate-room-update', {
                    detail: { ...snoopedRoomInfo, spectating: true }
                }));
            }
            gmcpBus.emit('Room.Info', { ...snoopedRoomInfo, spectating: true } as any);
        }
        
        // --- Enter/Exit Sound Triggers ---
        // MUME does not send <movein>/<moveout> wrapper tags.
        // Movement messages arrive as: "A <character>Name</character> leaves east."
        // or: "A <character>Name</character> has arrived from the north."
        if (!isSnoop || deps.isSpectateMode) {
            const cleanLower = stripAnsiCodes(lineToParse)
                .replace(/<[^>]+>|&lt;[^&]+&gt;/g, '')
                .toLowerCase()
                .trim();
            if (!cleanLower.startsWith('you ') && !cleanLower.startsWith("you're ") && !cleanLower.startsWith("you've ")) {
                const hasCharTag = /<character>|&lt;character/i.test(lineToParse);
                const isEnter = (hasCharTag && (cleanLower.includes(' arrived from ') || cleanLower.includes(' arrives from ') || cleanLower.includes(' rides in from '))) ||
                    /\b(arrived\s+from|arrives\s+from|rides\s+in\s+from)\b/i.test(cleanLower);
                const isExit = (hasCharTag && (/\bleaves\b/i.test(cleanLower) || cleanLower.includes(' flees ') || cleanLower.includes(' fled ') || cleanLower.includes(' rides '))) ||
                    /\b(leaves|flees|fled|rides)\s+(north|south|east|west|up|down|towards|into|to the)\b/i.test(cleanLower);

                if (isEnter) {
                    deps.playEffect?.('enter', { skipJitter: true });
                } else if (isExit) {
                    deps.playEffect?.('exit', { skipJitter: true });
                }
            }
        }

        if (!isSnoop) {
            const plainScoutLine = stripAnsiControlSequences(lineToParse).replace(/<[^>]*>/g, ' ').trim();
            if (typeof window !== 'undefined' && /^you quietly scout\b/i.test(plainScoutLine)) {
                scoutingRoomRef.current = true;
                router.updateRoomItemSnapshot('cancel');
                window.dispatchEvent(new CustomEvent('mume-mapper-scout-state', { detail: { active: true, response: true } }));
            } else if (/^you stop scouting\b/i.test(plainScoutLine)) {
                scoutStopPendingRef.current = true;
                setStats((previous: { conditions?: Record<string, boolean> }) => ({
                    ...previous,
                    conditions: { ...previous.conditions, waiting: false }
                }));
            }

            const xmlMoveDir = extractXmlMovementDir(lineToParse);
            if (xmlMoveDir !== null && typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('mume-mapper-move-confirmed', {
                    detail: { dir: xmlMoveDir || undefined, source: 'xml' }
                }));
            }
            const textMapperResult = consumeTextMapperLine(
                textMapperStateRef.current,
                lineToParse,
                isEndPromptLine
            );
            if (textMapperResult.roomName) setRoomName(textMapperResult.roomName);
            if (textMapperResult.roomDesc !== undefined) {
                setRoomDesc(textMapperResult.roomDesc);
                deps.roomDescRef.current = textMapperResult.roomDesc;
            }
            if (textMapperResult.roomZone) setRoomZone(textMapperResult.roomZone);
            if (textMapperResult.terrain) setCurrentTerrain(textMapperResult.terrain);
            if (textMapperResult.exits) setRoomExits(textMapperResult.exits);

            const event = textMapperResult.event;
            if (event && typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('mume-gmcp-room-info', { detail: event }));
            }
            if (isEndPromptLine && scoutStopPendingRef.current) {
                scoutStopPendingRef.current = false;
                scoutingRoomRef.current = false;
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('mume-mapper-scout-state', { detail: { active: false } }));
                }
                setStats((previous: { conditions?: Record<string, boolean> }) => ({
                    ...previous,
                    conditions: { ...previous.conditions, waiting: false }
                }));
            }
        }

        const snoopedRoomTitle = isSnoop ? extractXmlRoomTitle(lineToParse) : null;
        if (snoopedRoomTitle) {
            addSnoopedPlainLine(deps.addMessage, deps.ansiConvert, snoopedRoomTitle, undefined, 'room-name', true);
            return;
        }

        const snoopedMagicText = isSnoop ? extractXmlTagText(lineToParse, 'magic') : null;
        const isSnoopedMagic = !!snoopedMagicText;
        const playObservedSpellEffect = isSnoop ? deps.playSpectateSpellEffect : deps.playEffect;

        if (parseLogGmcp(lineToParse, isSnoop)) return;

        // --- Fast Path: Skip heavy tokenization during 'where' capture ---
        // The capture parser strips all tokens for 'where' lines anyway (useCaptureParser:134-137),
        // so running the full tokenizer (which rebuilds a growing player-name regex per line)
        // causes an O(N²) feedback loop that freezes the browser.
        const activeCapture = lineCapture.getActiveType();
        const expectedCaptureBeforeTokenize = normalizeStageToCaptureType(deps.captureStage.current) as any;
        const examination = activeCapture === 'examine' ? lineCapture.getSession?.() : null;
        const examinationCommand = examination?.metadata?.command || (expectedCaptureBeforeTokenize === 'examine' ? lineCapture.getPendingCommand?.() : '') || '';
        const inspectedTarget = examinationCommand.match(/^(?:examine|exa|ex)\s+(.+)$/i)?.[1]?.trim();
        const corpseHeading = stripAnsiCodes(lineToParse).replace(/<[^>]*>/g, '').match(/^\s*In the corpse of (.+?)(?:\s+\([^)]*\))?:\s*$/i);
        if (isEndPromptLine || (activeCapture !== 'examine' && expectedCaptureBeforeTokenize !== 'examine')) corpseContentsRef.current = null;
        if (!isSnoop && corpseHeading && inspectedTarget) corpseContentsRef.current = inspectedTarget;
        const cargoHeader = stripAnsiCodes(lineToParse).replace(/<[^>]*>/g, '').match(/^\s*(.+?)\s+is carrying:\s*$/i);
        if (isEndPromptLine || (mountCargoCaptureRef.current && mountCargoCaptureRef.current.sessionStart !== examination?.startTime)) mountCargoCaptureRef.current = null;
        if (!isSnoop && examination && inspectedTarget && cargoHeader && getResolvedTraitSections('cat-npc', cargoHeader[1], deps.inlineCategories || []).some(section => section.trait.id === 'trait-mount')) {
            mountCargoCaptureRef.current = { sessionStart: examination.startTime, parent: inspectedTarget };
        }
        const isWhereCapture = !isSnoop && (
            activeCapture === 'where' ||
            expectedCaptureBeforeTokenize === 'where' ||
            nearbyCaptureRef.current.active ||
            isWhereTableHeader(lineToParse)
        );
        // Skip entity tokenization during account phase — account text is pure terminal output
        // and inline-btn padding/bold/letter-spacing break monospace column alignment.
        const isAccountPhase = !isSnoop && deps.gameState === 'account' && !isGameplayXmlLine(lineToParse);

        let tokenizerContext: any;
        let derivedTokens: any[];
        let textOnly: string;
        let lower: string;

        if (isAccountPhase) {
            // Account text is raw terminal output. We trim leading/trailing whitespace
            // to ensure consistent alignment in the mobile log container.
            const ansiStripped = stripAnsiCodes(lineToParse);
            let normalized = decodeTextEntities(ansiStripped.trimEnd());

            // --- Privacy: Strip the "Host" column from `list` output ---
            // Matches the column header "Host" at the end of the header line.
            normalized = normalized.replace(/\s+Host\s*$/, '');
            // Matches trailing IP addresses in dashed notation (e.g. 162-236-88-200)
            // and fully qualified domain names (e.g. 112.lightspeed.moblal.sbcglobal.net)
            // that appear after the delete/rent fields in character list entries.
            normalized = redactAccountDisplayLine(normalized);

            tokenizerContext = {};
            derivedTokens = [];
            textOnly = normalized;
            lower = normalized.toLowerCase();
        } else if (isWhereCapture) {
            // Lightweight path: extract text without full tokenization
            const stripped = stripInlineMarkup(lineToParse);
            tokenizerContext = {};
            derivedTokens = [{ type: 'text', content: stripped }];
            textOnly = stripped;
            lower = stripped.toLowerCase();
        } else {
            const tokenizer = Tokenizer.getInstance();
            tokenizer.reset('room');
            
            const containerCmd = activeCapture === 'container'
                ? (lineCapture.getSession()?.metadata?.command || '')
                : expectedCaptureBeforeTokenize === 'container' ? (lineCapture.getPendingCommand?.() || '') : '';
            const lowerCmd = containerCmd.toLowerCase().trim();
            let parent: string | undefined = undefined;
            if (lowerCmd.startsWith('look in ')) {
                parent = containerCmd.slice('look in '.length).trim();
            } else if (lowerCmd.startsWith('look inside ')) {
                parent = containerCmd.slice('look inside '.length).trim();
            }

            tokenizerContext = {
                target: session.vitals.target,
                buttons: deps.btn?.buttonsRef?.current || [],
                registeredPlayers: [...new Set([
                    ...Object.values(deps.entitiesRef.current || {})
                        .filter(e => e.capabilities.includes(EntityCapability.Player))
                        .map(p => p.name),
                    ...(deps.groupMembers || []).map(member => member.name || member.label || '').filter(Boolean),
                    ...(deps.bufferName ? [deps.bufferName] : [])
                ])],
                currentOccupants: [
                    ...Object.values(useRoomStore.getState().chars || {}),
                    ...(Array.isArray(deps.roomPlayers) ? deps.roomPlayers : []),
                    ...(Array.isArray(deps.roomNpcs) ? deps.roomNpcs : []),
                    ...Object.values(deps.entitiesRef.current || {})
                        .filter(e => e.capabilities.includes(EntityCapability.Npc))
                        .map(e => ({ id: e.id, name: e.name, type: 'npc' as const }))
                ],
                inlineCategories: deps.inlineCategories || [],
                npcColor: deps.npcColor,
                playerColor: deps.playerColor,
                objectColor: deps.objectColor,
                roomColor: deps.roomColor,
                parent
            };

            const lowerLine = lineToParse.toLowerCase();
            const isHeaderLine = lowerLine.includes('in your') || 
                                 lowerLine.includes('in the') ||
                                 lowerLine.includes('in a ') ||
                                 lowerLine.includes('when you look inside') ||
                                 lowerLine.includes('when you look in') ||
                                 lowerLine.includes('it is empty.') ||
                                 lowerLine.includes('<header>');

            const objectCaptureContext = activeCapture !== 'none' ? activeCapture : expectedCaptureBeforeTokenize;
            const locationHint = getPersonalContainerHeaderLocation(lineToParse) ?? (objectCaptureContext === 'inventory'
                ? 'carried'
                : objectCaptureContext === 'equipment'
                    ? 'worn'
                    : (objectCaptureContext === 'container' && !isHeaderLine)
                        ? 'container'
                        : undefined);
            const effectiveTokens = isSnoop || locationHint ? null : tokens;
            derivedTokens = effectiveTokens || tokenizer.tokenize(lineToParse, tokenizerContext, locationHint);
            if (!isSnoop && practiceReportRef.current) {
                const text = derivedTokens.map((token: Token) => token.content).join('');
                const match = text.match(/^\s*([\p{L}][\p{L}' -]*?)\s{2,}(?:(?:\d+\s*\/\s*\d+\s+)?(?:\d+%|very good|awful|bad|poor|average|fair|good|excellent|superb))(?=\s|$)/iu);
                if (match) {
                    const name = match[1].trim();
                    const start = text.indexOf(name);
                    const end = start + name.length;
                    let offset = 0;
                    derivedTokens = derivedTokens.flatMap((token: Token) => {
                        const tokenStart = offset;
                        offset += token.content.length;
                        if (tokenStart > start || offset < end || token.type === 'entity') return [token];
                        const before = start - tokenStart, after = end - tokenStart;
                        return [
                            ...(before ? [{ ...token, content: token.content.slice(0, before) }] : []),
                            { type: 'entity', content: name, entityId: `practice:${name.toLowerCase()}`, metadata: { kind: 'practice', category: 'cat-practice-skill', cmd: 'practice-skill', context: name, action: 'menu', menuDisplay: 'list' } } as EntityToken,
                            ...(after < token.content.length ? [{ ...token, content: token.content.slice(after) }] : [])
                        ];
                    });
                }
                if (isEndPromptLine) practiceReportRef.current = false;
            }
            if (!isSnoop && groupReportRef.current) {
                const groupText = derivedTokens.map((token: Token) => token.content).join('');
                const row = groupText.match(/^\s*([\p{L}][\p{L}'-]*)\s{2,}(?:(?:\d+\s*\/\s*\d+)|(?:healthy|fine|hurt|wounded|bad|awful|dying|stunned))\b/iu);
                if (row) {
                    let offset = 0;
                    const start = groupText.indexOf(row[1]);
                    const end = start + row[1].length;
                    derivedTokens = derivedTokens.flatMap((token: Token) => {
                        const tokenStart = offset;
                        offset += token.content.length;
                        if (tokenStart > start || offset < end || token.type === 'entity') return [token];
                        const before = start - tokenStart;
                        const after = end - tokenStart;
                        return [
                            ...(before ? [{ ...token, content: token.content.slice(0, before) }] : []),
                            { type: 'entity', content: row[1], entityId: row[1].toLowerCase(), metadata: { kind: 'player', category: 'cat-ally-remote', context: row[1], location: 'none', action: 'menu', glowColor: deps.playerColor } } as EntityToken,
                            ...(after < token.content.length ? [{ ...token, content: token.content.slice(after) }] : [])
                        ];
                    });
                }
                if (isEndPromptLine) groupReportRef.current = false;
            }
            const whoisTarget = !isSnoop ? pendingWhoisRef.current : null;
            if (whoisTarget) {
                let remaining = whoisTarget;
                derivedTokens = derivedTokens.flatMap((token: Token) => {
                    if (!remaining || (token.type !== 'text' && token.type !== 'ansi')) return [token];
                    const match = token.content.match(/^\s*([\p{L}'-]+)/u);
                    if (!match || match[1].toLowerCase() !== remaining.toLowerCase()) return [token];
                    const start = match[0].length - match[1].length;
                    remaining = '';
                    return [
                        ...(start ? [{ ...token, content: token.content.slice(0, start) }] : []),
                        { type: 'entity', content: match[1], entityId: match[1].toLowerCase(), metadata: { kind: 'player', category: 'cat-ally-remote', context: match[1], location: 'none', action: 'menu', glowColor: deps.playerColor } } as EntityToken,
                        ...(match[0].length < token.content.length ? [{ ...token, content: token.content.slice(match[0].length) }] : [])
                    ];
                });
                if (!remaining || isEndPromptLine) pendingWhoisRef.current = null;
            }
            if ((mountCargoCaptureRef.current && !cargoHeader || corpseContentsRef.current && !corpseHeading) && activeCapture === 'examine') {
                const parent = corpseContentsRef.current || mountCargoCaptureRef.current!.parent;
                const category = corpseContentsRef.current ? 'cat-container-item' : 'cat-mount-object';
                derivedTokens = derivedTokens.map((token: Token) => token.type === 'entity' && (token.metadata?.kind === 'object' || token.metadata?.category?.includes('object'))
                    ? { ...token, entityId: `contents@${category}@${parent}|${token.entityId}`, metadata: { ...token.metadata, category, location: corpseContentsRef.current ? 'container' : 'room', parent } }
                    : token);
                if (!derivedTokens.some((token: Token) => token.type === 'entity' && token.metadata?.category === category)) {
                    const text = derivedTokens.map((token: Token) => token.content).join('');
                    const item = text.match(/^(\s*(?:a|an|the|some)\s+)(.+?)(\s+\([^)]*\))?\s*$/i);
                    if (item && !/[.!?:]$/.test(item[2])) {
                        const name = item[2].trim();
                        derivedTokens = [
                            { type:'text', content:item[1] },
                            { type:'entity', content:name, entityId:`contents@${category}@${parent}|${name.toLowerCase()}`, metadata:{kind:'object', category, location:corpseContentsRef.current ? 'container' : 'room', context:extractNoun(name), parent, action:'menu'} },
                            ...(item[3] ? [{type:'text', content:item[3]}] : [])
                        ];
                    }
                }
            }
            textOnly = derivedTokens.map((t: any) => t.content).join('');
            lower = textOnly.toLowerCase();
        }

        if (parseAliasLine(lineToParse, isSnoop, deps.isSpectateMode,
            command => deps.executeCommandRef.current?.(command, true, true, false, true, { shouldFocus: false }))) return;
        if (isSnoop && textOnly.trim().length === 0 && !isEndPromptLine) return;
        if (!isSnoop && capture.shouldSuppressSilentBlank(textOnly)) return;

        if (!isSnoop && /^you hear some .*\bnoise from the .+\.?$/i.test(textOnly.trim())) {
            deps.playEffect('move', { pitch: 1.05, volume: 0.6, filterFrequency: 500 });
        }

        // Practice confirmations arrive after the practice-list capture has closed,
        // so the live line stream is the reliable place to trigger this effect.
        if (!isSnoop && /You took \d+ out of \d+ sessions?.*knowledge is now \d+%/i.test(textOnly)) {
            deps.playEffect('practice');
        }
        playRescueMessageSound(textOnly, isSnoop, Boolean(deps.isSpectateMode), deps.playEffect, deps.playSpectateSpellEffect);

        if ((!isSnoop || deps.isSpectateMode) && /^As you call upon Elbereth,\s+.+\s+shivers in pain\.?$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('dispelevil');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^Your exhalation of a black wind withers (?:and weakens )?all in its path(?:\.{1,3}|…)?$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('blackbreath');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^A magic mushroom suddenly appears\.$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('createfood');
        }
        if ((!isSnoop || deps.isSpectateMode) && (isSnoopedMagic || hasXmlTag(lineToParse, 'magic')) && /^.+ is recharged\.$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('createlight');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^The .+ is filled with a bright light\.$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('breakdoor');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^The .+ seems to blur for a while\.$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('blockdoor');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^As you call on ancient powers,\s+.+\s+twists in great pain\.?$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('harm');
        }
        if ((!isSnoop || deps.isSpectateMode) && /\bseems to be blinded[!.]?\s*$/i.test(textOnly.trim())) {
            playObservedSpellEffect?.('blind');
        }

        if (!isSnoop) {
            const identified = textOnly.trim().match(/^You identify\s+(.+?)\.$/i);
            if (identified) identifiedObjectRef.current = { name: identified[1], time: Date.now() };
            const pendingObject = identifiedObjectRef.current;
            const magicTarget = (pendingObject && Date.now() - pendingObject.time < 60000
                ? parseIdentifyMagicKey(textOnly, pendingObject.name, useRoomStore.getState().roomZone) : null)
                || parseMagicKeyLine(textOnly, deps.roomNameRef.current, useRoomStore.getState().roomZone);
            if (magicTarget) {
                if (magicTarget.sourceSpell === 'identify') identifiedObjectRef.current = null;
                const settings = useSettingsStore.getState();
                settings.setTeleportTargets(upsertMagicKeyTarget(settings.teleportTargets, magicTarget));
            }
        }

        // 2. Room Detection & Trigger Processing
        const isImportant = lineToParse.includes('\x1b[1m') || lineToParse.includes('\x1b[33m') ||
            /\bis dead!\s*r\.?i\.?p\b/i.test(lower) || /\byou have slain\b/i.test(lower) ||
            /\byou are dead\b/i.test(lower);
        const isRoom = lineToParse.includes('\x1b[32m') && textOnly.startsWith('  ');
        const isRoomDescription = isRoom && textOnly.length > 5;
        const hasRoomObjectEntity = derivedTokens.some((token: any) => token.type === 'entity'
            && token.metadata?.kind === 'object'
            && token.metadata?.location === 'room');
        const xmlRoomTitle = hasXmlTag(lineToParse, 'name')
            ? extractXmlRoomTitle(decodeTextEntities(lineToParse))
            : null;
        const decodedXmlLine = decodeTextEntities(lineToParse);
        const xmlRoomDescription = xmlRoomDescriptionsRef.current[isSnoop ? 'spectate' : 'player'];
        const startsXmlRoomDesc = hasXmlTag(lineToParse, 'description');
        const xmlDescEndMatch = /<\/(?:description|room)\b[^>]*>/i.exec(decodedXmlLine);
        const endsXmlRoomDesc = Boolean(xmlDescEndMatch);
        const hasTextBeforeXmlDescEnd = Boolean(
            xmlDescEndMatch && decodedXmlLine
                .slice(0, xmlDescEndMatch.index)
                .replace(/<[^>]*>/g, '')
                .replace(/\x1b\[[0-9;]*m/g, '')
                .trim()
                .length > 0
        );
        if (xmlRoomTitle || isPromptResolved) {
            xmlRoomDescription.completed = false;
            xmlRoomDescription.active = false;
        }
        if (startsXmlRoomDesc) {
            xmlRoomDescription.active = true;
        }
        const closesBeforeLineText = endsXmlRoomDesc && !hasTextBeforeXmlDescEnd;
        const isXmlRoomDescLine = !xmlRoomTitle && !isPromptResolved && !closesBeforeLineText
            && xmlRoomDescription.active && textOnly.trim().length > 0;
        if (endsXmlRoomDesc) {
            xmlRoomDescription.completed = true;
            xmlRoomDescription.active = false;
        }
        const parsedRoomType = !isSnoop || deps.isSpectateMode
            ? room.parseRoomLine(textOnly, lineToParse, isSnoop, hasRoomObjectEntity)
            : null;
        const effectiveParsedRoomType = (xmlRoomDescription.completed && parsedRoomType === 'room-description') ? null : parsedRoomType;
        const roomType = xmlRoomTitle ? 'room-name' : (isXmlRoomDescLine ? 'room-description' : effectiveParsedRoomType);
        const isEffectivelyRoomDesc = isRoomDescription || roomType === 'room-description';
        const isRoomOutput = isRoom || isEffectivelyRoomDesc || roomType === 'room-name' ||
            lower.startsWith('exits:') || lower.startsWith('obvious exits');

        // 1. System/Trigger Processing (skip sound triggers for room descriptions)
        processTriggers(lineToParse, isEffectivelyRoomDesc);

        const promptInfo = prompt.parsePrompt(textOnly, isSnoop);
        const isEndPrompt = isPromptResolved || promptInfo.isMatch;

        // 3. Sub-Parser Dispatch
        let msgType: MessageType = 'game';
        const resourceGain = parseResourceGainLine(textOnly);
        
        const combatType = isEffectivelyRoomDesc || isEndPrompt ? null : combat.parseCombatLine(textOnly, lineToParse, isSnoop);
        const isCombatMessage = Boolean(combatType);
        if (combatType) msgType = combatType;

        if (roomType) msgType = roomType;

        const isProtectedLiveLine = isCombatMessage || isRoomOutput ||
            isSelfPositionFeedback(lower) || isLiveCharacterStateOrMovement(lower) ||
            isImportant;
        const isSilentWhoCapture = !isSnoop && !isEndPrompt && (
            (capture.getActiveType() === 'who' && capture.isSilent()) ||
            (normalizeStageToCaptureType(deps.captureStage.current) === 'who' && capture.isPendingSilent())
        );
        const isSilentEquipmentCapture = !isSnoop && (
            (capture.getActiveType() === 'equipment' && capture.isSilent()) ||
            (normalizeStageToCaptureType(deps.captureStage.current) === 'equipment' && capture.isPendingSilent())
        );
        const isSilentEquipmentResponseLine = !isSnoop && !isEndPrompt && !isCombatMessage && isSilentEquipmentCaptureResponseLine(
            textOnly,
            lineToParse,
            isSilentEquipmentCapture,
            silentEquipmentCaptureProgressRef
        );
        const isSilentScoreResponseLine = !isSnoop &&
            /\d+\/\d+ hits, \d+\/\d+ mana, and \d+\/\d+ moves/i.test(lower) &&
            capture.shouldSuppressSilentScoreResponse();
        let isVisible = router.determineVisibility(lower, isSnoop) &&
            !isSilentWhoCapture && !isSilentEquipmentResponseLine && !isSilentScoreResponseLine;

        const commResult = comm.parseComm(lineToParse, textOnly, lower);
        if (commResult.isSuppressed) return;
        const typedInspectionPending = !isSnoop && useMumeTwoInspectionStore.getState().pending &&
            (['examine', 'consider', 'inventory', 'equipment', 'info', 'container'].includes(expectedCaptureBeforeTokenize) ||
             ['examine', 'consider', 'inventory', 'equipment', 'info', 'container'].includes(capture.getActiveType()));
        if (typedInspectionPending && !isEndPrompt && !isCombatMessage && commResult.msgType === 'game'
            && !isEnvironmentEventLine(textOnly)) isVisible = false;
        if (commResult.msgType !== 'game') msgType = commResult.msgType;
        const isSilentInspectCapture = !isSnoop && (
            (capture.isSilent() && (capture.getActiveType() === 'examine' || capture.getActiveType() === 'consider' || capture.getActiveType() === 'container')) ||
            (capture.isPendingSilent() && (expectedCaptureBeforeTokenize === 'examine' || expectedCaptureBeforeTokenize === 'consider' || expectedCaptureBeforeTokenize === 'container'))
        );
        if (shouldHideSilentLootCapture({
            activeType: capture.getActiveType(), expectedType: expectedCaptureBeforeTokenize,
            activeSilent: capture.isSilent(), pendingSilent: capture.isPendingSilent(),
            isSnoop, isPrompt: isEndPrompt,
            isLive: isCombatMessage || roomType === 'room-name' || (isSilentInspectCapture ? isXmlRoomDescLine : isEffectivelyRoomDesc) || lower.startsWith('exits:')
                || lower.startsWith('obvious exits') || isSelfPositionFeedback(lower) || isLiveCharacterStateOrMovement(lower)
                || /\bis dead!\s*r\.?i\.?p\b|\byou have slain\b|\byou are dead\b/i.test(lower),
            isCommunication: commResult.msgType !== 'game', isEnvironment: isEnvironmentEventLine(textOnly)
        })) isVisible = false;
        // Silent popover examinations own their full response. Room-style XML
        // markup inside an examine reply must not leak those lines into the log.
        if (isSilentInspectCapture && !isSnoop && !isEndPrompt && !isCombatMessage
            && commResult.msgType === 'game' && !isEnvironmentEventLine(textOnly)) isVisible = false;
        const plainSpectateTell = textOnly.match(/^(.+?)\s+(?:tells?\s+you|whispers?\s+you)\s*[:,]?\s*['"]?(spectateon|spectateoff)['"]?[.!]?\s*$/i);
        const spectateTellCommand = normalizeSpectateTellCommand(commResult.commText || plainSpectateTell?.[2]);
        const tellSpectateControlEnabled = useSettingsStore.getState().enableTellSpectateControl;
        const isSpectateControlTell =
            !isSnoop &&
            tellSpectateControlEnabled &&
            ((commResult.msgType === 'comm' &&
                (commResult.replyCommand === 'tell' || commResult.replyCommand === 'whisper') &&
                /^(?:tells? you|whispers? you)$/i.test(commResult.commAction || '')) ||
                Boolean(plainSpectateTell));
        const requestedName = normalizeSpectatePlayerName(
            commResult.commSender || commResult.replyTarget || plainSpectateTell?.[1]
        );
        if (
            isSpectateControlTell &&
            spectateTellCommand === 'spectateon'
        ) {
            if (requestedName) {
                automator.addToQueue(requestedName);
            }
        }
        if (
            isSpectateControlTell &&
            spectateTellCommand === 'spectateoff'
        ) {
            if (requestedName) {
                automator.stopSpectatingName(requestedName);
            }
        }

        if (!isSnoop && capture.shouldSuppressCommandEcho(textOnly, promptInfo.attachedText)) {
            return;
        }

        const isAccountRelatedStage = ['login', 'account-menu', 'character-creation', 'stat-editing'].includes(deps.accountState.stage);

        if (!isSnoop && deps.gameState === 'account' && promptInfo.isMatch) {
            if (promptInfo.promptPart.trim() !== 'Account>' && !isAccountRelatedStage) {
                deps.accountStageRef.current = 'none' as any;
                deps.setAccountState(prev => ({
                    ...prev,
                    stage: 'none',
                    currentPrompt: undefined,
                    creationPrompt: undefined,
                    selectedMenuCommand: null,
                    selectedCharacter: null,
                    charSelectTab: null,
                    charCapture: null,
                    isGathering: false
                }));
                useUIStore.getState().setUI({ drawer: !deps.isMobile ? 'status' : 'none', isDrawerPeeking: false, mapExpanded: true });
                deps.setGameState('playing');
            }
        }

        // This shared stage describes the latest command sent, which can already
        // be a later queued request while an earlier response is still streaming.
        // Use it only to bootstrap headerless output, never to close an active
        // header-driven capture.
        const expectedCaptureType = normalizeStageToCaptureType(deps.captureStage.current) as any;
        const captureAttachedText = (promptInfo as any).attachedText?.trim();
        // `/misc build <zone> list` rows are `[zone:room] ...`, which the prompt
        // parser mistakes for a bracket prompt (e.g. `[0:0]`). While the build-list
        // capture is expected or active, treat those rows as data, not boundaries.
        const isBuildListRow = (expectedCaptureType === 'shaper_live_build_list' ||
            capture.getActiveType() === 'shaper_live_build_list') &&
            /^\s*\[\d+:\d+\]/.test(textOnly);
        const isCaptureBoundary = !isBuildListRow &&
            (isEndPromptLine || isPromptResolved || promptInfo.isMatch || isPromptBoundaryLine(textOnly));
        // While a live import runs, feed every output line to the dedicated
        // collector (it ignores `/at` teleport movement and resolves on the first
        // prompt after real content) instead of the fragile capture session.
        if (!isSnoop && useShaperLiveImportStore.getState().importing) {
            useShaperLiveImportStore.getState().collectLine(textOnly, isCaptureBoundary && !promptInfo.attachedText);
        }
        const archiveCaptureTypes = ['board_list', 'board_read', 'mail_list', 'mail_read', 'book_read'];
        const isArchiveCapture = archiveCaptureTypes.includes(expectedCaptureType) || archiveCaptureTypes.includes(capture.getActiveType());
        const effectiveCaptureText = isArchiveCapture && captureAttachedText ? captureAttachedText : textOnly;
        const effectiveCaptureBoundary = isCaptureBoundary && !(isArchiveCapture && captureAttachedText);
        // Nearby capture records the `where` table for the Nearby roster drawer tab.
        // When triggered silently (e.g. from drawer refresh), it suppresses lines from the log.
        // When triggered manually (e.g. user typed `where`), lines flow to the log with inline ally buttons.
        const isWhereStart = isWhereTableHeader(textOnly);
        if (!isSnoop && (nearbyCaptureRef.current.active || expectedCaptureType === 'where' || isWhereStart)) {
            if (isCaptureBoundary) {
                finalizeNearbyCapture();
            } else if (isWhereTableLine(textOnly)) {
                if (!nearbyCaptureRef.current.active) {
                    const isSilent = capture.isPendingSilent();
                    nearbyCaptureRef.current = { active: true, isSilent, lines: [] };
                    if (isSilent) {
                        capture.clearPendingFlags();
                    }
                }
                nearbyCaptureRef.current.lines.push(createWhereLine(lineToParse, deps.ansiConvert, registerEntity));
                if (nearbyCaptureRef.current.lines.length >= 40) {
                    finalizeNearbyCapture();
                }
                if (nearbyCaptureRef.current.isSilent) {
                    return;
                }
            } else if (nearbyCaptureRef.current.active && !stripInlineMarkup(textOnly).trim()) {
                // The server may insert blank lines between the heading and player rows.
                if (nearbyCaptureRef.current.isSilent) return;
            } else if (!nearbyCaptureRef.current.active && expectedCaptureType === 'where') {
                deps.captureStage.current = 'none' as any;
            }
        }

        const accountParserLine = isAccountPhase ? redactAccountDisplayLine(lineToParse.trimEnd()) : textOnly;
        if (account.parseAccountLine(accountParserLine, isPromptResolved)) return;
        if (stat.parseCompactCombatInfo(textOnly, isSnoop)) return;
        const isShopGoldReply = !isSnoop && usePanelDataStore.getState().isActive('gold');
        if (stat.parseGlobalStatus(textOnly, lower, !isSnoop, isSnoop)) msgType = 'info' as any;
        if (isShopGoldReply && usePanelDataStore.getState().status.gold === 'ready') return;
        if (stat.parseDetailedScore(textOnly, lower)) msgType = 'info' as any;

        // --- Shop List Capture ---
        if (!isSnoop && !isAccountPhase && parseShopList(textOnly, isCaptureBoundary)) return;

        // Action Tracking (for manual inventory updates)
        actionTracker.trackAction(lineToParse, textOnly, lower);
        if (!isSnoop && !scoutingRoomRef.current) {
            if (roomType === 'room-name') router.updateRoomItemSnapshot('start');
            else if (/^(?:obvious exits\b|exits:)/i.test(textOnly.trim())) router.updateRoomItemSnapshot('finish');
            else if (isCombatMessage) router.updateRoomItemSnapshot('cancel');
            else if (isEndPrompt) router.updateRoomItemSnapshot('finish');
        }
        if (!isSnoop && !scoutingRoomRef.current && roomType !== 'room-name' && !isEndPrompt) router.detectItemsInRoom(textOnly, lineToParse, false, {
            isRoomContext: isEffectivelyRoomDesc || /<room\b/i.test(lineToParse),
            expectedCaptureType: expectedCaptureBeforeTokenize,
            activeCaptureType: activeCapture,
            tokens: derivedTokens
        });
        if (!isSnoop && !scoutingRoomRef.current) router.trackRoomItemAction(textOnly, lineToParse, false);

        // Play buy/sell sound on buy/sell notifications
        if (!isSnoop && !isEffectivelyRoomDesc && (
            lower.includes('you now have a') ||
            lower.includes('you now have an') ||
            lower.includes('you sell a') ||
            lower.includes('you sell an')
        )) {
            deps.playBuySellSound?.();
        }
        
        // --- Capture Boundary Handling ---
        // Prompt lines end list-style captures and should never be stored as
        // drawer content. A new drawer header can also arrive before the previous
        // capture sees a prompt, so switch sessions at the header boundary.
        let skipCaptureAccumulation = effectiveCaptureBoundary;
        if (!isSnoop && effectiveCaptureBoundary) {
            if (!capture.hasSession() && capture.getPendingCommand()) {
                usePinnedGearReportStore.getState().finishAction(capture.getPendingCommand()!, []);
                useMumeTwoInspectionStore.getState().finish(capture.getPendingCommand()!, []);
            }
            const wasSilentInspectBoundary = isEndPrompt && (
                (capture.hasSession() && capture.isSilent() && (capture.getActiveType() === 'examine' || capture.getActiveType() === 'consider')) ||
                (!capture.hasSession() && capture.isPendingSilent() && (expectedCaptureType === 'examine' || expectedCaptureType === 'consider'))
            );
            if (wasSilentInspectBoundary) {
                isVisible = false;
            }
            if (capture.hasSession()) {
                capture.finalizeSession();
            } else if (expectedCaptureType === 'practice_action') {
                const practice = useCommandPracticeStore.getState();
                practice.complete(practice.requestId, []);
            } else if (expectedCaptureType === 'shop_action') {
                const shop = useCommandShopStore.getState();
                shop.receiveOutput(shop.requestId, []);
            } else if (['whois', 'examine', 'consider', 'command_report', 'room_action', 'help_action', 'stats', 'score', 'info'].includes(expectedCaptureType)) {
                const uiStore = useUIStore.getState();
                const currentPopover = uiStore.popoverState;
                const matchesInspection = !currentPopover?.sceneInlineTarget ||
                    currentPopover.sceneInspectionCommand === capture.getPendingCommand();
                if (currentPopover?.isCapturingCommandReport && expectedCaptureType === 'command_report' && currentPopover.commandReportCommand === capture.getPendingCommand()) {
                    uiStore.setPopoverState({ ...currentPopover, capturedCommandReportLines: [], isCapturingCommandReport: false });
                } else if (currentPopover?.isCapturingWhois && expectedCaptureType === 'whois' && matchesInspection) {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedWhoisLines: [],
                        isCapturingWhois: false
                    });
                } else if (currentPopover?.isCapturingExamine && expectedCaptureType === 'examine' && matchesInspection) {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedExamineLines: [],
                        isCapturingExamine: false
                    });
                } else if (currentPopover?.isCapturingConsider && expectedCaptureType === 'consider' && matchesInspection) {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedConsiderLines: [],
                        isCapturingConsider: false
                    });
                } else if (currentPopover?.isCapturingHelp && expectedCaptureType === 'help_action') {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedHelpLines: [],
                        isCapturingHelp: false
                    });
                } else if (currentPopover?.isCapturingRoomAction && expectedCaptureType === 'room_action') {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedRoomActionLines: [],
                        isCapturingRoomAction: false
                    });
                } else if (
                    currentPopover?.isCapturingPersonalAction &&
                    ((currentPopover.personalActionKind === 'stat' && expectedCaptureType === 'stats') ||
                        currentPopover.personalActionKind === expectedCaptureType)
                ) {
                    uiStore.setPopoverState({
                        ...currentPopover,
                        capturedPersonalActionLines: [],
                        isCapturingPersonalAction: false
                    });
                }
            }
            capture.clearPendingFlags?.();
            if (deps.captureStage.current !== 'none') {
                deps.captureStage.current = 'none' as any;
            }
        } else if (isSnoop && effectiveCaptureBoundary && lineCapture.hasSession()) {
            lineCapture.finalizeSession();
            lineCapture.clearPendingFlags();
        }

        const detectedCaptureType = !effectiveCaptureBoundary && !isAccountPhase
            ? lineCapture.checkTriggers(effectiveCaptureText, captureAttachedText)
            : null;
        const rawIncomingCaptureType = isSnoop &&
            !['equipment', 'inventory', 'practice'].includes(detectedCaptureType || '')
            ? null
            : detectedCaptureType;
        // "When you look inside..." inside an examine response belongs to that
        // examine capture rather than starting an unsilenced container capture.
        const incomingCaptureType = !isSnoop && rawIncomingCaptureType && rawIncomingCaptureType !== 'examine' && (
            lineCapture.getActiveType() === 'examine' ||
            (!lineCapture.hasSession() && expectedCaptureType === 'examine')
        )
            ? null
            : rawIncomingCaptureType;
        // A repeated gear header means a fresh snapshot even when the prior
        // response's prompt boundary was missed. Publish the previous list so
        // the Gear panel does not stay stale while the new response is parsed.
        if (
            incomingCaptureType &&
            incomingCaptureType === lineCapture.getActiveType() &&
            ['equipment', 'inventory'].includes(incomingCaptureType)
        ) {
            lineCapture.finalizeSession();
        }
        if (incomingCaptureType && lineCapture.hasSession() && incomingCaptureType !== lineCapture.getActiveType()) {
            const activeType = lineCapture.getActiveType();
            const isInfoSession = activeType === 'shaper_mob_info' || activeType === 'shaper_obj_info';
            const isStatTrigger = incomingCaptureType === 'shaper_mob_stat' || incomingCaptureType === 'shaper_obj_stat';
            if (!(isInfoSession && isStatTrigger)) {
                lineCapture.finalizeSession();
            }
        }

        // --- Explicit Capture Bootstrap ---
        // Some MUME list commands do not always start with a stable header. If the
        // command middleware marked an expected capture type, begin on first output.
        const canStartExpectedCapture = (
            !isSnoop &&
            !effectiveCaptureBoundary &&
            !capture.hasSession() &&
            !incomingCaptureType &&
            canBootstrapExpectedCapture(expectedCaptureType)
        );
        if (canStartExpectedCapture) {
            capture.startSession(expectedCaptureType);
        }

        let finalTokens = derivedTokens;

        if (!isSnoop) {
            const seeAlsoMatch = textOnly.match(/^See also:\s*(.+?)\.?\s*$/i);
            if (seeAlsoMatch) {
                finalTokens = buildHelpTermTokens('See also: ', seeAlsoMatch[1], true);
            } else if (pendingHelpInterestRef.current && !promptInfo.isMatch && textOnly.trim().length > 0) {
                pendingHelpInterestRef.current = false;
                finalTokens = buildHelpTermTokens('', textOnly.trim(), false);
            } else if (/^Perhaps you were interested in one of the following:/i.test(textOnly)) {
                pendingHelpInterestRef.current = true;
            } else if (pendingHelpInterestRef.current && (promptInfo.isMatch || textOnly.trim().length === 0)) {
                pendingHelpInterestRef.current = false;
            }
        }

        // Build player tokens for 'who' and 'where' in the main parser.
        if (!isSnoop && (activeCapture === 'who' || nearbyCaptureRef.current.active || expectedCaptureType === 'where')) {
            finalTokens = buildPlayerLineTokens(textOnly, registerEntity) || finalTokens;
        }

        // 3.5 Capture Buffer Population
        if (lineCapture.hasSession() && !skipCaptureAccumulation) {
            lineCapture.accumulateLine(lineToParse, finalTokens, tokenizerContext);
        }

        // 5. Reactive Capture Machine Logic
        if (incomingCaptureType && !lineCapture.hasSession()) {
            lineCapture.startSession(incomingCaptureType);
            // Accumulate the header line immediately
            lineCapture.accumulateLine(lineToParse, finalTokens, tokenizerContext);
        }
        
        // 6. Prompt UI Finalization
        if (isPromptResolved || promptInfo.isMatch) {
            msgType = 'prompt' as any;
            if (isSnoop && deps.setSpectateActivePrompt) {
                deps.setSpectateActivePrompt(lineToParse);
            }
        }

        atmosphere.parseAtmosphere(lower, isSnoop);
        const trimmedLine = textOnly.trim();
        const observedCondition = !isSnoop ? getTextConditionUpdate(trimmedLine) : null;
        if (observedCondition) setStats(previous => ({
            conditions: { ...previous.conditions, [observedCondition.name]: observedCondition.active },
            gmcpAffects: observedCondition.active
                ? [...new Set([...(previous.gmcpAffects || []), observedCondition.name])]
                : (previous.gmcpAffects || []).filter(name => name.toLowerCase() !== observedCondition.name),
        }));
        if ((!isSnoop || deps.isSpectateMode) && /^(?:you are hungry|you are thirsty)\.$/i.test(trimmedLine)) {
            playObservedSpellEffect?.('hungrythirsty');
        }
        if ((!isSnoop || deps.isSpectateMode) && /^(?:you feel less thirsty|you feel bloated|you don't feel thirsty any ?more|you are not thirsty|you are no longer thirsty|your thirst is quenched)\.$/i.test(trimmedLine)) {
            if (lower.trim() === 'you feel less thirsty.' || lower.trim() === 'you feel bloated.') {
                playObservedSpellEffect?.('createwater');
            }
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            textOnly.includes('You finish gathering the wood into a pile and set it on fire.') ||
            textOnly.includes('You put some wood in the fire.')
        )) {
            deps.playEffect?.('campfire');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('alas, you cannot go that way') || 
            lower.trim() === 'you cannot ride there.' ||
            lower.trim() === 'in your dreams, or what?' ||
            lower.includes('you feel too relaxed to do that') ||
            /your mount refuses to follow(?:er)? your orders/.test(lower) ||
            lower.includes('arglebargle, glop-glyf') || 
            lower.startsWith("you don't have any") || 
            lower.includes('seems to be closed') ||
            lower.includes('seems to be locked') ||
            lower.includes('seems to be too large') ||
            lower.includes('seems to be too small')
        )) {
            deps.playEffect?.('error');
        }
        if ((!isSnoop || deps.isSpectateMode) && (lower.includes('your spell backfired') || lower.includes('mispronounced the magical words') || lower.includes('spell backfired'))) {
            playObservedSpellEffect?.('backfire');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('you carefully examine the ground around you, looking for tracks')) {
            deps.playEffect?.('tracking');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.startsWith('you wear ') || lower.includes('you wear ') ||
            lower.startsWith('you cover your ') || lower.includes('you cover your ') ||
            lower.startsWith('you place ') || lower.startsWith('you put on ')
        )) {
            deps.playEffect?.('wear');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.startsWith('you eat ')) {
            deps.playEffect?.('eat');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.startsWith('you drink ')) {
            deps.playEffect?.('drink');
        }
        if ((!isSnoop || deps.isSpectateMode) && /\bgives\s+you\b/i.test(lower)) {
            deps.playEffect?.('get');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.startsWith('you recovered ') && lower.includes(' and put it in your ')) {
            deps.playEffect?.('get');
        }
        if ((!isSnoop || deps.isSpectateMode) && (lower.startsWith('you put ') || lower.includes('you put '))) {
            deps.playEffect?.('drop');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('bash at ') && lower.includes('sends') && lower.includes('sprawling')) {
            deps.playEffect?.('bash');
        }
        if ((!isSnoop || deps.isSpectateMode) && (lower === 'you stored it.' || lower.includes('your mind is too full to store it') || lower.includes('stored it.'))) {
            playObservedSpellEffect?.('magiccomplete');
        }
        if ((!isSnoop || deps.isSpectateMode) && /the lightning bolts?\s+hits?\b.*with full impact/i.test(lower)) {
            playObservedSpellEffect?.('lightningbolt');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            (lower.includes('energy in') && lower.includes('legs') && lower.includes('refresh')) ||
            lower.includes('energy begins to flow within')
        )) {
            playObservedSpellEffect?.('bob');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('the earth trembles beneath your feet')) {
            playObservedSpellEffect?.('earthquake');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('you begin to feel the light of aman shine upon you') ||
            lower.includes('you feel a renewed light shine upon you')
        )) {
            playObservedSpellEffect?.('bless');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('scratches and bruises disappear')) {
            playObservedSpellEffect?.('curelight');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('scars fade away and a feeling of health comes over you')) {
            playObservedSpellEffect?.('cureserious');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('you start glowing') ||
            lower.includes('glows brightly') ||
            lower.includes('starts to glow')
        )) {
            playObservedSpellEffect?.('sanctuary');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.includes('a warm feeling fills your body')) {
            playObservedSpellEffect?.('heal');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('a blue transparent wall slowly appears around you') ||
            lower.includes('blue transparent shield') ||
            lower.includes('magic armour is revitalised') ||
            lower.includes('magic armor is revitalised')
        )) {
            playObservedSpellEffect?.('armour');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('has been kicked out of the group') ||
            lower.includes('kicked out of the group')
        )) {
            deps.playEffect?.('ungroup');
            if (!isSnoop) {
                const kickMatch = textOnly.trim().match(/^(.+?)\s+has been kicked out of the group\.?$/i);
                const kickedName = kickMatch?.[1]?.trim().toLowerCase();
                if (kickedName) useCombatStore.getState().setGroupMembers(prev => prev.filter(m => (m.name || m.label || '').toLowerCase() !== kickedName));
            }
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('is now a group member')
        )) {
            deps.playEffect?.('group');
            if (!isSnoop) {
                const normalizeGroupName = (value: string) => value.trim().replace(/^(?:a|an|the)\s+/i, '').toLowerCase();
                const joinMatch = textOnly.trim().match(/^(.+?)\s+is now a group member\.?$/i);
                const joinedName = joinMatch?.[1]?.trim();
                const selfLower = deps.characterName?.toLowerCase();
                if (joinedName && joinedName.toLowerCase() !== 'you' && joinedName.toLowerCase() !== selfLower) {
                    const normalizedJoined = normalizeGroupName(joinedName);
                    const displayJoined = joinedName.replace(/^(?:a|an|the)\s+/i, '');
                    useCombatStore.getState().setGroupMembers(prev => prev.some(m => normalizeGroupName(m.name || m.label || '') === normalizedJoined) ? prev : [...prev, { name: displayJoined }]);
                }
            }
        }
        if (!isSnoop && /^you\s+(?:disband the group|are no longer a member of the group|leave the group)\.?$/i.test(textOnly.trim())) {
            useCombatStore.getState().setGroupMembers([]);
        }
        if (!isSnoop) {
            const normalizeGroupName = (value: string) => value.trim().replace(/^(?:a|an|the)\s+/i, '').toLowerCase();
            const leaveMatch = textOnly.trim().match(/^(.+?)\s+(?:is no longer a group member|leaves? the group)\.?$/i);
            const leftName = leaveMatch?.[1]?.trim();
            if (leftName && leftName.toLowerCase() !== 'you') {
                const normalizedLeft = normalizeGroupName(leftName);
                useCombatStore.getState().setGroupMembers(prev => prev.filter(m => normalizeGroupName(m.name || m.label || '') !== normalizedLeft));
            }
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('you feel protected') ||
            lower.includes('protection is revitalised') ||
            lower.includes('protection is revitalized')
        )) {
            playObservedSpellEffect?.('shield');
        }
        if ((!isSnoop || deps.isSpectateMode) && lower.trim() === 'you feel stronger.') {
            playObservedSpellEffect?.('strength');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.trim() === 'your legs feel heavier.' ||
            lower.includes('you feel less protected') ||
            lower.includes('your magical shield wears off') ||
            lower.includes('the light of aman fades away from you') ||
            lower.includes('less protected')
        )) {
            playObservedSpellEffect?.('affectdown');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('surrounded by a misty shroud') ||
            lower.includes('misty shroud')
        )) {
            playObservedSpellEffect?.('shroud');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('sensitive of magical auras') ||
            lower.includes('sensitive to magical auras') ||
            lower.includes('magical auras')
        )) {
            playObservedSpellEffect?.('detectmagic');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.includes('crackle of thunder') ||
            lower.includes('thunder in the distance')
        )) {
            deps.playEffect?.('thunderrumble', { filterFrequency: 500 });
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.startsWith('you found ') || lower.includes('you found ') ||
            lower.startsWith('you have found ') || lower.includes('you have found ') ||
            lower.startsWith('you dig up ') || lower.includes('you dig up ') ||
            lower.includes('you have finished mixing') ||
            lower.includes('you produced ')
        ) && !chunkEffects?.has('reveal')) {
            chunkEffects?.add('reveal');
            deps.playEffect?.('reveal');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.startsWith('you sell ') || lower.includes('you sell ') ||
            (lower.includes('here you have ') && lower.includes(' for that')) ||
            (lower.includes('i can offer ') && lower.includes(' for that'))
        )) {
            deps.playEffect?.('sell');
        }
        if ((!isSnoop || deps.isSpectateMode) && (
            lower.startsWith('you buy ') || lower.includes('you buy ') ||
            lower.includes("that'll be ") ||
            lower.includes('that will be ') ||
            lower.includes('there you are') ||
            lower.includes('they should be done shortly') ||
            lower.includes("i'll be forced to sell")
        )) {
            deps.playEffect?.('buy');
        }
        if (isSnoop) {
            const snoopText = textOnly.trim();
            if (snoopText.startsWith('>')) {
                recordEffectTimerCommand(snoopText.replace(/^>\s*/, ''), true);
            }
            const endedEffect = getEndedEffectTimerEntry(textOnly);
            parseEffectTimerLine(textOnly, true);
            if (endedEffect) {
                const spectateVitals = useSpectateLiveVitalsStore.getState();
                spectateVitals.setCharacterInfo({
                    affectedBy: (spectateVitals.characterInfo.affectedBy || []).filter(
                        affect => affect.trim().toLowerCase() !== endedEffect.name.toLowerCase()
                    )
                });
            }
        } else {
            const endedEffect = getEndedEffectTimerEntry(textOnly);
            parseEffectTimerLine(textOnly);
            if (endedEffect) {
                const currentAffects = session.vitals.characterInfo.affectedBy || [];
                setCharacterInfo({
                    affectedBy: currentAffects.filter(affect => affect.trim().toLowerCase() !== endedEffect.name.toLowerCase())
                });
            }
            parseActionTimerLine(textOnly, () => deps.playEffect('search'));
            if (changesCombatStatsFromSpell(textOnly)) setTimeout(refreshEquipmentCombatStats, 0);
        }
        if (time.parseTimeLine(textOnly)) msgType = 'info' as any;

        // --- Magic Sound Effects ---
        /*
        if (!isSnoop && lineToParse.toLowerCase().includes('<magic>')) {
            deps.playMagicExplosionSound();
        }
        */
        const isMagicRipple = isSnoopedMagic || (!isSnoop && hasXmlTag(lineToParse, 'magic'));
        if (!isEffectivelyRoomDesc) {
            spellCompletion.handleSpellLine(textOnly, lower, isSnoop);
        }

        const finalType = router.routeMessage(msgType, textOnly, lower, lineToParse, textOnly, isEndPrompt, isSnoop) as MessageType;

        if (finalType === 'snoop-command') {
            const stripped = textOnly.replace(/^>\s*/, '');
            textOnly = stripped;
            lower = stripped.toLowerCase();
            lineToParse = lineToParse.replace(/^((?:\x1b\[[0-9;]*m|\s)*)>\s*/, '$1');
            // Only play click when actively watching the spectated player's view
            if (!deps.isSpectateMode || deps.activeView === 'target') {
                deps.playClickSound?.();
            }
        }

        // A live Shaper import streams hundreds of god-command output lines; keep
        // them out of the log entirely (progress is shown in the Shaper topbar).
        if (!isSnoop && useShaperLiveImportStore.getState().importing) {
            isVisible = false;
        }

        const activeSceneInspection = useUIStore.getState().popoverState;
        const isSceneExamineResponse = !isSnoop && useSettingsStore.getState().isMumeTwoMode && Boolean(
            activeSceneInspection?.isCapturingExamine && (
                expectedCaptureBeforeTokenize === 'examine' || capture.getActiveType() === 'examine'
            )
        );
        if (isSceneExamineResponse && !isCombatMessage && commResult.msgType === 'game'
            && !isEnvironmentEventLine(textOnly)) {
            isVisible = false;
        }

        if (!isSnoop && filterInlinePracticeResponse(textOnly, isEndPrompt)) isVisible = false;
        if (isVisible) {
            if (finalType === 'weather' && (!isSnoop || deps.isSpectateMode)) {
                const isSauronDarkWeather = [
                    'suddenly, a dark and sombre mist invades the sky. despair settles on you!',
                    'shrouds of dark clouds roll in above you, blotting out the skies.'
                ].includes(lower.trim().replace(/\s+/g, ' '));
                deps.playEffect?.(isSauronDarkWeather ? 'saurondark' : 'weather');
            }
            const mid = `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            let lineToConvert = stripNonSgrAnsiSequences(isAccountPhase ? lineToParse.trimEnd() : lineToParse);
            if (isAccountPhase) {
                // Mirror the privacy redaction on the raw ANSI string so the
                // rendered HTML also hides the Host column from `list` output.
                lineToConvert = redactAccountDisplayLine(lineToConvert);
            }
            const ansiHtml = deps.ansiConvert.toHtml(lineToConvert);

            // Account phase: render raw ANSI HTML, no entity pipeline, no tokens.
            // ansi-to-html is configured with escapeXML:true so <name>/<sort>/etc. become &lt;name&gt;.
            let messageHtml: string;
            let messageTokens: any[] | undefined;
            if (isAccountPhase) {
                messageHtml = decodeAccountDisplayEntities(ansiHtml);
                messageTokens = undefined;
            } else {
                const messageObj = PipelineOrchestrator.processTextLine(lineToParse, ansiHtml, finalType, tokenizerContext, finalTokens);
                const hasAvoidOrMissTag = lineToParse.includes('<avoid_damage>') || lineToParse.includes('<miss>');
                const hasHitOrDamageTag = lineToParse.includes('<hit>') || lineToParse.includes('<damage>');
                const isCombatOrAvoid = hasAvoidOrMissTag || hasHitOrDamageTag || finalType === 'combat';
                const isHitOrDamage = hasAvoidOrMissTag ? false : (hasHitOrDamageTag ? true : undefined);
                messageTokens = (isCombatOrAvoid && messageObj.tokens)
                    ? formatCombatLineTokens(messageObj.tokens, isHitOrDamage)
                    : messageObj.tokens;
                messageHtml = messageObj.html;
            }
            if (!isAccountPhase && finalType === 'room-name') {
                const decodedLine = decodeTextEntities(lineToParse);
                const withoutTrailingAfterName = xmlRoomTitle
                    ? decodedLine.replace(/(<\/name\b[^>]*>)[\s\S]*$/i, '$1')
                    : lineToParse;
                const titleSource = xmlRoomTitle
                    ? withoutTrailingAfterName.replace(/<[^>]*>/g, '').trimEnd()
                    : lineToParse;
                messageHtml = deps.ansiConvert.toHtml(titleSource);
            }

            const tokenizeFresh = (text: string) => {
                const freshTokenizer = Tokenizer.getInstance();
                freshTokenizer.reset('room');
                return freshTokenizer.tokenize(text, tokenizerContext);
            };

            const hasHitTag = lineToParse.includes('<hit>');
            const hasDamageTag = lineToParse.includes('<damage>') || /^you bleed from (?:your )?open wounds?[.!]?$/i.test(textOnly.trim());
            const hasAvoidDamageTag = lineToParse.includes('<avoid_damage>');
            const hasMissTag = lineToParse.includes('<miss>');
            const hasMoveInTag = /(?:<|&lt;)(?:move_in|movein)\b/i.test(lineToParse);
            const hasMoveOutTag = /(?:<|&lt;)(?:move_out|moveout)\b/i.test(lineToParse);
            const xmlMovementEvent: 'in' | 'out' | undefined = hasMoveInTag ? 'in' : hasMoveOutTag ? 'out' : undefined;
            const isRipMessage = (!isSnoop || deps.isSpectateMode) && /\bis dead!\s*r\.?i\.?p/i.test(textOnly);
            if (!isSnoop && (hasHitTag || hasDamageTag)) {
                const eventTime = Date.now();
                if (hasHitTag) gmcpBus.emit('Game.CombatPulse', { direction: 'outgoing', time: eventTime });
                if (hasDamageTag) gmcpBus.emit('Game.CombatPulse', { direction: 'incoming', time: eventTime });
            }
            deps.addMessage(
                finalType, textOnly, finalType === 'combat', mid, finalType === 'room-name',
                {
                    textOnly,
                    lower,
                    html: messageHtml,
                    tokens: messageTokens,
                    isXmlRoomName: finalType === 'room-name' && !!xmlRoomTitle,
                    xmlRoomArea: extractXmlRoomArea(lineToParse),
                    isRedrawPrompt: !!isRedrawPrompt,
                    movementEvent: xmlMovementEvent
                },
                undefined, undefined, undefined, false, 
                commResult.replyTarget, commResult.replyCommand, commResult.commSender, commResult.commAction, commResult.commText, commResult.commColor,
                commResult.commSender ? tokenizeFresh(commResult.commSender) : undefined,
                commResult.commText ? tokenizeFresh(commResult.commText) : undefined,
                undefined, hasHitTag, hasDamageTag, hasAvoidDamageTag, hasMissTag,
                undefined, isSnoop, undefined, isRipMessage, commResult.isSocial, resourceGain || undefined,
                isMagicRipple
            );
            if ((!isSnoop || deps.isSpectateMode) && commResult.isSocial) {
                deps.playEffect?.('social');
            }

            if (!isSnoop && finalType === 'prompt') {
                const parts: string[] = [];
                const playerCount = Array.isArray(deps.roomPlayers) ? deps.roomPlayers.filter(Boolean).length : 0;
                const npcCount = Array.isArray(deps.roomNpcs) ? deps.roomNpcs.filter(Boolean).length : 0;
                const itemCount = Array.isArray(deps.roomItems) ? deps.roomItems.filter(Boolean).length : 0;

                if (playerCount > 0) {
                    parts.push(`[Player: ${playerCount}]`);
                }
                if (npcCount > 0) {
                    parts.push(`[NPC: ${npcCount}]`);
                }
                if (itemCount > 0) {
                    parts.push(`[Object: ${itemCount}]`);
                }

                if (parts.length > 0) {
                    const entitiesText = parts.join('');
                    const entitiesMid = `entities-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                    
                    deps.addMessage(
                        'game',
                        entitiesText,
                        undefined,
                        entitiesMid,
                        false,
                        { textOnly: entitiesText, lower: entitiesText.toLowerCase(), html: entitiesText },
                        undefined, undefined, undefined, false,
                        undefined, undefined, undefined, undefined, undefined, undefined,
                        undefined, undefined, undefined, false, false, false, false,
                        undefined, false, undefined, false, undefined, undefined
                    );
                }
            }
        }

        gmcpBus.emit('Game.Text', { type: finalType, text: textOnly });

    }, [
        processTriggers, router, combat, room, account, stat, atmosphere, time, parseAliasLine, parseShopList, parseGameplayPager, parseLogGmcp, actionTracker,
        deps.addMessage, deps.isNewbieMode, session.game, deps.groupMembers, deps.inlineCategories, deps.btn, session.vitals.target, deps.captureStage, deps.ansiConvert, deps.practiceHandler, deps.spectatePracticeHandler, capture, spectateCapture, finalizeNearbyCapture,
        automator.addToQueue, automator.stopSpectatingName, deps.roomPlayers, deps.roomNpcs, deps.roomItems, deps.bufferName
    ]);

    return useMemo(() => ({
        processLine,
        finalizeCapture: capture.finalizeSession,
        setPendingFlags: capture.setPendingFlags,
        setLastRequestedContainerId: capture.setLastRequestedContainerId,
        addToQueue: automator.addToQueue,
        rotateQueue: automator.rotateQueue,
        removeFromQueue: automator.removeFromQueue
    }), [processLine, capture.finalizeSession, capture.setPendingFlags, capture.setLastRequestedContainerId, automator.addToQueue, automator.rotateQueue, automator.removeFromQueue]);
}

