/** @file useMumeTwoRoomChanges.ts — Brief visual cues from changes to the live room roster and ground objects. */
import { useEffect, useRef, useState } from 'react';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

const settleMs = 160;
const holdMs = 4000;

// --- Snapshot comparison ---
export const getSceneListChanges = (before: CommandActionTargetEntry[], after: CommandActionTargetEntry[]) => {
    const counts = (entries: CommandActionTargetEntry[]) =>
        new Map(entries.map(entry => [entry.id, entry.count ?? 1]));
    const prior = counts(before);
    const next = counts(after);
    return {
        added: after.filter(entry => (prior.get(entry.id) ?? 0) < (entry.count ?? 1)),
        removed: before.filter(entry => (next.get(entry.id) ?? 0) < (entry.count ?? 1)),
    };
};

// --- Same-room transition cues ---
export const useMumeTwoRoomChanges = (
    roomKey: string,
    characters: CommandActionTargetEntry[],
    objects: CommandActionTargetEntry[],
) => {
    const committed = useRef<{ roomKey: string; characters: typeof characters; objects: typeof objects } | null>(null);
    const [notice, setNotice] = useState<{
        roomKey: string;
        id: number;
        characters: ReturnType<typeof getSceneListChanges>;
        objects: ReturnType<typeof getSceneListChanges>;
    } | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            const previous = committed.current;
            committed.current = { roomKey, characters, objects };
            if (previous?.roomKey !== roomKey) {
                setNotice(null);
                return;
            }
            const changedCharacters = getSceneListChanges(previous.characters, characters);
            const changedObjects = getSceneListChanges(previous.objects, objects);
            if (!changedCharacters.added.length && !changedCharacters.removed.length &&
                !changedObjects.added.length && !changedObjects.removed.length) return;
            setNotice({ roomKey, id: Date.now(), characters: changedCharacters, objects: changedObjects });
        }, settleMs);
        return () => window.clearTimeout(timer);
    }, [roomKey, characters, objects]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), holdMs);
        return () => window.clearTimeout(timer);
    }, [notice]);

    return notice?.roomKey === roomKey ? notice : null;
};
