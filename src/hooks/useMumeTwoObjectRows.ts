/** @file useMumeTwoObjectRows.ts — Projects visible ground-object descriptions into persistent rows. */
import { useRef } from 'react';
import type { Message } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { stripAnsiCodes } from '../utils/ansi';
import { parseRoomSurfaceItemList } from './GameParser/roomItemDetection';

const clean = (value: string) => stripAnsiCodes(value).replace(/<[^>]*>/g, '').trim();
const normalize = (value: string) => value.toLowerCase().replace(/^(?:a|an|the|some)\s+/, '')
    .replace(/\s+\(\d+\)$/, '').replace(/\s+/g, ' ').trim();
const objectLine = /^((?:a|an|the|some)\s+.+?)\s+((?:(?:is|are)\s+)?(?:here|lying|resting|sitting|standing|lies?|rests?|sits?|stands?|has been left|has been set|babbles?|gurgles?|bubbles?|glows?|burns?|flickers?|shimmers?)\b.*)$/i;
type ObjectObservation = { label: string; text: string; timestamp: number };

// --- Room-local observations ---
export const useMumeTwoObjectRows = (roomKey: string, objects: CommandActionTargetEntry[], messages: Message[]) => {
    const cache = useRef<{ roomKey: string; scanId?: string; rows: Map<string, ObjectObservation> }>({ roomKey, rows: new Map() });
    if (cache.current.roomKey !== roomKey) cache.current = { roomKey, rows: new Map() };
    const latestRoomName = messages.findLastIndex(message => !message.isSnoop && message.isRoomName);
    const scanId = messages[latestRoomName]?.id;
    if (scanId && cache.current.scanId !== scanId) {
        cache.current.rows.clear();
        cache.current.scanId = scanId;
    }
    const rows = cache.current.rows;
    const ids = new Set(objects.map(object => object.id));
    for (const id of rows.keys()) if (!ids.has(id)) rows.delete(id);
    const arrival = messages.findLastIndex(message => !message.isSnoop && message.isRoomArrival && message.isRoomName);
    const start = Math.max(0, arrival, latestRoomName);
    for (const message of messages.slice(start)) {
        if (message.isSnoop || message.isComm || message.isCombat || !message.isRoomContentsLine) continue;
        const line = clean(message.textOnly || message.textRaw);
        const surface = parseRoomSurfaceItemList(line);
        const match = objectLine.exec(line);
        const observations = surface && !surface.pendingItem
            ? surface.items.map(item => ({ subject: item, text: `is on ${/^(?:the|a|an)\s/i.test(surface.surface) ? '' : 'the '}${surface.surface}.` }))
            : match ? [{ subject: match[1], text: match[2] }] : [];
        for (const observation of observations) {
        const subject = normalize(observation.subject);
        const candidates = objects.filter(object => {
            const label = normalize(object.label);
            return label && (subject === label || subject.endsWith(` ${label}`) || subject.startsWith(`${label} `));
        });
        if (!candidates.length) continue;
        const longest = Math.max(...candidates.map(object => normalize(object.label).length));
        const matches = candidates.filter(object => normalize(object.label).length === longest);
        if (new Set(matches.map(object => normalize(object.label))).size !== 1) continue;
        for (const object of matches) {
            if (message.timestamp > (rows.get(object.id)?.timestamp ?? -1)) {
                rows.set(object.id, { label: observation.subject, text: observation.text, timestamp: message.timestamp });
            }
        }
        }
    }
    return new Map(rows);
};
