/** @file mumeTwoRoomNotices.ts — Room-local hints and sensory cues for MUME 2.0. */
import type { Message } from '../types';
import { getGameLogLine, LOG_HINT_CONTINUATION, LOG_HINT_HEADER } from './logHintLines';
import { stripAnsiCodes } from './ansi';
import { isKnockAtEntrance } from '../hooks/GameParser/doorSoundAction';

export const ROOM_CUE_DURATION = 7000;
export const ROOM_HINT_DURATION = 30000;
export const SCENE_ARRIVAL_DIRECTION = /^(.+?) (?:has arrived|arrives|arrived|enters) from ((?:the )?(?:north(?:-?east|-?west)?|south(?:-?east|-?west)?|east|west|above|below|up|down))\s*[.!]?$/i;

// --- Room output recognition ---
export const isSceneRoomArrival = (message: Message) => !message.isSnoop && message.isRoomArrival &&
    (message.isRoomName || message.isRoomBlock || message.type === 'room-name');

const ambientSentence = /^(?:(?:the|an?|some|no|several|many|two|three|four|five|six|seven|eight|nine|ten)\s+|one by one,\s+).+[.!?]$/i;

const fixtureDescription = /^(.+?)\s+(?:babbles?|gurgles?|bubbles?|flows?|stands?|rests?|lies?|sits?|is here)\b/i;
const normalizeObjectLabel = (label: string) => label.toLowerCase().trim()
    .replace(/^(?:a|an|the|some)\s+/, '').replace(/\s+\(\d+\)$/, '');

export const isSceneObjectPresence = (message: Message, text: string, objectLabels: readonly string[] = []) => {
    const taggedObject = message.tokens?.some(token => token.type === 'entity' &&
        (token.metadata?.kind === 'object' || token.metadata?.category === 'cat-room-object'));
    if (message.isRoomContentsLine && taggedObject) return true;
    const subject = fixtureDescription.exec(text)?.[1];
    if (!subject) return false;
    const label = normalizeObjectLabel(subject);
    return Boolean(taggedObject || objectLabels.some(name => {
        const object = normalizeObjectLabel(name);
        return object && (label === object || label.endsWith(` ${object}`));
    }));
};

export const isSceneAmbientProse = (message: Message, text: string) =>
    message.type === 'game' && !message.isCombat && !message.isComm && !message.isSocial &&
    !message.isUrgent && !message.movementEvent &&
    (message.isNarrate || ambientSentence.test(text)) &&
    !message.tokens?.some(token => token.type === 'entity' &&
        /^(?:character|npc|player|enemy|ally|neutral|mount)$/i.test(token.metadata?.kind ?? ''));

// Untagged travel prose can precede the destination title or follow its description.
export const getSceneTravelEchoes = (messages: readonly Message[], now: number, objectLabels: readonly string[] = []) => {
    const arrival = messages.findLastIndex(message => !message.isSnoop &&
        (message.isRoomName || message.type === 'room-name'));
    const room = messages[arrival];
    const boundary = (message: Message) => !message.isSnoop &&
        (message.type === 'user' || message.type === 'prompt' || message.isRoomName || message.type === 'room-name');
    let start = Math.max(0, arrival);
    let end = arrival + 1;
    while (start > 0 && !boundary(messages[start - 1])) start--;
    while (end < messages.length && !boundary(messages[end])) end++;
    const ids = new Set<string>();
    const lines: string[] = [];
    let expires = Infinity;
    let timestamp = 0;
    messages.forEach((message, index) => {
        if (!['game', 'info'].includes(message.type) || message.isSnoop || message.isCombat || message.isComm ||
            message.isSocial || message.isUrgent || message.isMagicRipple || message.movementEvent ||
            message.isRoomName || message.roomSection === 'exits') return;
        const line = stripAnsiCodes(message.textOnly ?? message.textRaw).trim();
        if (isSceneObjectPresence(message, line, objectLabels)) return;
        const terrainTransition = /^(?:the\s+)?(?:forest|woods|woodland|trail|path|road|valley|riverbank|terrain)\b.*\b(?:breaks(?: away)?|opens(?: out)?|gives way|widens|narrows)\s+(?:into|onto|to)\s+.+[.!]$/i.test(line);
        const areaTransition = /^as you (?:enter|leave)\s+[^,]+,\s+you (?:notice|sense|feel|hear|smell|see)\b/i.test(line);
        const surroundingsReact = isSceneAmbientProse(message, line) &&
            /\bas you (?:step|walk|ride|climb|cross|pass|enter|leave)\b/i.test(line);
        const nearArrival = index >= start && index < end;
        if (!areaTransition && !terrainTransition && !surroundingsReact && !(room && isSceneRoomArrival(room) && nearArrival &&
            !message.tokens?.some(token => token.type === 'entity') &&
            /^[A-Z].+[.!?]$/.test(line) && !/^(?:you\b|(?:obvious )?exits\b|alas\b)/i.test(line))) return;
        ids.add(message.id);
        const deadline = Math.max(message.timestamp, nearArrival ? room?.timestamp ?? 0 : 0) + ROOM_CUE_DURATION;
        if (index >= start && deadline > now) {
            lines.push(line);
            timestamp = Math.max(timestamp, message.timestamp);
            expires = Math.min(expires, deadline);
        }
    });
    return { ids, lines, expires, timestamp, roomKey: room?.commRoomKey };
};

export const isSceneRoomCue = (message: Message, text: string) =>
    message.type === 'game' && !message.isCombat && !message.isComm && !message.isSocial &&
    (isKnockAtEntrance(text) || (!message.isUrgent && /^you (?:hear|smell)\s+\S/i.test(text)));

// --- Tutorial blocks ---
export const getSceneRoomHint = (messages: readonly Message[], now: number) => {
    const hintIds = new Set<string>();
    let hint: { id: string; lines: string[]; expires: number } | undefined;
    let collecting = false;
    for (const message of messages) {
        if (message.isSnoop) continue;
        if (isSceneRoomArrival(message)) {
            collecting = false;
            hint = undefined;
        }
        const line = getGameLogLine(message);
        const header = line?.match(LOG_HINT_HEADER);
        if (header) {
            collecting = true;
            hint = { id: message.id, lines: [], expires: message.timestamp + ROOM_HINT_DURATION };
        }
        if (message.isEmpty || line === '') continue;
        const content = header?.[1] ?? line?.match(LOG_HINT_CONTINUATION)?.[1];
        if (!collecting || !hint || content === undefined) {
            collecting = false;
            continue;
        }
        hintIds.add(message.id);
        const text = stripAnsiCodes(content);
        if (text) hint.lines.push(text);
        hint.expires = message.timestamp + ROOM_HINT_DURATION;
    }
    return { hintIds, hint: hint?.lines.length && hint.expires > now ? hint : undefined };
};
