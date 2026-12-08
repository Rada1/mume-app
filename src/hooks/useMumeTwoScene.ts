/** @file useMumeTwoScene.ts — Projects live room state and recent output into the room-first view. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { getCommandRoomActionTargets, type CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { useMessageStore } from '../stores/useMessageStore';
import { useCombatStore } from '../stores/useCombatStore';
import { useRoomStore } from '../stores/useRoomStore';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useUIStore } from '../stores/useUIStore';
import type { Message, PopoverState } from '../types';
import { useMovementPadExits } from './useMovementPadExits';
import { getCollapsedCombatTokens } from '../utils/combatMessageCollapse';
import { stripAnsiCodes } from '../utils/ansi';
import { getMovementDirectionLabel } from '../utils/movementDirections';
import { getPlainRoomNpcName } from './GameParser/roomItemDetection';
import { useMumeTwoObjectRows } from './useMumeTwoObjectRows';
import { decodeCommandEntities } from '../utils/commandTextUtils';
import { useMumeTwoRoomChanges } from './useMumeTwoRoomChanges';
import { getSceneRoomHint, getSceneTravelEchoes, isSceneAmbientProse, isSceneObjectPresence, isSceneRoomArrival, isSceneRoomCue, ROOM_CUE_DURATION, SCENE_ARRIVAL_DIRECTION } from '../utils/mumeTwoRoomNotices';

const directions: Record<string, string> = {
    n: 'North', ne: 'Northeast', e: 'East', se: 'Southeast', s: 'South',
    sw: 'Southwest', w: 'West', nw: 'Northwest', u: 'Up', d: 'Down',
};
const combatHoldMs = 3200;
const speechHoldMs = 9000;
const arrivalHoldMs = 4500;
const departureHoldMs = 1450;
const selfTarget: CommandActionTargetEntry = {
    id: 'mume-two-self', label: 'You', keyword: 'self', context: 'self',
    category: 'cat-ally', group: 'players', scope: 'self',
};
const sceneDeparture = /^((?!you\b).+?)\s+(leaves(?:\s+(?:the room|north(?:-?east|-?west)?|south(?:-?east|-?west)?|east|west|up|down|above|below))?[.!])$/i;
const sceneDeath = /^(.+?)\s+(is dead!\s*(?:R\.?I\.?P\.?)?)$/i;
const sceneIncapacitation = /^(.+?)\s+(is incapacitated\b.*)$/i;
const activityLimit = 4;
const actorActivityLimit = 5;

// --- Output projection ---
const sceneText = (text?: string | null) => (text ?? '').split(/\r?\n/).map(stripAnsiCodes).join('\n').trim();
const isSceneWeather = (message: Message) => message.type === 'weather' || message.type === 'gmcp-event';

const plainSceneLine = (text: string) => sceneText(decodeCommandEntities(text
    .replace(/<\/?[a-z][\w-]*(?:\s+[^<>]*)?>|&lt;\/?[a-z][\w-]*(?:\s+.*?)?&gt;/gi, '')));

const cleanName = (name: string) => plainSceneLine(name).toLowerCase()
    .replace(/^[*\s]+|[*\s]+$/g, '').replace(/^(?:the|an?)\s+/, '').replace(/\s+\(\d+\)$/, '');

const sceneActorNameVariants = (label: string) => {
    const name = cleanName(label);
    const variants = new Set([name]);
    for (const detail of [/\s+(?:with|wearing|carrying)\s+/i, /\s+the\s+/i]) {
        const match = detail.exec(name);
        if (match?.index) variants.add(name.slice(0, match.index));
    }
    return [...variants].filter(variant => variant.length > 1);
};

export const sceneActorContinuation = (text: string, label: string): string | undefined => {
    const names = sceneActorNameVariants(label).sort((left, right) => right.length - left.length);
    for (const value of names) {
        const name = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const continuation = new RegExp(`^(?:(?:an?|the)\\s+)?\\*?${name}\\*?\\s+(.+)$`, 'i').exec(text)?.[1];
        if (continuation) return continuation;
    }
    return undefined;
};

export const findSceneCharacter = (names: string[], characters: CommandActionTargetEntry[]) => {
    const observedNames = names.map(cleanName).filter(Boolean);
    const matches = characters.filter(character => observedNames.includes(cleanName(character.label)));
    if (matches.length) return matches.length === 1 ? matches[0] : undefined;
    const descriptiveMatches = characters.filter(character => {
        const label = cleanName(character.label);
        return observedNames.some(name =>
            [`${name} with `, `${name} wearing `, `${name} carrying `].some(prefix => label.startsWith(prefix)) ||
            [`${label} with `, `${label} wearing `, `${label} carrying `].some(prefix => name.startsWith(prefix)));
    });
    return descriptiveMatches.length === 1 ? descriptiveMatches[0] : undefined;
};

const localSpeech = /^(.+?)\s+(says?|whispers?(?:\s+to\s+you)?|asks?(?:\s+you)?|exclaims?)\s*[:,]?\s*['"‘’“”]/i;
const roomGesture = /^(.+?)\s+(?:smiles|sighs|nods|glances|looks at|chuckles|shrugs|frowns|makes (?:himself|herself|themselves) comfortable)\b/i;
const postureChange = /^(.+?)\s+(?:stands? up|sits? down|lies? down|rests?|wakes? up|falls? asleep|goes? to sleep)\b/i;
const idlePresence = /^(?:(?:is|are) (?:here|standing|sitting|resting|sleeping|lying|waiting|watching)|stands?|sits?|rests?|sleeps?|lies?|waits?)\b/i;
const roomItemAction = /^(.+?)\s+(?:retrieves|picks up|drops|stows|takes .+? from|puts .+? (?:in|into|on))\s+\S/i;
const itemHandoff = /^(.+?)\s+(?:(?:gives|hands) you\s+\S|(?:gives|hands)\s+.+?\s+to\s+\S)/i;

const actorAtStart = (text: string, characters: CommandActionTargetEntry[]) => {
    const line = cleanName(text);
    const names = characters.flatMap(character => sceneActorNameVariants(character.label)
        .filter(name => line.startsWith(`${name} `) || line.startsWith(`${name}'`))
        .map(name => ({ character, name })));
    if (!names.length) return undefined;
    const longest = Math.max(...names.map(candidate => candidate.name.length));
    const matches = new Map(names.filter(candidate => candidate.name.length === longest)
        .map(candidate => [candidate.character.id, candidate.character]));
    return matches.size === 1 ? [...matches.values()][0] : undefined;
};

export const projectSceneOutput = (messages: Message[], characters: CommandActionTargetEntry[], now: number, roomKey?: string, objectLabels: readonly string[] = []) => {
    const activity: { id: string; text: string; urgent: boolean; speech: boolean }[] = [];
    const actions = new Map<string, { id: string; text: string; expires: number; incoming: boolean }>();
    const actorActivity = new Map<string, { id: string; text: string; expires: number }[]>();
    const speechByCharacter = new Map<string, { id: string; text: string; quote: string; channel: string; expires: number }>();
    const handoffs = new Map<string, { id: string; text: string; expires: number }>();
    const arrivalDirections = new Map<string, string>();
    const postureChanges = new Map<string, number>();
    const departures: { id: string; name: string; action: string; timestamp: number; injury?: boolean; targetId?: string }[] = [];
    const recent = messages.slice(-120);
    const { hintIds, hint } = getSceneRoomHint(recent, now);
    const travelEcho = getSceneTravelEchoes(recent, now, objectLabels);
    let roomCue: { id: string; text: string; timestamp: number } | undefined;
    let roomEffect: { id: string; text: string; timestamp: number } | undefined;
    let selfAction: { id: string; text: string; impact?: 'hit' | 'damage' } | undefined;
    let weather: Message | undefined;
    let remoteSpeech: { id: string; text: string; replyTo?: string; color?: string } | undefined;
    let inCurrentRoom = true;
    let hasUnattributedCombat = false;
    let nextExpiry = Math.min(hint?.expires ?? Infinity, travelEcho.expires);
    let movementAction: typeof selfAction;

    for (const message of recent.reverse()) {
        if (!message.isSnoop && (message.type === 'prompt' || message.type === 'user') && movementAction) {
            selfAction ??= movementAction;
        }
        if (!selfAction && !movementAction && isSceneRoomArrival(message) &&
            (message.isRoomName || message.type === 'room-name') && message.roomArrivalDirection) {
            const movementExpiry = message.timestamp + combatHoldMs;
            if (movementExpiry > now) {
                movementAction = { id: message.id, text: `go ${getMovementDirectionLabel(message.roomArrivalDirection).toLowerCase()}.` };
                nextExpiry = Math.min(nextExpiry, movementExpiry);
            }
        }
        if (isSceneRoomArrival(message)) inCurrentRoom = false;
        if (message.isSnoop || message.isEmpty || message.type === 'prompt' || message.type === 'user') continue;
        const text = plainSceneLine(message.textOnly ?? message.tokens?.map(token => token.content).join('') ?? message.textRaw);
        const isCombat = message.isCombat || message.type === 'combat' || message.isHitImpact
            || message.isDamageImpact || message.isAvoidDamageImpact;
        const expires = message.timestamp + combatHoldMs;
        const urgent = Boolean(message.isUrgent || message.isRipMessage || message.type === 'error' || message.type === 'status-event');
        const local = inCurrentRoom && (!roomKey || !message.commRoomKey || message.commRoomKey === roomKey);
        const collapsed = isCombat ? getCollapsedCombatTokens(message) : undefined;
        const actionSummary = collapsed?.isCollapsible
            ? plainSceneLine(collapsed.collapsedTokens.map(token => token.content).join('')) || text
            : text;
        const ownAction = /^you\s+(.+)$/i.exec(actionSummary)?.[1] ?? /^you\s+(.+)$/i.exec(text)?.[1] ??
            (/^alas,\s+you cannot go that way[.!…]*$/i.test(text) ? 'cannot go that way.' : undefined);
        if (ownAction) {
            const ownExpiry = message.timestamp + (isCombat ? combatHoldMs : speechHoldMs);
            if (!selfAction && ownExpiry > now) {
                const projected = {
                    id: message.id, text: ownAction,
                    impact: message.isHitImpact || message.isAvoidDamageImpact ? 'hit' as const
                        : message.isDamageImpact ? 'damage' as const : undefined,
                };
                selfAction = projected;
                nextExpiry = Math.min(nextExpiry, ownExpiry);
            }
            continue;
        }
        if (isSceneWeather(message)) {
            weather ??= message;
            continue;
        }
        if (hintIds.has(message.id) || travelEcho.ids.has(message.id) || message.isRoomContentsLine ||
            message.isRoomBlock || message.isRoomName || ['room-name', 'room-description', 'room-exits'].includes(message.type)) continue;
        if (!text || /^(?:obvious exits\b|\(?(?:north(?:east|west)?|south(?:east|west)?|east|west|up|down)\)?\s+-\s+.+\[\d+:\d+\])/i.test(text) ||
            message.id.startsWith('entities-') || /^(?:\[(?:Player|NPC|Object):\s*\d+\]\s*)+$/i.test(text) ||
            (message.type === 'game' && /^(?:n|ne|e|se|s|sw|w|nw|u|d|north|northeast|east|southeast|south|southwest|west|northwest|up|down)$/i.test(text)) ||
            /^(?:ok\.|\[\/[^\]]+\]|.+ has (?:entered Middle-earth|left Arda)\.)$/i.test(text)) continue;
        const death = !message.isComm && sceneDeath.exec(text);
        const incapacitation = !message.isComm && sceneIncapacitation.exec(text);
        const injured = death || incapacitation;
        const affected = injured ? findSceneCharacter([injured[1]], characters) : undefined;
        if (incapacitation && affected) {
            if (local && expires > now && !actions.has(affected.id)) {
                actions.set(affected.id, { id: message.id, text, expires, incoming: true });
                nextExpiry = Math.min(nextExpiry, expires);
            }
            continue;
        }
        const departure = injured || (!isCombat && !message.isComm && sceneDeparture.exec(text));
        if (departure) {
            const departureExpiry = message.timestamp + departureHoldMs;
            if (local && departureExpiry > now) {
                departures.unshift({
                    id: message.id, name: departure[1], action: departure[2], timestamp: message.timestamp,
                    injury: Boolean(injured), targetId: death ? affected?.id : undefined,
                });
                nextExpiry = Math.min(nextExpiry, departureExpiry);
            }
            continue;
        }
        const directionalArrival = !isCombat && !message.isComm && SCENE_ARRIVAL_DIRECTION.exec(text);
        if (directionalArrival) {
            const arrivalExpiry = message.timestamp + arrivalHoldMs;
            const character = local ? findSceneCharacter([directionalArrival[1]], characters) : undefined;
            if (character) {
                if (arrivalExpiry > now && !arrivalDirections.has(character.id)) {
                    arrivalDirections.set(character.id, directionalArrival[2].toLowerCase());
                    nextExpiry = Math.min(nextExpiry, arrivalExpiry);
                }
                continue;
            }
            if (!local || arrivalExpiry <= now) continue;
            nextExpiry = Math.min(nextExpiry, arrivalExpiry);
        }
        if (message.movementEvent) continue;
        if (isSceneRoomCue(message, text)) {
            const cueExpiry = message.timestamp + ROOM_CUE_DURATION;
            if (local && !roomCue && cueExpiry > now) {
                roomCue = { id: message.id, text, timestamp: message.timestamp };
                nextExpiry = Math.min(nextExpiry, cueExpiry);
            }
            continue;
        }
        const isRoomProse = message.type === 'game' && !message.isComm && !isCombat;
        const posture = local && (isRoomProse || message.isSocial) && postureChange.exec(text);
        if (posture) {
            const actor = findSceneCharacter([posture[1]], characters);
            if (actor && !postureChanges.has(actor.id)) postureChanges.set(actor.id, message.timestamp);
        }
        const transfer = isRoomProse ? itemHandoff.exec(text) : null;
        if (transfer && local) {
            const giver = findSceneCharacter([transfer[1]], characters);
            if (giver) {
                const handoffExpiry = message.timestamp + speechHoldMs;
                if (handoffExpiry > now && !handoffs.has(giver.id)) {
                    handoffs.set(giver.id, { id: message.id, text, expires: handoffExpiry });
                    nextExpiry = Math.min(nextExpiry, handoffExpiry);
                }
                continue;
            }
        }
        const gesture = isRoomProse ? roomGesture.exec(text) ?? roomItemAction.exec(text) : null;
        if ((isCombat || message.isSocial || gesture) && local && !urgent) {
            const names = (message.tokens ?? []).flatMap(token => token.type === 'entity' ? [token.content] : []);
            const character = gesture ? findSceneCharacter([gesture[1]], characters) :
                actorAtStart(actionSummary, characters) ?? (isCombat ? findSceneCharacter(names, characters) : undefined);
            if (character && expires > now && !actions.has(character.id)) {
                actions.set(character.id, { id: message.id, text: actionSummary, expires, incoming: message.combatSide === 'opponent' });
                nextExpiry = Math.min(nextExpiry, expires);
            }
            if (character) continue;
        }
        if (isCombat && !urgent) {
            if (!local || expires <= now || hasUnattributedCombat) continue;
            hasUnattributedCombat = true;
            nextExpiry = Math.min(nextExpiry, expires);
        }
        const says = localSpeech.exec(text) ?? localSpeech.exec(plainSceneLine(message.textRaw));
        const speech = Boolean(message.isComm || message.type === 'comm' || says);
        const incomingTell = /^tells? you$/i.test(message.commAction ?? '') || /^.+?\s+tells? you\b/i.test(text);
        const yell = message.replyCommand === 'yell' || /^yells?\b/i.test(message.commAction ?? '') ||
            /^.+?\s+yells? from\b/i.test(text);
        const narrate = message.replyCommand === 'narrate' || (speech && message.isNarrate);
        const localSender = incomingTell && local ? findSceneCharacter([message.commSender ?? '',
            message.replyTarget ?? '', /^(.+?)\s+tells? you\b/i.exec(text)?.[1] ?? ''], characters) : undefined;
        if ((incomingTell && !localSender) || yell || narrate) {
            if (!remoteSpeech && (!yell || local)) {
                remoteSpeech = {
                    id: message.id, text,
                    replyTo: incomingTell ? message.replyTarget || message.commSender : undefined,
                    color: message.commColor || (incomingTell ? 'var(--ansi-bright-green)' : yell
                        ? 'var(--ansi-bright-magenta)' : 'var(--ansi-bright-yellow)'),
                };
            }
            continue;
        }
        if (speech && (localSender || says || /^(?:says?|whispers?|asks?|exclaims?)\b/i.test(message.commAction ?? '') ||
            /^(?:say|whisper|ask)$/.test(message.replyCommand ?? ''))) {
            const speechExpiry = message.timestamp + speechHoldMs;
            if (!local || speechExpiry <= now) continue;
            const speaker = localSender || findSceneCharacter([message.commSender ?? '', says?.[1] ?? '',
                message.commSender ? '' : message.replyTarget ?? ''], characters);
            if (speaker) {
                if (!speechByCharacter.has(speaker.id)) {
                    const spoken = message.commText ? plainSceneLine(message.commText) :
                        says ? says.input.slice(says[0].length) : localSender
                            ? (text.match(/\btells? you\s*[:,]?\s*['"‘’“”]?(.*)$/i)?.[1] ?? text) :
                            (sceneActorContinuation(text, speaker.label) ?? text)
                                .replace(/^(?:says?|whispers?|asks?|exclaims?)\s*[:,]?\s*/i, '');
                    const quote = spoken.trim().replace(/^[\u0022\u0027\u2018\u2019\u201c\u201d]|[\u0022\u0027\u2018\u2019\u201c\u201d]$/g, '');
                    const channel = localSender ? 'tells you' : (message.commAction || says?.[2] || 'says').trim().replace(/[:,]$/, '');
                    speechByCharacter.set(speaker.id, { id: message.id, text: says?.input || text, quote, channel, expires: speechExpiry });
                    nextExpiry = Math.min(nextExpiry, speechExpiry);
                }
                continue;
            }
            nextExpiry = Math.min(nextExpiry, speechExpiry);
        }
        const roomActor = isRoomProse && local && !urgent ? actorAtStart(text, characters) : undefined;
        if (roomActor) {
            const actorExpiry = message.timestamp + speechHoldMs;
            if (actorExpiry > now) {
                const lines = actorActivity.get(roomActor.id) ?? [];
                if (lines.length < actorActivityLimit) {
                    lines.unshift({ id: message.id, text, expires: actorExpiry });
                    actorActivity.set(roomActor.id, lines);
                }
                nextExpiry = Math.min(nextExpiry, actorExpiry);
            }
            continue;
        }
        if (!urgent && !speech && !isCombat && (isSceneObjectPresence(message, text, objectLabels) ||
            /^on\s+(?:the\s+)?[^,]+,\s*there\s+(?:is|are)\s+/i.test(text))) continue;
        const effect = local && !urgent && !speech && !isCombat && !/^you\b/i.test(text) &&
            (message.isMagicRipple || isSceneAmbientProse(message, text));
        if (effect) {
            const effectExpiry = message.timestamp + ROOM_CUE_DURATION;
            if (!roomEffect && effectExpiry > now) {
                roomEffect = { id: message.id, text, timestamp: message.timestamp };
                nextExpiry = Math.min(nextExpiry, effectExpiry);
            }
            continue;
        }
        if (activity.length < activityLimit) {
            activity.push({ id: message.id, text, urgent, speech });
        } else if ((urgent || speech) && inCurrentRoom && now - message.timestamp < 12000) {
            const replaceIndex = activity.map(line => line.urgent || line.speech).lastIndexOf(false);
            if (replaceIndex >= 0) {
                activity.splice(replaceIndex, 1);
                activity.push({ id: message.id, text, urgent, speech });
            }
        }
    }

    if (!weather) {
        for (let index = messages.length - 121; index >= 0; index--) {
            const message = messages[index];
            if (!isSceneWeather(message) || message.isSnoop || /^you\s/i.test(plainSceneLine(message.textOnly ?? message.textRaw))) continue;
            weather = message;
            break;
        }
    }
    return { activity, actions, actorActivity, speech: speechByCharacter, handoffs, arrivalDirections, departures, remoteSpeech, nextExpiry, roomCue, hint, selfAction: selfAction ?? movementAction, roomEffect, travelEcho, postureChanges,
        weather: sceneText(weather?.textOnly ?? weather?.textRaw) };
};

// --- Live scene controls ---
export const useMumeTwoScene = () => {
    const game = useGame();
    const setPopoverState = useUIStore(state => state.setPopoverState);
    const rawExits = useRoomStore(state => state.rawExits);
    const roomExits = useRoomStore(state => state.exits);
    const opponentName = useCombatStore(state => state.opponentName);
    const opponentStatus = useCombatStore(state => state.opponentHealthStatus);
    const target = useVitalsStore(state => state.target);
    const { normalizedExitSet, getDoorState } = useMovementPadExits(roomExits, rawExits);
    const targets = useMemo(() => getCommandRoomActionTargets(game.roomPlayers, game.roomNpcs, game.roomItems),
        [game.roomPlayers, game.roomNpcs, game.roomItems]);
    const { characters, objects } = useMemo(() => ({
        characters: targets.filter(entry => entry.group !== 'objects'),
        objects: targets.filter(entry => entry.group === 'objects'),
    }), [targets]);
    const messages = useMessageStore(state => state.user);
    const roomKey = game.roomNum > 0 ? `#${game.roomNum}` : `room:${game.roomName ?? ''}`;
    const objectRows = useMumeTwoObjectRows(roomKey, objects, messages);
    const [expiredPresenceRoom, setExpiredPresenceRoom] = useState<string>();
    useEffect(() => {
        setExpiredPresenceRoom(undefined);
        const timer = window.setTimeout(() => setExpiredPresenceRoom(roomKey), combatHoldMs);
        return () => window.clearTimeout(timer);
    }, [roomKey]);
    const changes = useMumeTwoRoomChanges(roomKey, characters, objects);
    const request = useUIStore(state => state.popoverState?.sceneInlineTarget ? state.popoverState : null);
    const activeTarget = request?.sceneInlineTarget === roomKey
        ? request.entityId === selfTarget.id ? selfTarget : targets.find(entry => entry.id === request.entityId)
        : undefined;
    const closeTarget = useCallback(() => setPopoverState(current => current?.sceneInlineTarget ? null : current), [setPopoverState]);
    useEffect(() => {
        if (request && !activeTarget) {
            setPopoverState(current => current === request ? null : current);
        }
    }, [activeTarget, request, setPopoverState]);
    useEffect(() => () => {
        setPopoverState(current => current?.sceneInlineTarget ? null : current);
    }, [setPopoverState]);
    const [clock, setClock] = useState(0);
    const messageRoomKey = game.roomNum > 0 ? roomKey : game.roomName || undefined;
    const output = useMemo(() => projectSceneOutput(messages, characters, Math.max(clock, Date.now()), messageRoomKey,
        objects.map(object => object.label)), [messages, characters, objects, clock, messageRoomKey]);
    const characterPresence = useMemo(() => {
        const occupants = new Map([...game.roomPlayers, ...game.roomNpcs]
            .map(occupant => [`roomchars:${occupant.id}`, occupant._visibleRoomPresence]));
        const descriptions = new Map<string, string>();
        for (const character of characters) {
            const presence = occupants.get(character.id);
            if (!presence || (output.postureChanges.get(character.id) ?? 0) > presence.timestamp) continue;
            const line = plainSceneLine(presence.line);
            const continuation = sceneActorContinuation(line, character.label);
            if (continuation && (idlePresence.test(continuation) || getPlainRoomNpcName(line))) {
                descriptions.set(character.id, continuation);
            }
        }
        return descriptions;
    }, [characters, game.roomPlayers, game.roomNpcs, output.postureChanges]);
    const persistentRows = useRef<{ roomKey: string; rows: Map<string, { text: string; timestamp: number; impact?: 'hit' | 'damage'; color?: string }> }>({ roomKey, rows: new Map() });
    if (persistentRows.current.roomKey !== roomKey) persistentRows.current = { roomKey, rows: new Map() };
    const rowMessages = persistentRows.current.rows;
    const liveIds = new Set(characters.map(character => character.id));
    for (const id of rowMessages.keys()) if (id !== 'self' && !liveIds.has(id)) rowMessages.delete(id);
    const saveRow = (id: string, text: string, timestamp: number, impact?: 'hit' | 'damage', color?: string) => {
        if (text && timestamp > (rowMessages.get(id)?.timestamp ?? -1)) rowMessages.set(id, { text, timestamp, impact, color });
    };
    for (const character of characters) {
        const presence = [...game.roomPlayers, ...game.roomNpcs].find(occupant => `roomchars:${occupant.id}` === character.id)?._visibleRoomPresence;
        const text = characterPresence.get(character.id);
        if (presence && text) saveRow(character.id, text, presence.timestamp);
    }
    for (const message of [...messages].reverse()) {
        if (isSceneRoomArrival(message)) {
            if (!message.isRoomName && message.type !== 'room-name') continue;
            if (message.roomArrivalDirection && (!message.commRoomKey || message.commRoomKey === messageRoomKey)) {
                saveRow('self', `go ${getMovementDirectionLabel(message.roomArrivalDirection).toLowerCase()}.`, message.timestamp);
            }
            break;
        }
        if (message.isSnoop || message.isRoomBlock || message.isRoomName || message.isEmpty ||
            ['user', 'prompt', 'weather', 'gmcp-event', 'room-description', 'room-exits'].includes(message.type)) continue;
        const text = plainSceneLine(message.textOnly ?? message.tokens?.map(token => token.content).join('') ?? message.textRaw);
        const combat = message.isCombat || message.type === 'combat' || message.isHitImpact || message.isDamageImpact || message.isAvoidDamageImpact || message.isMissImpact;
        const collapsed = combat ? getCollapsedCombatTokens(message) : undefined;
        const displayed = collapsed?.isCollapsible ? plainSceneLine(collapsed.collapsedTokens.map(token => token.content).join('')) || text : text;
        const speechColor = message.commColor || (message.isComm || message.type === 'comm' || localSpeech.test(text) || /^you\s+(?:say|ask|whisper)\b/i.test(text)
            ? message.replyCommand === 'tell' ? 'var(--ansi-bright-green)'
                : message.replyCommand === 'whisper' ? 'var(--ansi-bright-magenta)' : 'var(--ansi-bright-cyan)'
            : message.isSocial ? 'var(--ansi-bright-magenta)' : undefined);
        const own = /^you\s+(.+)$/i.exec(displayed) ?? /^you\s+(.+)$/i.exec(text);
        const impact = message.isAvoidDamageImpact || message.isHitImpact ? 'hit'
            : message.isDamageImpact ? 'damage'
            : combat ? (message.combatSide === 'player' || (!message.combatSide && own) ? 'hit' : 'damage')
            : undefined;
        if (own) {
            saveRow('self', own[1], message.timestamp, impact, speechColor);
            continue;
        }
        if (message.commRoomKey && messageRoomKey && message.commRoomKey !== messageRoomKey) continue;
        if (message.replyCommand === 'yell' || message.replyCommand === 'narrate') continue;
        const sender = message.isComm ? findSceneCharacter([message.commSender ?? '', message.replyTarget ?? ''], characters) : undefined;
        const actor = sender ?? actorAtStart(displayed, characters);
        if (!actor) continue;
        const continuation = sceneActorContinuation(displayed, actor.label);
        const speech = message.commText && message.commAction
            ? `${message.commAction} “${plainSceneLine(message.commText).replace(/^[“”"'\s]+|[“”"'\s]+$/g, '')}”`
            : continuation;
        if (speech) saveRow(actor.id, speech, message.timestamp, impact, speechColor);
    }
    const entityRows = new Map(rowMessages);
    const roomNotice = [output.roomCue, output.roomEffect, output.travelEcho.lines.length &&
        (!output.travelEcho.roomKey || output.travelEcho.roomKey === messageRoomKey)
        ? { text: output.travelEcho.lines.join(' '), timestamp: output.travelEcho.timestamp }
        : undefined].reduce<{ text: string; timestamp: number } | undefined>((latest, candidate) =>
        candidate && (!latest || candidate.timestamp >= latest.timestamp) ? candidate : latest, undefined);
    const [lastRoomNotice, setLastRoomNotice] = useState({ roomKey, notice: roomNotice });
    const [lastWeather, setLastWeather] = useState(output.weather);
    const previousRoomNotice = lastRoomNotice.roomKey === roomKey ? lastRoomNotice.notice : undefined;
    const visibleRoomNotice = roomNotice && (!previousRoomNotice || roomNotice.timestamp >= previousRoomNotice.timestamp)
        ? roomNotice : previousRoomNotice;
    useEffect(() => {
        if (lastRoomNotice.roomKey !== roomKey || visibleRoomNotice?.text !== previousRoomNotice?.text ||
            visibleRoomNotice?.timestamp !== previousRoomNotice?.timestamp) {
            setLastRoomNotice({ roomKey, notice: visibleRoomNotice });
        }
    }, [roomKey, visibleRoomNotice, lastRoomNotice.roomKey, previousRoomNotice]);
    useEffect(() => {
        if (output.weather) setLastWeather(output.weather);
    }, [output.weather]);
    useEffect(() => {
        if (!Number.isFinite(output.nextExpiry)) return;
        const timer = window.setTimeout(() => setClock(Date.now()), Math.max(1, output.nextExpiry - Date.now()));
        return () => window.clearTimeout(timer);
    }, [output.nextExpiry, clock]);

    const openTarget = (entry: CommandActionTargetEntry, sceneSelfState?: PopoverState['sceneSelfState']) => {
        if (activeTarget?.id === entry.id && request?.sceneSelfState === sceneSelfState) {
            closeTarget();
            return;
        }
        setPopoverState({
            x: 0, y: 0, sceneInlineTarget: roomKey, sceneSelfState,
            setId: entry.category, category: entry.category, context: entry.context, keyword: entry.keyword,
            entityId: entry.id, displayName: entry.label, hasDoor: entry.hasDoor, isClosed: entry.isClosed,
            isLocked: entry.isLocked,
        });
    };
    const exits = Object.entries(directions).flatMap(([key, label]) => {
        if (!normalizedExitSet.has(key)) return [];
        const door = getDoorState(key);
        return [{ key, label, door }];
    });
    const move = (command: string) => {
        game.executeCommand(command, false, false, false, false,
            { fromUi: true, shouldFocus: false });
    };
    const replyTo = (name?: string) => {
        if (!name) return;
        game.setParley(current => ({ ...current, active: true, mode: 'parley', command: 'tell', target: name }));
        requestAnimationFrame(() => document.getElementById('mud-input')?.focus());
    };
    return {
        title: sceneText(game.roomName), prose: sceneText(game.roomDesc), zone: sceneText(game.roomZone),
        weather: output.weather || lastWeather, roomNotice: visibleRoomNotice?.text,
        characters, characterPresence, entityRows, objectRows, showIdlePresence: expiredPresenceRoom !== roomKey, roomKey,
        objects, exits, move, replyTo, openTarget, closeTarget, activeTarget, selfTarget, request, output, changes,
        selectedTarget: target ? findSceneCharacter([target], characters) ??
            characters.find(character => character.keyword.toLowerCase() === target.toLowerCase()) : undefined,
        opponent: game.inCombat && opponentName ? findSceneCharacter([opponentName], characters) : undefined,
        opponentStatus: game.inCombat ? opponentStatus : null, opponentName: game.inCombat ? opponentName : null,
    };
};
