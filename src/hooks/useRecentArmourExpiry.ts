/** @file useRecentArmourExpiry.ts - Tracks the short suggestion window after armour fades. */
import { useEffect, useMemo, useState } from 'react';
import { useMessageStore } from '../stores/useMessageStore';

// --- Recent player output ---
const WINDOW_MS = 5_000;
export const useRecentArmourExpiry = (): boolean => {
    const messages = useMessageStore(state => state.user);
    const [clock, setClock] = useState(() => Date.now());
    const expires = useMemo(() => {
        for (let index = messages.length - 1; index >= Math.max(0, messages.length - 100); index--) {
            const message = messages[index];
            if (!message.timestamp || Date.now() - message.timestamp >= WINDOW_MS) continue;
            if (message.type === 'user' || message.isComm) continue;
            if (/\byou feel less protected\b/i.test(message.textOnly || message.textRaw || '')) return message.timestamp + WINDOW_MS;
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
