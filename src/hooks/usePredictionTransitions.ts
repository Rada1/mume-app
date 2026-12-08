/** @file usePredictionTransitions.ts - Retains departing predictions briefly for their exit animation. */
import { useEffect, useRef, useState } from 'react';
import type { SuggestedTerminalTile } from '../utils/mobileTerminalSuggested';

// --- Prediction presence ---
export const usePredictionTransitions = (items: SuggestedTerminalTile[]) => {
    const previous = useRef(items);
    const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
    const [departing, setDeparting] = useState<SuggestedTerminalTile[]>([]);
    useEffect(() => {
        const present = new Set(items.map(item => item.suggestedKey));
        const removed = previous.current.filter(item => !present.has(item.suggestedKey) && !timers.current.has(item.suggestedKey));
        for (const item of items) {
            const timer = timers.current.get(item.suggestedKey);
            if (timer) { clearTimeout(timer); timers.current.delete(item.suggestedKey); }
        }
        for (const item of removed) {
            timers.current.set(item.suggestedKey, setTimeout(() => {
                timers.current.delete(item.suggestedKey);
                setDeparting(current => current.filter(entry => entry.suggestedKey !== item.suggestedKey));
            }, 240));
        }
        if (removed.length || departing.some(item => present.has(item.suggestedKey))) {
            setDeparting(current => [...current.filter(item => !present.has(item.suggestedKey)), ...removed]);
        }
        previous.current = items;
    }, [items, departing]);
    useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current.clear(); }, []);
    return [...items.map(tile => ({ tile, leaving: false })), ...departing.filter(tile => !items.some(item => item.suggestedKey === tile.suggestedKey)).map(tile => ({ tile, leaving: true }))];
};
