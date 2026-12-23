import { useCallback, useRef, useEffect, useMemo, useState } from 'react';
import { pulseCombat } from './interactions/useHaptics';
import { commandLatency } from '../utils/commandLatency';
import { MessageType, Message } from '../types';
import { useMessageStore } from '../stores/useMessageStore';
import { useSessionStore } from '../stores/useSessionStore';
import { useTutorialHintStore } from '../stores/useTutorialHintStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useRoomStore } from '../stores/useRoomStore';
import { useSpectateRoomStore } from '../stores/spectate/useSpectateRoomStore';
import { useSpectateLiveRoomStore } from '../stores/spectate/useSpectateLiveRoomStore';
import { gmcpBus } from '../events/gmcpBus';
import { ansiConvert } from '../utils/ansi';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useCombatStore } from '../stores/useCombatStore';
import { useSpectateLiveVitalsStore } from '../stores/spectate/useSpectateLiveVitalsStore';
import { useSpectateLiveCombatStore } from '../stores/spectate/useSpectateLiveCombatStore';
import { normalizeMovementDirection, MovementDirection } from '../utils/movementDirections';
import { matchSpellCompletion } from '../constants/spellCompletionMessages';
import { foldRoomEntityStatus } from '../utils/roomEntityStatus';
import { annotateRoomBlockBatch, type ActiveRoomBlockState } from '../utils/roomBlockBatch';
import { isChatMessage } from '../utils/chatWindowUtils';
import { useVisibleRoomOrder } from './useVisibleRoomOrder';
import { LogFlushScheduler } from './logFlushScheduler';
import { useCommandAliasStore } from '../stores/useCommandAliasStore';
import { getCommandAliasDisplay } from '../utils/commandAliasDisplay';
import { markMovementEventVerb } from '../utils/movementEventTokens';
import { isCommandRecoveryReply } from '../utils/commandRecoveryLesson';
import { useCommandRecoveryStore } from '../stores/useCommandRecoveryStore';
import { useInputStore } from '../stores/useInputStore';
import { markPromptBuffer } from '../utils/promptBufferTokens';

// ---------------------------------------------------------------------------
// Regex constants
// ---------------------------------------------------------------------------

import { ARRIVE_REGEX, LEAVE_REGEX } from '../utils/highlighterUtils';
import { noteArrivalText, noteDepartureText, normalizeArrivalDir } from '../utils/followerSync';
import { recoverRoomNpcSpeaker } from './GameParser/recoverRoomNpcSpeaker';
export const NPC_LINE_REGEX = /^((?:A|An|The|Some)?\s*[\w\s,-]+?'?s?)\s+(\w+s)\b\s*(.*)$/i;

export const ROOM_EXIT_REGEX = /^(North|South|East|West|Up|Down|North|Southwest|Northeast|Southwest|Southeast)\s+-\s+/i;

export const MOVE_FAILURE_REGEX = /^(The .+ seems to be closed\.|Alas, you cannot go that way\.|You can't go there\.|You are too exhausted\.|You cannot go that way\.|It's closed\.|You can't see to go that way\.|You need a boat\.|It's too dark\.)/i;

// Classify a room-contents line into a section using the highlighter's entity
// categories (the same data that colors the inline entities), so the log card
// can group objects / NPCs / players / exits with dividers.
export type RoomSection = 'objects' | 'mobs' | 'players' | 'exits';
const ROOM_OBJECT_CATS = new Set(['cat-room-object', 'cat-inventory-object', 'cat-worn-object', 'cat-object', 'cat-container-item']);
const ROOM_MOB_CATS = new Set(['cat-npc', 'cat-enemy', 'cat-neutral']);
const ROOM_PLAYER_CATS = new Set(['cat-ally', 'cat-ally-remote']);

const classifyRoomSection = (m: Message): RoomSection | null => {
    const t = (m.textRaw || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
    if (ROOM_EXIT_REGEX.test(t) || /^obvious exits\b/i.test(t) ||
        /^\((?:up|down|north|south|east|west|northeast|northwest|southeast|southwest)\)/i.test(t)) {
        return 'exits';
    }
    let hasPlayer = false, hasMob = false, hasObject = false;
    for (const tok of (m.tokens || [])) {
        if (tok.type !== 'entity') continue;
        const c = (tok as any).metadata?.category as string | undefined;
        if (!c) continue;
        if (c === 'cat-exit') return 'exits';
        if (ROOM_PLAYER_CATS.has(c)) hasPlayer = true;
        else if (ROOM_MOB_CATS.has(c)) hasMob = true;
        else if (ROOM_OBJECT_CATS.has(c)) hasObject = true;
    }
    if (hasPlayer) return 'players';
    if (hasMob) return 'mobs';
    if (hasObject) return 'objects';
    return null;
};

// A message is a valid "trigger" line for a resource gain if it's real game output —
// not a prompt, echoed command, system notice, comm/social line, blank line, or a
// meta status/weather/movement line.
const isResourceGainTriggerLine = (m: Message): boolean =>
    !m.isEmpty &&
    m.type !== 'prompt' && m.type !== 'user' && m.type !== 'system' &&
    m.type !== 'weather' && m.type !== 'gmcp-event' && m.type !== 'movement' &&
    m.type !== 'status-event' &&
    !m.isComm && !m.isSocial;

const isTravelGainTriggerLine = (m: Message): boolean =>
    !m.isSnoop && /\byou (?:move|ride|walk|run|swim|climb|sail|fly|crawl)\s+(?:north|south|east|west|up|down)\b/i.test(m.textOnly || m.textRaw || '');

// Fold queued gains (summed per kind) onto a message's resourceGain badge.
const mergeResourceGains = <T extends Message>(m: T, gains: import('../types').ResourceGain[]): T => {
    let resourceGain = m.resourceGain;
    for (const g of gains) {
        if (!g || g.amount <= 0) continue;
        resourceGain = resourceGain && resourceGain.kind === g.kind
            ? { ...resourceGain, amount: resourceGain.amount + g.amount }
            : g;
    }
    return resourceGain === m.resourceGain ? m : { ...m, resourceGain } as T;
};

// ---------------------------------------------------------------------------

const MOBILE_LOG_MESSAGE_LIMIT = 500;
const DESKTOP_LOG_MESSAGE_LIMIT = 2000;
const SPECTATE_LOG_MESSAGE_LIMIT = Number.POSITIVE_INFINITY;

export function useMessageLog(
    inCombatRef: React.RefObject<boolean>,
    roomContext: {
        players: import('../types').GmcpOccupant[],
        npcs: import('../types').GmcpOccupant[],
        items: import('../types').GmcpOccupant[],
        roomName?: string | null,
        roomDesc?: string | null,
        terrain?: string | null,
        roomNum?: number | null,
        roomZone?: string | null
    },
    lastCommIdBySenderRef: React.MutableRefObject<Map<string, string>>,
    isNewbieMode: boolean,
    recordEntry?: (type: 'rx' | 'tx' | 'gmcp' | 'ui' | 'sys', data: any) => void,
    roomDescRef?: React.RefObject<string | null>,
    pendingMove?: { dir: string; timestamp: number } | null,
    setPendingMove?: (val: { dir: string; timestamp: number } | null) => void,
    isAccountModeRef?: React.RefObject<boolean>,
    playCommMessageSound?: () => void,
    isSpectateSession?: boolean,
    characterName?: string | null
) {
    const uiMode = useSettingsStore(state => state.uiMode);
    const [windowWidth, setWindowWidth] = useState(() =>
        typeof window === 'undefined' ? 1024 : window.innerWidth
    );
    useEffect(() => {
        const updateWindowWidth = () => setWindowWidth(window.innerWidth);
        window.addEventListener('resize', updateWindowWidth, { passive: true });
        return () => window.removeEventListener('resize', updateWindowWidth);
    }, []);

    const isMobileViewport = useMemo(() => {
        if (uiMode === 'desktop') return false;
        if (uiMode === 'portrait' || uiMode === 'landscape') return true;
        const isMobileDevice = typeof navigator !== 'undefined' &&
            /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        return isMobileDevice || windowWidth <= 768;
    }, [uiMode, windowWidth]);
    const messageLimit = isSpectateSession
        ? SPECTATE_LOG_MESSAGE_LIMIT
        : isMobileViewport ? MOBILE_LOG_MESSAGE_LIMIT : DESKTOP_LOG_MESSAGE_LIMIT;
    const observeRoomLine = useVisibleRoomOrder(isSpectateSession);
    const setMessages = isSpectateSession
        ? useMessageStore.getState().setSpectateMessages
        : useMessageStore.getState().setUserMessages;
    const clearStoreMessages = isSpectateSession
        ? useMessageStore.getState().clearSpectateMessages
        : useMessageStore.getState().clearUserMessages;

    useEffect(() => {
        if (isSpectateSession || !Number.isFinite(messageLimit)) return;
        setMessages(previous => previous.length > messageLimit
            ? previous.slice(previous.length - messageLimit)
            : previous);
    }, [isSpectateSession, messageLimit, setMessages]);

    const lastMessageRef = useRef<Message | null>(null);
    const activeRoomBlockRef = useRef<ActiveRoomBlockState | null>(null);
    const serverCompactRef = useRef({ key: '', enabled: false });
    const messageBufferRef = useRef<Message[]>([]);
    const flushMessagesRef = useRef<() => void>(() => undefined);
    const flushSchedulerRef = useRef<LogFlushScheduler | null>(null);
    if (flushSchedulerRef.current === null) {
        flushSchedulerRef.current = new LogFlushScheduler(() => flushMessagesRef.current());
    }
    // Tracks every mid that has been committed to the buffer or state. Used for
    // deduplication instead of `messages.some(...)` which captures a stale closure.
    const addedMidSetRef = useRef<Set<string>>(new Set());

    const batchIdRef = useRef(0);
    // Keep the most recently requested/confirmed movement just long enough to
    // animate the room output it produces. The direction is consumed by the
    // next room title, so ordinary `look` output remains still.
    const pendingRoomArrivalRef = useRef<{ direction: MovementDirection; timestamp: number } | null>(null);

    // Resource gains (XP/TP) arrive via GMCP, sometimes just *before* the combat line
    // that earned them. We queue them and attach to the next action line that flushes;
    // a short fallback timer covers the tail case (last kill with no line after it).
    const pendingGainsRef = useRef<import('../types').ResourceGain[]>([]);
    const pendingGainTimerRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        if (isSpectateSession || typeof window === 'undefined') return;

        const noteMovement = (event: Event) => {
            const detail = (event as CustomEvent<string | { dir?: string } | undefined>).detail;
            const rawDir = typeof detail === 'string' ? detail : detail?.dir;
            const direction = normalizeMovementDirection(rawDir);
            if (direction) pendingRoomArrivalRef.current = { direction, timestamp: Date.now() };
        };

        window.addEventListener('mume-mapper-push-move', noteMovement);
        window.addEventListener('mume-mapper-move-confirmed', noteMovement);
        return () => {
            window.removeEventListener('mume-mapper-push-move', noteMovement);
            window.removeEventListener('mume-mapper-move-confirmed', noteMovement);
        };
    }, [isSpectateSession]);

    // Sync roomZone from server GMCP Room.Info onto the latest room name log line
    // in case telnet prose arrived slightly before the GMCP metadata packet.
    useEffect(() => {
        const handleRoomInfo = (data: any) => {
            const isSnooped = !!data?.isSnooped;
            if (!!isSpectateSession !== isSnooped) return;
            const zone = data?.zone || data?.area;
            if (!zone) return;
            setMessages(prev => {
                if (!prev || prev.length === 0) return prev;
                for (let i = prev.length - 1; i >= 0; i--) {
                    if (prev[i].isRoomName) {
                        if (prev[i].roomZone !== zone && (Date.now() - prev[i].timestamp < 10000)) {
                            const next = [...prev];
                            next[i] = {
                                ...next[i],
                                roomZone: zone
                            };
                            return next;
                        }
                        break;
                    }
                }
                return prev;
            });
        };

        const unsub = gmcpBus.on('Room.Info', handleRoomInfo);
        return () => {
            unsub();
        };
    }, [isSpectateSession, setMessages]);

    const isCombatLine = useCallback((text: string) => {
        const lower = text.toLowerCase();
        return lower.includes(' hits ') || lower.includes(' misses ') || 
               lower.includes(' scratches ') || lower.includes(' bruises ') || 
               lower.includes(' smashes ') || lower.includes(' cleaves ') || 
               lower.includes(' pierces ') || lower.includes(' crushes ') ||
               lower.includes(' massacres ') || lower.includes(' obliterates ') ||
               lower.includes(' stabs ') || lower.includes(' slashes ') ||
               lower.includes(' whips ') || lower.includes(' blasts ') ||
               lower.includes(' stings ') || lower.includes(' fails to ') ||
               lower.includes(' strongly ') || lower.includes(' barely ');
    }, []);

    const flushMessages = useCallback(() => {
        flushSchedulerRef.current?.cancel();
        if (messageBufferRef.current.length === 0) return;

        batchIdRef.current += 1;
        const currentBatchId = batchIdRef.current;

        const hasRoomInBatch = messageBufferRef.current.some(m => m.isRoomName);
        const containsPrompt = messageBufferRef.current.some(m => m.type === 'prompt');
        
        let pending = messageBufferRef.current.map((m) => ({
            ...m,
            batchId: currentBatchId,
            inRoomBatch: hasRoomInBatch,
        }));
        pending = foldRoomEntityStatus(pending);

        // Attach any queued resource gains (GMCP arrived just before this text) to the
        // first real action line in this batch — the line that actually earned them.
        if (pendingGainsRef.current.length > 0) {
            const remaining = [] as import('../types').ResourceGain[];
            for (const gain of pendingGainsRef.current) {
                const idx = pending.findIndex(gain.kind === 'tp' ? isTravelGainTriggerLine : isResourceGainTriggerLine);
                if (idx === -1) remaining.push(gain);
                else pending[idx] = mergeResourceGains(pending[idx], [gain]);
            }
            pendingGainsRef.current = remaining;
            if (!remaining.length) {
                if (pendingGainTimerRef.current) {
                    clearTimeout(pendingGainTimerRef.current);
                    pendingGainTimerRef.current = null;
                }
            }
        }

        // Extend the room block to cover the room's contents (mob/player/object/
        // exit lines) that immediately follow the room name across one or more
        // flush batches. We stop at the prompt or any non-room line (comm/combat/etc).
        const hadActiveRoomBlock = activeRoomBlockRef.current !== null;
        const { nextActiveRoomBlock } = annotateRoomBlockBatch(
            pending,
            activeRoomBlockRef.current,
            (roomDescRef && roomDescRef.current) || roomContext.roomDesc || '',
            classifyRoomSection
        );
        activeRoomBlockRef.current = nextActiveRoomBlock;

        let markPreviousRoomBlockEnd = false;
        if (containsPrompt) {
            let lastRoomIdx = -1;
            for (let i = pending.length - 1; i >= 0; i--) {
                if (pending[i].isRoomBlock) {
                    lastRoomIdx = i;
                    break;
                }
            }
            if (lastRoomIdx !== -1) {
                pending[lastRoomIdx].isRoomBlockEnd = true;
            } else if (hadActiveRoomBlock) {
                markPreviousRoomBlockEnd = true;
            }
            activeRoomBlockRef.current = null;
        }

        for (let i = 0; i < pending.length; i++) {
            const m = pending[i];
            if (m.type !== 'prompt' && !m.isEmpty) lastMessageRef.current = m;
        }

        messageBufferRef.current = [];
        const ordered: Message[] = pending;
        if (ordered.length > 0) ordered[ordered.length - 1] = { ...ordered[ordered.length - 1], isBatchEnd: true };
        // Register all flushed mids before committing to state so deduplication
        // is current even before the next render cycle.
        ordered.forEach(m => { if (m.id) addedMidSetRef.current.add(m.id); });

        if (!isSpectateSession && useSessionStore.getState().sessionMode === 'live') {
            useTutorialHintStore.getState().observe(ordered);
        }

        setMessages(prev => {
            const overflow = Math.max(0, prev.length + ordered.length - messageLimit);
            const evictedPreviousCount = Math.min(overflow, prev.length);
            const evictedIncomingCount = overflow - evictedPreviousCount;

            // Only evicted entries need to be removed from the dedupe set. Walking
            // every retained id on every flush made the larger desktop history
            // cap increasingly expensive during busy output.
            for (let i = 0; i < evictedPreviousCount; i++) {
                const id = prev[i].id;
                if (id) addedMidSetRef.current.delete(id);
            }
            for (let i = 0; i < evictedIncomingCount; i++) {
                const id = ordered[i].id;
                if (id) addedMidSetRef.current.delete(id);
            }

            const retainedPreviousCount = prev.length - evictedPreviousCount;
            const retainedIncomingCount = ordered.length - evictedIncomingCount;
            const retained = new Array<Message>(retainedPreviousCount + retainedIncomingCount);
            let index = 0;
            for (let i = evictedPreviousCount; i < prev.length; i++) retained[index++] = prev[i];
            if (markPreviousRoomBlockEnd) {
                for (let i = index - 1; i >= 0; i--) {
                    if (retained[i].isRoomBlock) {
                        if (!retained[i].isRoomBlockEnd) {
                            retained[i] = { ...retained[i], isRoomBlockEnd: true };
                        }
                        break;
                    }
                }
            }
            for (let i = evictedIncomingCount; i < ordered.length; i++) retained[index++] = ordered[i];
            return retained;
        });
    }, [messageLimit, isSpectateSession, setMessages]);
    flushMessagesRef.current = flushMessages;

    useEffect(() => {
        const onVisibilityChange = () => flushSchedulerRef.current?.onVisibilityChange();
        document.addEventListener('visibilitychange', onVisibilityChange);
        if (messageBufferRef.current.length > 0) flushSchedulerRef.current?.schedule();
        return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange);
            flushSchedulerRef.current?.cancel();
        };
    }, []);

    const addMessage = useCallback((
        type: MessageType,
        text: string,
        extra?: any,           // Maps to combatOverride
        mid?: string,          // Maps to cmd
        isRoomName?: boolean,  // Maps to context
        precalculated?: {
            textOnly: string;
            lower: string;
            html?: string;
            tokens?: any[];
            isXmlRoomName?: boolean;
            xmlRoomArea?: string | null;
            isRedrawPrompt?: boolean;
            movementEvent?: 'in' | 'out';
        }, // Maps to htmlProps
        _shopItem?: any,       // Maps to sender (unused — shop system removed)
        practiceSkill?: any,   // Maps to channel
        practiceHeader?: any,  // Maps to id
        isSystem: boolean = false, // Maps to isSystem
        replyTarget?: string,
        replyCommand?: string,
        commSender?: string,
        commAction?: string,
        commText?: string,
        commColor?: string,
        commSenderTokens?: import('../types').Token[],
        commTextTokens?: import('../types').Token[],
        providedCombatSide?: 'player' | 'opponent' | 'groupmate',
        providedIsHitImpact?: boolean,
        providedIsDamageImpact?: boolean,
        providedIsAvoidDamageImpact?: boolean,
        providedIsMissImpact?: boolean,
        providedIsHitterImpact?: boolean,
        providedIsSnoop?: boolean,
        providedIsSnoopInput?: boolean,
        providedIsRipMessage?: boolean,
        providedIsSocial?: boolean,
        resourceGain?: import('../types').ResourceGain,
        providedIsMagicRipple?: boolean
    ) => {
        const combatOverride = extra === true || (typeof extra === 'object' && extra?.isCombat);
        let currentText = text;
        let currentTextOnly = precalculated?.textOnly || text.replace(/\x1b\[[0-9;]*m/g, '').trim();
        let currentTextLower = precalculated?.lower || currentTextOnly.toLowerCase();

        const recovery = useCommandRecoveryStore.getState();
        const pendingCommand = recovery.pending?.command;
        if (pendingCommand && !isSpectateSession && !providedIsSnoop && !providedIsSnoopInput
            && !isSystem && !isAccountModeRef?.current && useSessionStore.getState().sessionMode === 'live') {
            if (type === 'prompt' && !precalculated?.isRedrawPrompt) recovery.finishPendingCommand();
        }
        if (pendingCommand && type === 'game' && !isSpectateSession && !providedIsSnoop && !providedIsSnoopInput
            && !isSystem && !isAccountModeRef?.current && useSessionStore.getState().sessionMode === 'live'
            && isCommandRecoveryReply(pendingCommand, currentTextOnly)) {
            const rejectedCommand = recovery.rejectPendingCommand(currentTextOnly);
            if (rejectedCommand && !useInputStore.getState().input.trim()) {
                useInputStore.getState().setInput(rejectedCommand);
            }
        }

        // If combatOverride is provided directly (from parser), trust it.
        // The parser handles inCombat context for ambiguous verbs like 'dodge'.
        const isCombat = !!combatOverride || type === 'combat';
        const isItemAction = /^You\s+(?:(?:\w+\s+){0,3})?(?:get|take|pick|drop|wear|put on|wield|hold|remove|stop using|fasten|sling|slip|tie|buckle|don|drape|loop|attach|wrap|eat|drink|quaff)\b/i.test(currentTextOnly);
        const isPostureAction = /^You\s+(?:go\s+to\s+sleep|fall\s+asleep|(?:(?:are|are now|start|stop|begin(?:\s+to)?|continue(?:\s+to)?)\s+)?(?:stand(?:ing)?|sit(?:ting)?|sleep(?:ing)?|rest(?:ing)?|ride|riding|lead(?:ing)?|mount(?:ing)?|dismount(?:ing)?|wake(?:\s+up)?|lie(?:\s+down)?|lay(?:\s+down)?))\b/i.test(currentTextOnly);
        const isSubduedAction = isItemAction || isPostureAction;
        const combatSide = isCombat
            ? (providedCombatSide || ((currentTextLower.startsWith('you ') || currentTextLower.startsWith('your ') || /\bas you\b/i.test(currentTextLower)) ? 'player' : /\b(?:you|your)\b/i.test(currentTextLower) ? 'opponent' : 'groupmate'))
            : undefined;
        const isTaggedSocial = /<(social|emote)(?:\s+[^>]*)?>/i.test(currentText) ||
            /<(social|emote)(?:\s+[^>]*)?>/i.test(String(precalculated?.html || ''));
        const isSocial = !!providedIsSocial || isTaggedSocial;
        // Social/emote lines may be grouped as social output, but they must
        // remain ordinary log lines rather than communication bubbles.
        const isComm = type === 'comm' || !!replyCommand;
        const isNarrate = currentTextLower.includes('narrate') || replyCommand === 'narrate';
        const curRoom = roomContext.roomName;
        const curDesc = roomContext.roomDesc;
        const isLivePlayerLine = !isSpectateSession && !providedIsSnoop && useSessionStore.getState().sessionMode === 'live';
        const compactKey = characterName ? `mume-server-compact:${characterName.toLowerCase()}` : '';
        if (isLivePlayerLine && serverCompactRef.current.key !== compactKey) {
            let enabled = false;
            try { enabled = Boolean(compactKey) && sessionStorage.getItem(compactKey) === 'on'; } catch { /* Storage unavailable. */ }
            serverCompactRef.current = { key: compactKey, enabled };
        }
        if (isLivePlayerLine && !isAccountModeRef?.current && !isSystem && type !== 'user') {
            const compact = /^Compact mode (on|off)\.?$/i.exec(currentTextOnly.trim());
            if (compact) {
                const mode = compact[1].toLowerCase();
                serverCompactRef.current.enabled = mode === 'on';
                try { if (compactKey) sessionStorage.setItem(compactKey, mode); } catch { /* Storage unavailable. */ }
            }
        }
        const liveRoom = isLivePlayerLine ? useRoomStore.getState() : undefined;
        const commRoomNum = liveRoom?.roomNum || roomContext.roomNum;
        const commRoomName = liveRoom?.roomName || curRoom || undefined;
        const commRoomKey = commRoomNum ? `#${commRoomNum}` : commRoomName;

        // --- Removed Surgical Silence (Newbie Mode) ---
        // We no longer strip descriptions or fragments from the log.
        // This ensures a raw, consistent terminal experience as requested.

        // Only suppress the line if it exactly matches the authoritative GMCP room name.
        // We no longer use ANSI color heuristics — those caused too many false positives.
        const roomMatchText = currentTextOnly.trim();
        const roomMatchLower = roomMatchText.toLowerCase();
        const isActuallyRoomName = !isCombat && !isComm && type !== 'room-description' && type !== 'prompt' && (
            isRoomName === true ||
            type === 'room-name' ||
            (!providedIsSnoop && curRoom && !replyCommand && (
                roomMatchText === curRoom ||
                roomMatchLower === curRoom.toLowerCase() ||
                roomMatchText === curRoom + '.' ||
                roomMatchLower === curRoom.toLowerCase() + '.'
            ))
        );
        const arrival = pendingRoomArrivalRef.current;
        const roomArrivalDirection = isActuallyRoomName && arrival && Date.now() - arrival.timestamp < 4000
            ? arrival.direction
            : undefined;
        if (isActuallyRoomName) pendingRoomArrivalRef.current = null;

        const isRoomText = type === 'room-description' || isActuallyRoomName;
        const hasXmlMoveIn = !isRoomText && (precalculated?.movementEvent === 'in' || /(?:<|&lt;)(?:movein|move_in)\b/i.test(currentText));
        const hasXmlMoveOut = !isRoomText && (precalculated?.movementEvent === 'out' || /(?:<|&lt;)(?:moveout|move_out)\b/i.test(currentText));
        const arriveMatch = isRoomText ? null : currentTextOnly.match(ARRIVE_REGEX);
        const leaveMatch = isRoomText ? null : currentTextOnly.match(LEAVE_REGEX);
        const movementDirection = '(?:north|south|east|west|up|down|northeast|northwest|southeast|southwest)';
        const movementSubject = "(?:(?:a|an|the|some)\\s+)?[A-Z][\\w'-]*(?:\\s+[a-z][\\w'-]*){0,3}";
        const isArrivalSentence = new RegExp(`^${movementSubject}\\s+(?:has arrived from|arrives from|enters from)\\s+(?:the\\s+)?${movementDirection}(?:\\s+riding\\b.*)?[.!]?$`, 'i').test(currentTextOnly.trim());
        const isDepartureSentence = new RegExp(`^${movementSubject}\\s+(?:(?:and you\\s+)?leave|leaves|flees|fled|enters)\\s+(?:the\\s+)?${movementDirection}(?:\\s+riding\\b.*)?[.!]?$`, 'i').test(currentTextOnly.trim());
        const movementEvent: 'in' | 'out' | undefined = hasXmlMoveIn || isArrivalSentence
            ? 'in'
            : hasXmlMoveOut || isDepartureSentence ? 'out' : undefined;
        const isArriveLeave = !isRoomText && (
            !!movementEvent ||
            !!arriveMatch ||
            !!leaveMatch ||
            currentTextLower.includes('arrives from') ||
            currentTextLower.includes('has arrived from') ||
            currentTextLower.includes(' leaves ') ||
            currentTextLower.includes(' leave ') ||
            currentTextLower.includes(' flees ') ||
            currentTextLower.includes(' flee ') ||
            currentTextLower.includes(' fled ')
        );

        // Bridge text-only arrival/departure into roomChars when GMCP is silent
        // (e.g. mounts/followers walking in alongside the player). The followerSync
        // module debounces; if a real Room.Chars.Add/Remove arrives in 200ms it wins.
        if (!providedIsSnoop) {
            if (arriveMatch && arriveMatch[1]) {
                const dir = normalizeArrivalDir(arriveMatch[4]);
                noteArrivalText(arriveMatch[1].trim(), dir);
            } else if (leaveMatch && leaveMatch[1]) {
                noteDepartureText(leaveMatch[1].trim());
            } else if (!isActuallyRoomName && type === 'game') {
                // A mount can be announced separately from the room scan when
                // another player rides it, without a Room.Chars.Add packet.
                const riddenMount = currentTextOnly.trim().match(
                    /^((?:a|an|the)\s+.+?\b(?:horse|pony|mule|warg|wolf|steed))\s+is standing here,\s+ridden by\s+[^.]+\.$/i
                );
                if (riddenMount) noteArrivalText(riddenMount[1], null);
            }
        }
        const isLiveEvent = isCombat || isComm || isArriveLeave || type === 'user';



        if (isActuallyRoomName) {
            // Room name detected
        }

        // --- Removed Room Description Suppression ---
        // Descriptions are now always rendered in the log for a raw experience.


        // Description logic

        const isUrgent = isArriveLeave ||
            /\b(?:panics?|panicked|panicking)\b/i.test(currentTextLower) ||
            currentTextLower.includes('strange incantations') ||
            currentTextLower.includes('utters the words') ||
            currentTextLower.includes('is dead! r.i.p.') ||
            currentTextLower.includes('is standing.') ||
            currentTextLower.includes('is sitting.') ||
            currentTextLower.includes('is resting.') ||
            currentTextLower.includes('is sleeping.');

        // Final Type Polish: If this looks like a prompt, force it to 'prompt'
        // This ensures the black background is applied correctly even if the socket 
        // sent it as part of a game-text batch.
        let finalType = type;
        if (currentTextOnly.startsWith('!') || currentTextOnly.startsWith('*') || currentTextOnly.startsWith(':') || currentTextOnly.includes('[>')) {
            if (currentTextOnly.trim().length < 15 && currentTextOnly.includes('>')) finalType = 'prompt';
        }

        const dimmedInCombat = inCombatRef.current && !isCombat && !isUrgent;

        const lastMsg = lastMessageRef.current;
        const targetMid = mid;
        const canContinue = type === 'comm-continue' && lastMsg && (lastMsg.type === 'comm' || lastMsg.isComm) &&
            (!commSender || lastMsg.commSender === commSender);

        if (isComm && playCommMessageSound && !canContinue) {
            playCommMessageSound();
        }

        if (canContinue) {
            const currentMsgText = lastMsg.commText || '';
            const needsSpace = currentMsgText.length > 0 &&
                !currentMsgText.endsWith('-') &&
                !currentMsgText.endsWith(' ') &&
                !/^[.,!?;'"]/.test(commText || '');

            const updatedMsg: Message = {
                ...lastMsg,
                commText: currentMsgText + (needsSpace ? ' ' : '') + (commText || ''),
                commTextTokens: lastMsg.commTextTokens ? [...lastMsg.commTextTokens, ...(commTextTokens || [])] : commTextTokens,
                timestamp: Date.now()
            };

            // If we have a specific targetMid, use it to find and update the correct message
            const actualId = targetMid || lastMsg.id;
            lastMessageRef.current = updatedMsg;
            if (messageBufferRef.current.length > 0) {
                const idx = messageBufferRef.current.findIndex(m => m.id === actualId);
                if (idx !== -1) messageBufferRef.current[idx] = updatedMsg;
                else setMessages(prev => prev.map(m => m.id === actualId ? updatedMsg : m));
            } else {
                setMessages(prev => prev.map(m => m.id === actualId ? updatedMsg : m));
            }
            return;
        }

        // Room description lines are merged into the preceding room-name message
        // so they render as one unified DOM element with no subpixel gaps.
        if (type === 'room-description') {
            const descHtml = ansiConvert.toHtml(text);
            const buffer = messageBufferRef.current;
            
            let lastRoomIdx = -1;
            for (let i = buffer.length - 1; i >= 0; i--) {
                if (buffer[i].isRoomName) {
                    lastRoomIdx = i;
                    break;
                }
            }
            
            if (lastRoomIdx !== -1) {
                // Case 1: Room name is still in the pending buffer
                buffer[lastRoomIdx] = {
                    ...buffer[lastRoomIdx],
                    html: buffer[lastRoomIdx].html + `<div class="room-desc-line">${descHtml}</div>`,
                };
                lastMessageRef.current = buffer[lastRoomIdx];
                flushSchedulerRef.current?.schedule();
            } else {
                // Case 2: Room name has already been flushed to the messages state
                setMessages(prev => {
                    const lastRoomStateIdx = [...prev].reverse().findIndex(m => m.isRoomName);
                    if (lastRoomStateIdx === -1) return prev;
                    
                    const actualIdx = (prev.length - 1) - lastRoomStateIdx;
                    const next = [...prev];
                    next[actualIdx] = {
                        ...next[actualIdx],
                        html: next[actualIdx].html + `<div class="room-desc-line">${descHtml}</div>`,
                    };
                    return next;
                });
            }
            return;
        }




        let processedText = currentText;
        const isEmpty = currentTextOnly.length === 0;
        const serverCompact = isLivePlayerLine && !isAccountModeRef?.current && serverCompactRef.current.enabled;
        if (serverCompact && !currentTextOnly.trim() && finalType !== 'prompt' && finalType !== 'user') return;


        const rawHtml = (precalculated as any)?.html;
        const html = (typeof rawHtml === 'string' ? rawHtml : rawHtml?.html) || ansiConvert.toHtml(processedText);
        const tokens = precalculated?.tokens || (typeof rawHtml === 'object' ? rawHtml?.tokens : undefined);        // Record the message for replay
        if (recordEntry) {
            recordEntry('rx', {
                type: finalType,
                text: processedText,
                html,
                tokens,
                mid,
                isCombat,
                isComm,
                isSocial,
                isNarrate,
                isRoomName: isActuallyRoomName,
                isXmlRoomName: isActuallyRoomName && !!precalculated?.isXmlRoomName,
                terrain: isActuallyRoomName ? roomContext.terrain : undefined,
                roomZone: isActuallyRoomName ? (precalculated?.xmlRoomArea || roomContext.roomZone || (isSpectateSession ? useSpectateRoomStore.getState().roomZone : useRoomStore.getState().roomZone) || undefined) : undefined,
                commSender,
                commAction,
                commText,
                commColor,
                resourceGain
            });
        }

        const isWelcomeBlock = !providedIsSnoop && (
            currentTextLower.includes('***  mume ix') ||
            currentTextLower.includes('*** mume ix') ||
            currentTextLower.includes('in progress at fire') ||
            currentTextLower.includes('free internet roleplay experiences') ||
            currentTextLower.includes("hosted at heig-vd") ||
            currentTextLower.includes("tolkien's middle-earth") ||
            currentTextLower.includes('maintained by cryhavoc') ||
            currentTextLower.includes('original code dikumud') ||
            currentTextLower.includes('s. hammer, t. madsen') ||
            currentTextLower.includes('if you have never played mume before') ||
            currentTextLower.includes('type new to create a new character') ||
            currentTextLower.includes('or ? for help.') ||
            currentTextLower.includes('by what name')
        );

        const isWelcomeTitle = isWelcomeBlock && currentTextLower.includes('***');

        let promptHPStatus: string | undefined = undefined;
        let promptManaStatus: string | undefined = undefined;
        let promptMoveStatus: string | undefined = undefined;
        let promptOpponentName: string | null | undefined = undefined;
        let promptBufferName: string | null | undefined = undefined;
        let promptOpponentHealthStatus: Message['promptOpponentHealthStatus'] = undefined;
        let promptHPPercent: number | undefined = undefined;
        let promptManaPercent: number | undefined = undefined;
        let promptMovePercent: number | undefined = undefined;
        let promptOpponentHealthPercent: number | null | undefined = undefined;
        let promptBufferHealthPercent: number | null | undefined = undefined;

        if (finalType === 'prompt') {
            try {
                const vitals = (isSpectateSession ? useSpectateLiveVitalsStore : useVitalsStore).getState();
                const combat = (isSpectateSession ? useSpectateLiveCombatStore : useCombatStore).getState();
                promptOpponentName = combat.opponentName;
                promptBufferName = combat.bufferName;

                const maxHp = vitals.gmcpVitals.maxHp;
                const maxMana = vitals.gmcpVitals.maxMana;
                const mana = vitals.gmcpVitals.mana;
                const maxMove = vitals.gmcpVitals.maxMove;
                const move = vitals.gmcpVitals.move;

                const getPercent = (current: number, max: number): number => max > 0 ? (current / max) * 100 : 0;
                const getTierStatus = (percent: number, tiers: readonly string[]): string => {
                    if (tiers.length === 0) return '';
                    const clamped = Math.max(0, Math.min(100, percent));
                    if (clamped >= 100) return tiers[0];
                    const bucketSize = 100 / tiers.length;
                    const index = Math.min(tiers.length - 1, Math.floor((100 - clamped) / bucketSize));
                    return tiers[index];
                };

                promptHPStatus = vitals.gmcpVitals.hpStatus || (
                    isSpectateSession && maxHp > 0
                        ? getTierStatus(getPercent(vitals.gmcpVitals.hp, maxHp), ['Healthy', 'Fine', 'Hurt', 'Wounded', 'Bad', 'Awful', 'Dying'])
                        : isSpectateSession ? undefined : 'Healthy'
                );
                promptManaStatus = vitals.gmcpVitals.manaStatus || (maxMana > 0 ? getTierStatus(getPercent(mana, maxMana), ['Full', 'Burning', 'Hot', 'Warm', 'Cold', 'Icy', 'Frozen']) : isSpectateSession ? undefined : 'Full');
                promptMoveStatus = vitals.gmcpVitals.moveStatus || (maxMove > 0 ? getTierStatus(getPercent(move, maxMove), ['Unwearied', 'Steadfast', 'Rested', 'Tired', 'Slow', 'Weak', 'Fainting', 'Exhausted']) : isSpectateSession ? undefined : 'Unwearied');

                const hpPercentMap: Record<string, number> = {
                    'healthy': 100, 'fine': 83, 'hurt': 66, 'wounded': 50,
                    'bad': 33, 'awful': 16, 'dying': 0, 'stunned': 25, 'none': 0
                };
                promptHPPercent = maxHp > 0
                    ? getPercent(vitals.gmcpVitals.hp, maxHp)
                    : promptHPStatus ? hpPercentMap[promptHPStatus.trim().toLowerCase()] ?? 100 : undefined;

                const manaPercentMap: Record<string, number> = {
                    'full': 100, 'burning': 83, 'hot': 66, 'warm': 50,
                    'cold': 33, 'icy': 16, 'frozen': 0
                };
                promptManaPercent = maxMana > 0
                    ? getPercent(mana, maxMana)
                    : promptManaStatus ? manaPercentMap[promptManaStatus.trim().toLowerCase()] ?? 100 : undefined;

                const movePercentMap: Record<string, number> = {
                    'unwearied': 100, 'steadfast': 85, 'rested': 71, 'tired': 57,
                    'slow': 42, 'weak': 28, 'fainting': 14, 'exhausted': 0
                };
                promptMovePercent = maxMove > 0
                    ? getPercent(move, maxMove)
                    : promptMoveStatus ? movePercentMap[promptMoveStatus.trim().toLowerCase()] ?? 100 : undefined;

                if (vitals.position === 'fighting') {
                    promptOpponentHealthStatus = combat.opponentHealthStatus;
                    if (combat.opponentHealthStatus) {
                        promptOpponentHealthPercent = hpPercentMap[combat.opponentHealthStatus.trim().toLowerCase()];
                    }

                    if (combat.bufferName && combat.bufferHealthStatus) {
                        promptBufferHealthPercent = hpPercentMap[combat.bufferHealthStatus.trim().toLowerCase()];
                    }
                }
            } catch (e) {
                console.error('Failed to get active vitals for prompt log line', e);
            }
        }

        const receivedAt = Date.now();
        const echoedCommand = currentTextOnly.trim().replace(/^.*>\s*/, '');
        const isMovementCommand = finalType === 'user' && !!normalizeMovementDirection(echoedCommand);
        if (finalType === 'user') {
            if (isMovementCommand) {
                const dir = normalizeMovementDirection(echoedCommand);
                if (dir) pendingRoomArrivalRef.current = { direction: dir, timestamp: receivedAt };
            }
        }

        // Every incoming game line gets the same one-shot text cue. This keeps
        // multi-line responses (such as `who`) visually coherent.
        const shouldApplyAudioSheen = finalType !== 'prompt' && finalType !== 'user' && !isEmpty;
        const isMagicRipple = !!providedIsMagicRipple || (!providedIsSnoop && (matchSpellCompletion(currentTextOnly) !== null));
        const msg: Message = {
            id: mid || Math.random().toString(36).substring(7),
            html,
            tokens: finalType === 'prompt' && tokens ? markPromptBuffer(tokens, promptBufferName, promptOpponentName, Object.values((isSpectateSession ? useSpectateRoomStore : useRoomStore).getState().chars)) : movementEvent && tokens ? markMovementEventVerb(tokens, movementEvent) : tokens,
            textRaw: processedText,
            aliasCommandDisplay: finalType === 'user'
                ? getCommandAliasDisplay(echoedCommand, useCommandAliasStore.getState().aliases) : undefined,
            type: finalType,
            timestamp: receivedAt,
            isCombat,
            isSubduedAction,
            combatSide,
            movementEvent,
            dimmedInCombat,
            isUrgent,
            isEmpty,
            serverCompact,
            isWelcomeBlock,
            isWelcomeTitle,
            isComm,
            isSocial,
            replyTarget,
            replyCommand,
            isRoomName: isActuallyRoomName,
            isXmlRoomName: isActuallyRoomName && !!precalculated?.isXmlRoomName,
            terrain: isActuallyRoomName ? roomContext.terrain : undefined,
            exitSourceRoomNum: tokens?.some((token: import('../types').Token) => token.type === 'entity' && token.metadata?.category === 'cat-exit')
                ? (isSpectateSession ? useSpectateLiveRoomStore.getState().roomNum : liveRoom?.roomNum) || undefined : undefined,
            roomZone: isActuallyRoomName ? (precalculated?.xmlRoomArea || roomContext.roomZone || (isSpectateSession ? useSpectateRoomStore.getState().roomZone : useRoomStore.getState().roomZone) || undefined) : undefined,
            isRoomBlock: isActuallyRoomName,
            isRoomBlockStart: isActuallyRoomName,
            roomArrivalDirection,
            suppressArrivalRoomText: Boolean(roomArrivalDirection && !providedIsSnoop && typeof document !== 'undefined'
                && document.querySelector('.client-time-control[open]')),
            isNarrate,
            practiceSkill,
            practiceHeader,
            commSender,
            commAction,
            commText,
            commColor,
            commRoomKey,
            commRoomName,
            commSenderTokens,
            commTextTokens,
            isHitImpact: providedIsHitImpact,
            isDamageImpact: providedIsDamageImpact,
            isAvoidDamageImpact: providedIsAvoidDamageImpact,
            isMissImpact: providedIsMissImpact,
            isHitterImpact: providedIsHitterImpact,
            isSnoop: providedIsSnoop,
            isSnoopInput: providedIsSnoopInput,
            isRipMessage: providedIsRipMessage,
            audioSheen: shouldApplyAudioSheen,
            isMagicRipple,
            resourceGain,
            promptHPStatus,
            promptManaStatus,
            promptMoveStatus,
            promptOpponentName,
            promptBufferName,
            promptOpponentHealthStatus,
            promptHPPercent,
            promptManaPercent,
            promptMovePercent,
            promptOpponentHealthPercent,
            promptBufferHealthPercent
        };

        if (isLivePlayerLine && !isAccountModeRef?.current && !isRoomText && useSettingsStore.getState().isMumeTwoMode) {
            recoverRoomNpcSpeaker({ ...msg, textOnly: currentTextOnly });
        }

        if (isCombat) pulseCombat();

        if (type === 'user') {
            // Keep command echoes in arrival order with received text while allowing
            // rapid taps to share one log render and one scroll correction per frame.
            if (mid) {
                if (addedMidSetRef.current.has(mid)) return;
            }

            if (isChatMessage(msg)) {
                useMessageStore.getState().addUserChatMessage(msg);
            }

            if (msg.type !== 'prompt' && !msg.isEmpty) {
                lastMessageRef.current = msg;
            }
            if (mid) addedMidSetRef.current.add(mid);
            messageBufferRef.current.push(msg);
            flushSchedulerRef.current?.schedule();
        } else {
            // Deduplicate: if an ID is provided, ensure it's not already in the buffer or state.
            // addedMidSetRef is always current (no stale closure), unlike messages state.
            if (mid) {
                if (addedMidSetRef.current.has(mid)) return;
            }

            // A room card can only group one room's contents. Close the previous
            // card before another room title enters this paint's shared buffer.
            if (msg.isRoomName && messageBufferRef.current.some(buffered => buffered.isRoomName)) {
                flushMessages();
            }

            // A lone carriage return from the server marks a prompt redraw.
            // Replace the immediately preceding prompt in place so its scroll
            // position remains stable while its vitals/text update.
            if (finalType === 'prompt' && precalculated?.isRedrawPrompt) {
                const buffered = messageBufferRef.current;
                let previousBufferedIndex = buffered.length - 1;
                while (previousBufferedIndex >= 0 && buffered[previousBufferedIndex].isEmpty) previousBufferedIndex--;
                if (previousBufferedIndex >= 0 && buffered[previousBufferedIndex].type === 'prompt') {
                    const previous = buffered[previousBufferedIndex];
                    buffered[previousBufferedIndex] = {
                        ...msg,
                        id: previous.id,
                        timestamp: previous.timestamp,
                        isBatchEnd: previous.isBatchEnd
                    };
                    return;
                }
                if (buffered.length === 0) {
                    let replaced = false;
                    setMessages(prev => {
                        let previousIndex = prev.length - 1;
                        while (previousIndex >= 0 && prev[previousIndex].isEmpty) previousIndex--;
                        if (previousIndex < 0 || prev[previousIndex].type !== 'prompt') return prev;
                        replaced = true;
                        const next = [...prev];
                        next[previousIndex] = {
                            ...msg,
                            id: prev[previousIndex].id,
                            timestamp: prev[previousIndex].timestamp,
                            isBatchEnd: prev[previousIndex].isBatchEnd
                        };
                        return next;
                    });
                    if (replaced) return;
                }
            }

            if (isChatMessage(msg)) {
                const messageStore = useMessageStore.getState();
                if (isSpectateSession) messageStore.addSpectateChatMessage(msg);
                else messageStore.addUserChatMessage(msg);
            }

            if (msg.type !== 'prompt' && !msg.isEmpty) {
                lastMessageRef.current = msg;
            }
            if (mid) addedMidSetRef.current.add(mid);
            messageBufferRef.current.push(msg);
            if (!isSystem && !msg.isSnoop && !msg.isEmpty) commandLatency.recordOutput(msg.id);
            observeRoomLine(msg);

            // One commit per paint keeps a burst of socket chunks from repainting
            // and measuring the log repeatedly before the screen can show them.
            flushSchedulerRef.current?.schedule();
        }
    }, [inCombatRef, setMessages, flushMessages, roomContext, isAccountModeRef, playCommMessageSound, messageLimit, observeRoomLine, isSpectateSession, characterName]);

    const clearLog = useCallback(() => {
        messageBufferRef.current = [];
        addedMidSetRef.current.clear();
        lastMessageRef.current = null;
        activeRoomBlockRef.current = null;
        flushSchedulerRef.current?.cancel();
        clearStoreMessages();
        if (!isSpectateSession) useTutorialHintStore.getState().clear();
    }, [clearStoreMessages, isSpectateSession]);

    const addSystemMessage = useCallback((text: string) => {
        const msg: Message = {
            id: Math.random().toString(36).substring(7),
            type: 'system',
            html: text,
            textRaw: text,
            timestamp: Date.now(),
            isUrgent: true
        };
        setMessages(prev => {
            const overflow = Math.max(0, prev.length + 1 - messageLimit);
            const retained = new Array<Message>(prev.length - overflow + 1);
            for (let i = overflow; i < prev.length; i++) retained[i - overflow] = prev[i];
            retained[retained.length - 1] = msg;
            return retained;
        });
    }, [setMessages, messageLimit]);

    // Fallback: attach any still-unclaimed gains to the most recent action line
    // already in the buffer or committed store. Used when no new text line follows
    // the gain (e.g. the final kill of a fight), so the badge doesn't wait forever.
    const flushPendingGainsToLast = useCallback(() => {
        const gains = pendingGainsRef.current;
        if (gains.length === 0) return;
        pendingGainsRef.current = [];

        const buf = messageBufferRef.current;
        const remaining = gains.filter(gain => {
            for (let i = buf.length - 1; i >= 0; i--) {
                if ((gain.kind === 'tp' ? isTravelGainTriggerLine : isResourceGainTriggerLine)(buf[i])) {
                    buf[i] = mergeResourceGains(buf[i], [gain]);
                    return false;
                }
            }
            return true;
        });
        if (!remaining.length) return;
        setMessages(prev => {
            let copy = prev;
            for (const gain of remaining) {
                for (let i = copy.length - 1; i >= 0; i--) {
                    if ((gain.kind === 'tp' ? isTravelGainTriggerLine : isResourceGainTriggerLine)(copy[i])) {
                        if (copy === prev) copy = prev.slice();
                        copy[i] = mergeResourceGains(copy[i], [gain]);
                        break;
                    }
                }
            }
            return copy;
        });
    }, [setMessages]);

    // Queue a resource gain (XP/TP) to be badged onto the line that earned it. On this
    // server the GMCP gain often arrives just before that line, so we wait for the next
    // action line to flush; if none comes within the window, we fall back to the last line.
    const registerPendingResourceGain = useCallback((gain: import('../types').ResourceGain) => {
        if (!gain || gain.amount <= 0) return;
        const arr = pendingGainsRef.current;
        const existing = arr.find(g => g.kind === gain.kind);
        if (existing) existing.amount += gain.amount;
        else arr.push({ ...gain });

        if (pendingGainTimerRef.current) clearTimeout(pendingGainTimerRef.current);
        pendingGainTimerRef.current = setTimeout(() => {
            pendingGainTimerRef.current = null;
            flushPendingGainsToLast();
        }, 400);
    }, [flushPendingGainsToLast]);

    return useMemo(() => ({
        addMessage,
        addSystemMessage,
        registerPendingResourceGain,
        flushMessages,
        isCombatLine,
        clearLog
    }), [
        addMessage, addSystemMessage, registerPendingResourceGain, flushMessages, isCombatLine, clearLog
    ]);
}
