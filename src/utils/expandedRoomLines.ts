/** @file expandedRoomLines.ts — Reuse the latest room scan's full entity and object lines. */
import type { Message } from '../types';
import { numberLogObjects } from './logObjectOrdinals';
import { stripAnsiCodes } from './ansi';

// --- Current room scan ---
export function expandedRoomLines(messages: Message[], roomName: string): Message[] {
    const index = messages.findLastIndex(message => message.isRoomName && !message.isSnoop);
    if (index < 0 || !roomName.trim()) return [];
    const heading = stripAnsiCodes(messages[index].textOnly || messages[index].textRaw).trim().toLowerCase();
    if (!heading.startsWith(stripAnsiCodes(roomName).trim().toLowerCase())) return [];
    const scan: Message[] = [];
    for (const message of messages.slice(index + 1)) {
        if (message.isRoomName || message.type === 'prompt' || message.type === 'user' || message.isComm || message.isCombat || message.isSnoop) break;
        if (message.isRoomContentsLine && message.roomSection !== 'exits' && message.type !== 'room-exits'
            && !message.isEmpty && (message.textOnly || message.textRaw).trim()) scan.push(message);
    }
    return numberLogObjects(scan);
}
