/** @file useHiddenPresencePrediction.ts - Suggest reveal after sensing a hidden presence. */
import { useEffect, useMemo, useState } from 'react';
import { useMessageStore } from '../stores/useMessageStore';

// --- Current room warning ---
const WINDOW_MS = 30_000;
export const useHiddenPresencePrediction = (): boolean => {
    const messages = useMessageStore(state => state.user);
    const [clock, setClock] = useState(() => Date.now());
    const expires = useMemo(() => {
        for (let index = messages.length - 1; index >= Math.max(0, messages.length - 100); index--) {
            const message = messages[index];
            if (!message.timestamp || Date.now() - message.timestamp >= WINDOW_MS) break;
            if (message.isSnoop || message.isComm) continue;
            const text = message.textOnly || message.textRaw || '';
            if (message.type === 'user' && /\breveal(?:\s|$)/i.test(text)) return 0;
            if (message.isRoomArrival || /\byou (?:move|ride|walk|run)\s+(?:north|south|east|west|up|down)\b/i.test(text)) return 0;
            if (message.type !== 'user' && /\byou feel a hidden presence\b/i.test(text)) return message.timestamp + WINDOW_MS;
        }
        return 0;
    }, [messages, clock]);
    useEffect(() => {
        if (!expires) return;
        const timer = setTimeout(() => setClock(Date.now()), Math.max(0, expires - Date.now()));
        return () => clearTimeout(timer);
    }, [expires]);
    return expires > Date.now();
};
