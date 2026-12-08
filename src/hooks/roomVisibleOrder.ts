/** @file roomVisibleOrder.ts — Reconciles visible room lines with GMCP characters. */

// --- Logic Section ---
import type { GmcpOccupant, Message, VisibleRoomSubject } from '../types';

import { getPlainRoomNpcName } from './GameParser/roomItemDetection';
import { getRoomCharKey } from './useGmcpHandlers/roomOccupantParser';
import { stripAnsiCodes } from '../utils/ansi';

const CHARACTER_KINDS = new Set(['character', 'mount', 'npc', 'enemy', 'neutral', 'ally', 'player']);
const CHARACTER_CATEGORIES = new Set(['cat-mount', 'cat-npc', 'cat-enemy', 'cat-neutral', 'cat-ally', 'cat-ally-remote']);

const normalize = (value: string): string => value
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/<[^>]*>/g, ' ')
    .toLowerCase()
    .replace(/^[*-]+|[*-]+$/g, '')
    .replace(/^(?:a|an|the|some)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

export const getVisibleRoomSubject = (message: Message): VisibleRoomSubject => {
    const firstEntity = message.tokens?.find(token => token.type === 'entity');
    const isCharacter = firstEntity?.type === 'entity' && (
        CHARACTER_KINDS.has(firstEntity.metadata?.kind?.toLowerCase() || '')
        || CHARACTER_CATEGORIES.has(firstEntity.metadata?.category?.toLowerCase() || '')
    );
    const line = message.textOnly || message.textRaw;
    const fullName = getPlainRoomNpcName(stripAnsiCodes(line));
    return {
        id: isCharacter ? String(firstEntity.metadata?.occupantId ?? firstEntity.entityId) : null,
        label: fullName || (isCharacter ? firstEntity.content : ''),
        line,
        timestamp: message.timestamp,
    };
};

const subjectMatchScore = (subject: VisibleRoomSubject, occupant: GmcpOccupant): number => {
    const label = normalize(subject.label);
    const line = normalize(subject.line);
    return [occupant.name, occupant.short, occupant.shortdesc]
        .filter((name): name is string => Boolean(name))
        .reduce((best, name) => {
            const candidate = normalize(name);
            if (!candidate) return best;
            if (label && candidate === label) return Math.max(best, 1000 + candidate.length);
            if (line === candidate || line.startsWith(`${candidate} `)) return Math.max(best, 500 + candidate.length);
            const contains = (full: string, part: string) => ` ${full} `.includes(` ${part} `);
            if (label && (contains(candidate, label) || contains(label, candidate))) {
                return Math.max(best, 100 + candidate.length);
            }
            return best;
        }, 0);
};

export const applyVisibleRoomOrder = (
    chars: Record<number, GmcpOccupant>,
    subjects: VisibleRoomSubject[]
): Record<number, GmcpOccupant> => {
    if (subjects.length === 0 && Object.values(chars).every(occupant =>
        occupant._visibleRoomOrder === undefined && occupant._visibleRoomLabel === undefined
    )) {
        return chars;
    }
    const entries = Object.entries(chars);
    const next = Object.fromEntries(entries.map(([key, occupant]) => {
        const {
            _visibleRoomOrder: _previousOrder,
            _visibleRoomLabel: _previousLabel,
            _visibleRoomPresence: _previousPresence,
            ...rest
        } = occupant;
        return [key, rest];
    })) as Record<number, GmcpOccupant>;
    const used = new Set<string>();
    const lineCounts = new Map<string, number>();
    for (const subject of subjects) {
        const line = normalize(subject.line);
        lineCounts.set(line, (lineCounts.get(line) ?? 0) + 1);
    }

    subjects.forEach((subject, order) => {
        let match = subject.id && entries.find(([key, occupant]) =>
            !used.has(key) && String(occupant.id) === subject.id
        );
        let certain = Boolean(match);
        if (!match) {
            const ranked = entries
                .filter(([key]) => !used.has(key))
                .map(entry => ({ entry, score: subjectMatchScore(subject, entry[1]) }))
                .filter(candidate => candidate.score > 0)
                .sort((left, right) => right.score - left.score
                    || (left.entry[1]._roomOrder ?? Infinity) - (right.entry[1]._roomOrder ?? Infinity));
            match = ranked[0]?.entry;
            if (match) {
                const plausible = entries.filter(([, occupant]) => subjectMatchScore(subject, occupant) >= ranked[0].score);
                // Identical sentences can be shared without guessing which duplicate produced each one.
                certain = plausible.length <= (lineCounts.get(normalize(subject.line)) ?? 0);
            }
        }
        if (!match) return;
        used.add(match[0]);
        const occupant = match[1];
        const visible = subject.label;
        const richerName = [occupant.short, occupant.shortdesc, occupant.name].find(name =>
            name && visible && normalize(name).length > normalize(visible).length &&
            ` ${normalize(name)} `.includes(` ${normalize(visible)} `));
        next[Number(match[0])] = {
            ...next[Number(match[0])],
            _visibleRoomOrder: order,
            _visibleRoomLabel: richerName || visible || undefined,
            _visibleRoomPresence: certain && subject.timestamp !== undefined
                ? { line: subject.line, timestamp: subject.timestamp } : undefined,
        };
    });

    return next;
};

// Text observations fill gaps in the GMCP roster only at a completed room scan.
export const reconcileVisibleRoomRoster = (
    chars: Record<number, GmcpOccupant>, subjects: VisibleRoomSubject[]
): Record<number, GmcpOccupant> => {
    const roster = { ...chars };
    for (const [key, occupant] of Object.entries(roster)) {
        if (String(occupant.id).startsWith('syn:scan:')) delete roster[Number(key)];
    }
    const ordered = applyVisibleRoomOrder(roster, subjects);
    const matched = new Set(Object.values(ordered).map(occupant => occupant._visibleRoomOrder));
    subjects.forEach((subject, order) => {
        if (matched.has(order)) return;
        const name = getPlainRoomNpcName(stripAnsiCodes(subject.line));
        if (!name) return;
        const id = `syn:scan:${normalize(name)}:${order}`;
        let key = getRoomCharKey(id);
        while (ordered[key]) key += 1;
        ordered[key] = {
            id, name, type: 'npc', _visibleRoomOrder: order,
            _visibleRoomPresence: subject.timestamp !== undefined ? { line: subject.line, timestamp: subject.timestamp } : undefined,
        };
    });
    return ordered;
};
