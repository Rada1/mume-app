/** @file useMumeTwoLiveLog.ts - Projects game output into the MUME 2.0 event log. */
import { useMemo } from 'react';
import { useMessageStore } from '../stores/useMessageStore';
import { parseEntityCountPrompt } from '../utils/entityCountPrompt';
import { getMovementDirectionLabel } from '../utils/movementDirections';
import type { Message } from '../types';

import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { GmcpOccupant } from '../types';

// --- Logic Section: Room combatants ---
export function roomFighters(characters: CommandActionTargetEntry[], occupants: GmcpOccupant[],
    player: string, opponentId?: string, condition?: string | null) {
    const names = new Map(characters.map(entry => [entry.id, entry.label]));
    const fighters = new Map<string, string>();
    for (const occupant of occupants) {
        const id = 'roomchars:' + occupant.id;
        if (!names.has(id) || !occupant.fighting || occupant.fighting === '0') continue;
        const target = String(occupant.fighting);
        const label = names.get('roomchars:' + target) ??
            (target.toLowerCase() === player.toLowerCase() ? 'you' : /^\d+$/.test(target) ? '' : target);
        const hp = occupant.hp != null && occupant.maxhp && occupant.maxhp > 0
            ? Math.round(100 * occupant.hp / occupant.maxhp) + '%' : '';
        fighters.set(id, ['Fighting ' + label, hp].filter(Boolean).join(' · '));
    }
    if (opponentId) {
        const current = fighters.get(opponentId) ?? 'Your opponent';
        fighters.set(opponentId, condition && condition !== 'None'
            ? current.replace(/ · \d+%$/, '') + ' · ' + condition : current);
    }
    return fighters;
}

// --- Logic Section: Current-room projection ---
export const encounterEvent = /\b(?:attacks? (?!(?:is|was|misses)\b)|attacked by|starts? fighting|begins? casting|starts? casting|begins? to cast|is dead|dies|you die|flees?|fled|stops? fighting)\b/i;


export const isCombatMessage = (message: Message) => Boolean(message.isCombat || message.type === 'combat'
    || message.isHitImpact || message.isDamageImpact || message.isAvoidDamageImpact || message.isMissImpact);

const isRoomPresentation = (message: Message) => message.isRoomName || message.type === 'room-name'
    || message.type === 'room-description' || message.isRoomBlock || message.isRoomContentsLine
    || message.roomSection === 'exits'
    || /^obvious exits\b/i.test(message.textOnly || message.textRaw || '')
    || ['weather', 'gmcp-event'].includes(message.type);

const isRoomGroupLabel = (message: Message) => /^(?:objects?|mobs?|npcs?|players?|exits?)\s*:?$/i
    .test((message.textOnly || message.textRaw || '').trim());

const isVisibleLiveMessage = (message: Message) => !message.isSnoop && !message.isEmpty
    && !isRoomGroupLabel(message)
    && message.type !== 'prompt' && (message.isComm || message.isSocial
        || ['comm', 'comm-continue', 'comm-sender', 'comm-text'].includes(message.type) || !isRoomPresentation(message))
    && !(message.type === 'game' && parseEntityCountPrompt(message.textOnly || message.textRaw || ''))
    && Boolean(message.textOnly?.trim() || message.textRaw?.trim() || message.tokens?.length);

// --- Live feed projection ---
export const useMumeTwoLiveLog = () => {
    const messages = useMessageStore(state => state.user);
    return useMemo(() => {
        const events: Message[] = [];
        // The event history spans room changes; room observations live in the room pane.
        const roomMessages = messages;
        for (const message of roomMessages) {
            if (message.roomArrivalDirection && (message.isRoomName || message.type === 'room-name')) {
                const direction = getMovementDirectionLabel(message.roomArrivalDirection);
                const text = `You leave ${direction}.`;
                events.push({
                    id: `mume-two-movement-${message.id}`, type: 'movement', timestamp: message.timestamp,
                    html: text, textRaw: text, textOnly: text,
                    tokens: [{ type: 'text', content: text }],
                });
                continue;
            }
            if (!isVisibleLiveMessage(message)) continue;
            events.push(message);

        }
        return {
            events,
        };
    }, [messages]);
};
