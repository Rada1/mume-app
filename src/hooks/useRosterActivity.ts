/** @file useRosterActivity.ts - Keeps room events chronological and briefly visible. */
import { useEffect, useMemo, useState } from 'react';
import { useMumeTwoLiveLog } from './useMumeTwoLiveLog';
import { useLingeringRoster } from './useLingeringRoster';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import type { Message } from '../types';
import type { useMumeTwoScene } from './useMumeTwoScene';

// --- Logic Section: Current room stream ---
const EVENT_LIFETIME_MS = 1000;

export function projectRoomEvents(events: Message[], now: number) {
    return events.filter(message => message.timestamp + EVENT_LIFETIME_MS > now).map(message => {
        const shock = /^your victim is shocked by your hit\b/i.test(message.textOnly || message.textRaw || '');
        return shock ? { ...message, isCombat: true, isHitImpact: true, combatSide: 'player' as const } : message;
    });
}

// --- Logic Section: Matched speech and social actions ---
export function projectInlineActivity(events: Message[], characters: CommandActionTargetEntry[],
    output: ReturnType<typeof useMumeTwoScene>['output']) {
    const rows = new Map<string, { id: string; text: string; expires: number }>();
    for (const [id, speech] of output.speech) {
        // Remote tells belong in chat; only local speech replaces room descriptions.
        if (/^tells? you$/i.test(speech.channel)) continue;
        rows.set(id, { id: speech.id, text: `${speech.channel}, “${speech.quote}”`, expires: speech.expires });
    }
    for (const [id, action] of output.actions) {
        const message = events.find(event => event.id === action.id);
        if (!message?.isSocial) continue;
        const character = characters.find(entry => entry.id === id);
        if (!character) continue;
        const escaped = character.label.replace(/^(?:a|an|the)\s+/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const text = action.text.replace(new RegExp(`^(?:(?:a|an|the)\\s+)?${escaped}\\s+`, 'i'), '');
        if (text === action.text) continue;
        const previous = rows.get(id);
        if (!previous || action.expires > previous.expires) rows.set(id, { id: action.id, text, expires: action.expires });
    }
    return rows;
}

// --- Logic Section: Room activity and roster ---
export function useRosterActivity(scene: { roomKey: string; characters: CommandActionTargetEntry[];
    output: ReturnType<typeof useMumeTwoScene>['output'] }) {
    const { events } = useMumeTwoLiveLog();
    const roster = useLingeringRoster(scene.roomKey, scene.characters);
    const [clock, setClock] = useState(0);
    const inline = useMemo(() => projectInlineActivity(events, scene.characters, scene.output),
        [events, scene.characters, scene.output]);
    const inlineIds = new Set([...inline.values()].map(row => row.id));
    const log = useMemo(() => projectRoomEvents(events.filter(message => !inlineIds.has(message.id)), Date.now()), [events, clock, inline]);
    useEffect(() => {
        if (!log.length) return;
        const nextExpiry = Math.min(...log.map(message => message.timestamp + EVENT_LIFETIME_MS));
        const timer = window.setTimeout(() => setClock(Date.now()), Math.max(1, nextExpiry - Date.now()));
        return () => window.clearTimeout(timer);
    }, [log]);
    return { log, roster, inline };
}
