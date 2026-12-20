/** @file useLingeringRoster.ts - Retain removed occupants briefly for their final messages. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

// --- Logic Section: Display-only rows never become command targets ---
type Row = { character: CommandActionTargetEntry; until?: number };
export function projectRoster(previous: Row[], current: CommandActionTargetEntry[], now: number) {
    const live = new Set(current.map(entry => entry.id));
    const rows: Row[] = current.map(character => ({ character }));
    previous.forEach(({ character, until }, index) => {
        if (live.has(character.id) || (until !== undefined && until <= now)) return;
        rows.splice(index, 0, { character, until: until ?? now + 2200 });
    });
    return rows;
}

// --- Logic Section: Expire independently and clear immediately on room changes ---
export function useLingeringRoster(roomKey: string, characters: CommandActionTargetEntry[]) {
    const previous = useRef<{ roomKey: string; rows: Row[] }>({ roomKey, rows: [] });
    const [clock, tick] = useState(0);
    const rows = useMemo(() => projectRoster(previous.current.roomKey === roomKey ? previous.current.rows : [],
        characters, Date.now()), [characters, roomKey, clock]);
    useLayoutEffect(() => {
        previous.current = { roomKey, rows };
        const next = Math.min(...rows.map(row => row.until ?? Infinity));
        if (!Number.isFinite(next)) return;
        const timer = window.setTimeout(() => tick(Date.now()), Math.max(1, next - Date.now()));
        return () => window.clearTimeout(timer);
    }, [roomKey, rows]);
    return rows;
}
