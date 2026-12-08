/** @file recoverRoomNpcSpeaker.ts — Restores a known NPC when local speech confirms its presence. */
import type { Message } from '../../types';
import { useRoomStore } from '../../stores/useRoomStore';
import { stripAnsiCodes } from '../../utils/ansi';
import { decodeCommandEntities } from '../../utils/commandTextUtils';
import { hasSameRoomOccupantName } from '../../utils/roomOccupantReconciliation';
import { findRememberedRoomNpc, getRoomCharKey, recoveredRoomSpeakerId } from '../useGmcpHandlers/roomOccupantParser';

const plain = (text: string) => stripAnsiCodes(decodeCommandEntities(text
    .replace(/<\/?[a-z][\w-]*(?:\s+[^<>]*)?>|&lt;\/?[a-z][\w-]*(?:\s+.*?)?&gt;/gi, '')));

// --- Local presence evidence ---
export const recoverRoomNpcSpeaker = (message: Message) => {
    if (message.isSnoop || message.isCombat || message.isSocial ||
        (message.type !== 'game' && message.type !== 'comm') ||
        (message.replyCommand && message.replyCommand !== 'say')) return;
    const room = useRoomStore.getState();
    if (room.roomNum <= 0 || message.commRoomKey !== `#${room.roomNum}`) return;
    const text = plain(message.textOnly || message.textRaw);
    const speaker = /^(?:says?|exclaims?)$/i.test(message.commAction ?? '') && message.commSender
        ? plain(message.commSender)
        : /^(.+?)\s+says?\s*[:,]?\s*['"‘“]/i.exec(text)?.[1];
    if (!speaker || /^(?:you|someone|something)$/i.test(speaker)) return;
    if (Object.values(room.chars).some(occupant => hasSameRoomOccupantName(occupant, { name: speaker }))) return;
    const known = findRememberedRoomNpc(speaker);
    if (known?.id === undefined) return;
    const id = recoveredRoomSpeakerId(known.id);
    const key = getRoomCharKey(id);
    if (room.chars[key]) return;
    room.setChars({
        ...room.chars,
        [key]: { id, name: speaker, keyword: known.keyword, type: known.type, _roomNum: room.roomNum },
    });
};
